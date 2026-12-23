/**
 * Cluster diagnostics and the read-only data model behind the Kubernetes page.
 * Everything here uses the same kubectl runner and live settings as the tools.
 */
import { settingsOf } from './config.js'
import { KubeError, hintForError } from './errors.js'
import { formatKubectlResult, resolveKubeconfig, resolveKubectl, runKubectl } from './kubectl.js'
import { validateNamespaceValue } from './validate.js'

const NODE_JSON_LIMIT = 4 * 1024 * 1024
const OVERVIEW_JSON_LIMIT = 8 * 1024 * 1024
const MAX_ROWS = 250

async function attempt(promise) {
  try {
    return { ok: true, value: await promise }
  } catch (error) {
    return {
      ok: false,
      error: error?.message ?? String(error),
      hint: error?.hint ?? hintForError(error?.message ?? String(error)),
      code: error?.code ?? 'K8S_ERROR',
    }
  }
}

function parseJson(text, label) {
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new KubeError(`Could not parse ${label} JSON returned by kubectl: ${error.message}`, { code: 'KUBECTL_INVALID_JSON' })
  }
}

/** Summarize a NodeList for both the status tool and the overview page. */
export function summariseNodes(payload) {
  const items = Array.isArray(payload?.items) ? payload.items : []
  const nodes = items.map((node) => {
    const labels = node.metadata?.labels ?? {}
    const roles = Object.keys(labels)
      .filter(key => key.startsWith('node-role.kubernetes.io/'))
      .map(key => key.slice('node-role.kubernetes.io/'.length))
      .filter(Boolean)
    const readyCondition = Array.isArray(node.status?.conditions)
      ? node.status.conditions.find(condition => condition.type === 'Ready')
      : undefined
    const addresses = Array.isArray(node.status?.addresses) ? node.status.addresses : []
    return {
      name: node.metadata?.name ?? '(unnamed)',
      ready: readyCondition?.status === 'True',
      roles: roles.length > 0 ? roles : ['<none>'],
      version: node.status?.nodeInfo?.kubeletVersion ?? '',
      internalIP: addresses.find(address => address.type === 'InternalIP')?.address ?? '',
      cpu: node.status?.capacity?.cpu ?? '',
      memory: node.status?.capacity?.memory ?? '',
      createdAt: node.metadata?.creationTimestamp ?? null,
    }
  }).sort((left, right) => left.name.localeCompare(right.name))
  return {
    total: nodes.length,
    ready: nodes.filter(node => node.ready).length,
    items: nodes.slice(0, MAX_ROWS),
    truncated: nodes.length > MAX_ROWS,
  }
}

function contextSummary(effective, names) {
  const list = names.map(name => ({ name, current: name === effective }))
  if (effective && !list.some(item => item.name === effective)) list.unshift({ name: effective, current: true })
  return list.sort((left, right) => left.name.localeCompare(right.name))
}

/**
 * Collect a complete, never-throwing connection report.
 * Expected failures (missing kubeconfig, unreachable API) are data for users,
 * not exceptions, so both the tool and the page can show what to fix.
 */
export async function inspectConnection(config, options = {}) {
  const settings = settingsOf(config)
  const checkedAt = new Date().toISOString()
  const status = {
    checkedAt,
    ok: false,
    kubectl: { ok: false },
    kubeconfig: { ok: false, path: null, source: null },
    context: { configured: settings.context || null, effective: null, items: [] },
    cluster: { name: null, server: null, serverVersion: null, clientVersion: null },
    nodes: { total: 0, ready: 0, items: [], truncated: false },
    settings: {
      namespace: settings.namespace || null,
      allowMutations: settings.allowMutations,
      allowExec: settings.allowExec,
      timeoutSeconds: settings.timeoutSeconds,
      maxOutputBytes: settings.maxOutputBytes,
    },
    error: null,
    hint: null,
  }

  try {
    const executable = resolveKubectl(settings)
    status.kubectl = { ok: true, path: executable.path, source: executable.source }
  } catch (error) {
    status.kubectl = { ok: false, error: error.message, code: error.code }
    status.error = error.message
    status.hint = error.hint
    return status
  }
  try {
    const kubeconfig = resolveKubeconfig(settings)
    status.kubeconfig = { ok: true, path: kubeconfig.path, source: kubeconfig.source }
  } catch (error) {
    status.kubeconfig = { ok: false, error: error.message, code: error.code, source: null, path: null }
    status.error = error.message
    status.hint = error.hint
    return status
  }

  const timeoutSeconds = settings.timeoutSeconds
  const read = (args, extra = {}) => runKubectl(settings, args, {
    timeoutSeconds: extra.timeoutSeconds ?? Math.min(timeoutSeconds, 20),
    maxOutputBytes: extra.maxOutputBytes ?? 65536,
    signal: options.signal,
  })
  const paths = {
    context: 'jsonpath={.contexts[0].name}',
    cluster: 'jsonpath={.clusters[0].name}',
    server: 'jsonpath={.clusters[0].cluster.server}',
  }

  const noContextSettings = { ...settings, context: '' }
  const [contextResult, clusterResult, serverResult, contextNames, versionResult, nodesResult] = await Promise.all([
    attempt(read(['config', 'view', '--minify', '--output', paths.context], { maxOutputBytes: 4096 })),
    attempt(read(['config', 'view', '--minify', '--output', paths.cluster], { maxOutputBytes: 4096 })),
    attempt(read(['config', 'view', '--minify', '--output', paths.server], { maxOutputBytes: 4096 })),
    attempt(runKubectl(noContextSettings, ['config', 'get-contexts', '-o', 'name'], { maxOutputBytes: 262144, signal: options.signal })),
    attempt(read(['version', '--output', 'json'], { maxOutputBytes: 131072 })),
    attempt(read(['get', 'nodes', '-o', 'json'], { maxOutputBytes: NODE_JSON_LIMIT, timeoutSeconds })),
  ])

  const effectiveContext = contextResult.ok ? contextResult.value.stdout.trim() : null
  const contextNamesList = contextNames.ok
    ? contextNames.value.stdout.split(/\r?\n/).map(name => name.trim()).filter(Boolean)
    : []
  status.context.effective = effectiveContext || null
  status.context.items = contextSummary(effectiveContext, contextNamesList)
  if (contextNames.ok === false) status.context.error = contextNames.error
  if (contextResult.ok === false && status.error === null) {
    status.error = contextResult.error
    status.hint = contextResult.hint
  }
  if (clusterResult.ok) status.cluster.name = clusterResult.value.stdout.trim() || null
  if (serverResult.ok) status.cluster.server = serverResult.value.stdout.trim() || null
  if (versionResult.ok) {
    try {
      const version = parseJson(versionResult.value.stdout, 'version')
      status.cluster.serverVersion = version.serverVersion?.gitVersion ?? null
      status.cluster.clientVersion = version.clientVersion?.gitVersion ?? null
      status.ok = Boolean(status.cluster.serverVersion)
      if (!status.ok) {
        status.error = 'kubectl version returned no serverVersion; the API server may have rejected the request.'
        status.hint = hintForError(versionResult.value.stderr ?? '')
      }
    } catch (error) {
      status.error = error.message
      status.hint = error.hint
    }
  } else {
    status.error = versionResult.error
    status.hint = versionResult.hint
  }
  if (nodesResult.ok) {
    try {
      status.nodes = summariseNodes(parseJson(nodesResult.value.stdout, 'nodes'))
    } catch (error) {
      status.nodes = { total: 0, ready: 0, items: [], truncated: false, error: error.message }
    }
  } else {
    status.nodes = { total: 0, ready: 0, items: [], truncated: false, error: nodesResult.error, hint: nodesResult.hint }
  }
  if (status.ok === false && status.error === null && nodesResult.ok === false) {
    status.error = nodesResult.error
    status.hint = nodesResult.hint
  }
  if (status.ok === true && nodesResult.ok === false && status.nodes?.error) {
    // The connection works, but node inventory may be RBAC-restricted. Keep
    // ok=true and expose the section error so the UI can explain the gap.
  }
  return status
}

/** Render a status report for the k8s_status tool. */
export function formatStatusText(status) {
  const lines = []
  if (status.ok) {
    lines.push('Kubernetes connection: CONNECTED')
  } else {
    lines.push('Kubernetes connection: NOT CONNECTED')
  }
  lines.push(`Context: ${status.context.effective || status.context.configured || '(unknown)'}`)
  if (status.cluster.name) lines.push(`Cluster: ${status.cluster.name}`)
  if (status.cluster.server) lines.push(`API server: ${status.cluster.server}`)
  if (status.cluster.serverVersion) lines.push(`Server version: ${status.cluster.serverVersion}`)
  if (status.cluster.clientVersion) lines.push(`Client version: ${status.cluster.clientVersion}`)
  lines.push(`Kubectl: ${status.kubectl.ok ? `${status.kubectl.path} (${status.kubectl.source})` : `unavailable${status.kubectl.error ? ` — ${status.kubectl.error}` : ''}`}`)
  lines.push(`Kubeconfig: ${status.kubeconfig.ok ? `${status.kubeconfig.source} — ${status.kubeconfig.path}` : `unavailable${status.kubeconfig.error ? ` — ${status.kubeconfig.error}` : ''}`}`)
  if (status.error) lines.push(`Error: ${status.error}`)
  if (status.hint) lines.push(`Hint: ${status.hint}`)
  if (status.context.items.length > 0) {
    lines.push('', `Contexts (${status.context.items.length}):`)
    for (const item of status.context.items) lines.push(`  ${item.current ? '*' : ' '} ${item.name}`)
  }
  if (status.nodes.total > 0) {
    lines.push('', `Nodes: ${status.nodes.ready}/${status.nodes.total} ready`)
    for (const node of status.nodes.items) {
      lines.push(`  ${node.name}  ${node.ready ? 'Ready' : 'NotReady'}  roles=${node.roles.join(',')}  ${node.version || 'version unknown'}${node.internalIP ? `  ${node.internalIP}` : ''}`)
    }
    if (status.nodes.truncated) lines.push(`  [showing the first ${status.nodes.items.length} of ${status.nodes.total} nodes]`)
  } else if (status.nodes.error) {
    lines.push('', `Nodes: unavailable — ${status.nodes.error}`)
    if (status.nodes.hint) lines.push(`Hint: ${status.nodes.hint}`)
  }
  lines.push('', 'Plugin settings:')
  lines.push(`  Default namespace: ${status.settings.namespace ?? '(kubeconfig default)'}`)
  lines.push(`  Mutations: ${status.settings.allowMutations ? 'allowed' : 'blocked (read-only)'}${status.settings.allowExec ? '; exec: enabled' : '; exec: disabled'}`)
  lines.push(`  Timeout: ${status.settings.timeoutSeconds}s; output limit: ${status.settings.maxOutputBytes} bytes`)
  if (!status.ok) {
        lines.push('', 'Use the K8s Manager page in the DSH sidebar to check the kubeconfig path, kubectl path, and context. Both kubeconfig and kubectl paths are required; no kubeconfig contents are stored or returned by this plugin.')
  }
  return lines.join('\n')
}

function summarizePods(payload) {
  const raw = Array.isArray(payload?.items) ? payload.items : []
  const counts = { running: 0, pending: 0, failed: 0, succeeded: 0, other: 0 }
  const items = raw.map((pod) => {
    const phase = typeof pod.status?.phase === 'string' ? pod.status.phase : 'Unknown'
    const phaseKey = phase.toLowerCase()
    if (phaseKey === 'running' || phaseKey === 'pending' || phaseKey === 'failed' || phaseKey === 'succeeded') counts[phaseKey] += 1
    else counts.other += 1
    const statuses = Array.isArray(pod.status?.containerStatuses) ? pod.status.containerStatuses : []
    const specContainers = Array.isArray(pod.spec?.containers) ? pod.spec.containers : []
    return {
      namespace: pod.metadata?.namespace ?? '',
      name: pod.metadata?.name ?? '',
      phase,
      ready: statuses.filter(item => item.ready === true).length,
      containers: Math.max(specContainers.length, statuses.length),
      containerNames: specContainers.map(item => item.name).filter(name => typeof name === 'string'),
      restarts: statuses.reduce((sum, item) => sum + (item.restartCount ?? 0), 0),
      node: pod.spec?.nodeName ?? null,
      podIP: pod.status?.podIP ?? null,
      createdAt: pod.metadata?.creationTimestamp ?? null,
    }
  })
  const severity = (phase) => ({ Failed: 0, Pending: 1, Unknown: 2, Running: 3, Succeeded: 4 }[phase] ?? 2)
  items.sort((left, right) => severity(left.phase) - severity(right.phase)
    || left.namespace.localeCompare(right.namespace)
    || left.name.localeCompare(right.name))
  const ready = items.filter(pod => pod.containers > 0 && pod.ready >= pod.containers).length
  return {
    total: raw.length,
    ready,
    running: counts.running,
    pending: counts.pending,
    failed: counts.failed,
    succeeded: counts.succeeded,
    other: counts.other,
    items: items.slice(0, MAX_ROWS),
    truncated: items.length > MAX_ROWS,
  }
}

function summarizeDeployments(payload) {
  const raw = Array.isArray(payload?.items) ? payload.items : []
  const items = raw.map((deployment) => {
    const desired = deployment.spec?.replicas ?? 0
    const ready = deployment.status?.readyReplicas ?? 0
    return {
      namespace: deployment.metadata?.namespace ?? '',
      name: deployment.metadata?.name ?? '',
      desired,
      ready,
      updated: deployment.status?.updatedReplicas ?? 0,
      available: deployment.status?.availableReplicas ?? 0,
      state: desired === 0 ? 'scaled-down' : ready >= desired ? 'ready' : ready > 0 ? 'degraded' : 'unavailable',
      createdAt: deployment.metadata?.creationTimestamp ?? null,
    }
  })
  items.sort((left, right) => (left.state === 'ready' ? 1 : 0) - (right.state === 'ready' ? 1 : 0)
    || left.namespace.localeCompare(right.namespace)
    || left.name.localeCompare(right.name))
  return {
    total: raw.length,
    ready: items.filter(item => item.state === 'ready' || item.state === 'scaled-down').length,
    degraded: items.filter(item => item.state === 'degraded' || item.state === 'unavailable').length,
    items: items.slice(0, MAX_ROWS),
    truncated: items.length > MAX_ROWS,
  }
}

/**
 * Read-only dashboard data for the Kubernetes page. Does not throw for
 * expected connection or RBAC failures; those are returned beside the data.
 */
export async function getOverview(config, options = {}) {
  const settings = settingsOf(config)
  const namespace = validateNamespaceValue(options.namespace ?? '')
  const connection = await inspectConnection(config, { signal: options.signal })
  const empty = { total: 0, items: [], truncated: false }
  const overview = {
    checkedAt: new Date().toISOString(),
    namespace: namespace || null,
    connection,
    namespaces: { ...empty, items: [] },
    pods: { ...empty, running: 0, pending: 0, failed: 0, succeeded: 0, other: 0 },
    deployments: { ...empty, ready: 0, degraded: 0 },
  }
  if (!connection.kubectl.ok || !connection.kubeconfig.ok) return overview

  const scope = namespace
    ? ['--namespace', namespace]
    : ['--all-namespaces']
  const read = (args, limit = OVERVIEW_JSON_LIMIT) => runKubectl(settings, args, {
    timeoutSeconds: settings.timeoutSeconds,
    maxOutputBytes: limit,
    signal: options.signal,
  })
  const [podsResult, deploymentsResult, namespacesResult] = await Promise.all([
    attempt(read(['get', 'pods', ...scope, '-o', 'json'], OVERVIEW_JSON_LIMIT)),
    attempt(read(['get', 'deployments', ...scope, '-o', 'json'], OVERVIEW_JSON_LIMIT)),
    attempt(read(['get', 'namespaces', '-o', 'json'], 131072)),
  ])

  if (podsResult.ok) {
    try {
      overview.pods = summarizePods(parseJson(podsResult.value.stdout, 'pods'))
    } catch (error) {
      overview.pods.error = error.message
    }
  } else {
    overview.pods.error = podsResult.error
    overview.pods.hint = podsResult.hint
  }
  if (deploymentsResult.ok) {
    try {
      overview.deployments = summarizeDeployments(parseJson(deploymentsResult.value.stdout, 'deployments'))
    } catch (error) {
      overview.deployments.error = error.message
    }
  } else {
    overview.deployments.error = deploymentsResult.error
    overview.deployments.hint = deploymentsResult.hint
  }
  if (namespacesResult.ok) {
    try {
      const payload = parseJson(namespacesResult.value.stdout, 'namespaces')
      const names = (Array.isArray(payload.items) ? payload.items : [])
        .map(item => item.metadata?.name)
        .filter(name => typeof name === 'string')
        .sort((left, right) => left.localeCompare(right))
      overview.namespaces = {
        total: names.length,
        items: names.slice(0, MAX_ROWS),
        truncated: names.length > MAX_ROWS,
      }
    } catch (error) {
      overview.namespaces.error = error.message
    }
  } else {
    overview.namespaces.error = namespacesResult.error
  }
  return overview
}

/** Render a small read-only context probe response for the configuration UI. */
export async function probeContexts(config, options = {}) {
  const settings = options.settings ?? settingsOf(config)
  const result = { ok: false, items: [], effective: null, configured: null, error: null, hint: null }
  try {
    const kubeconfig = resolveKubeconfig(settings)
    result.kubeconfig = { source: kubeconfig.source, path: kubeconfig.path }
    const exe = resolveKubectl(settings)
    result.kubectl = exe.path
  } catch (error) {
    result.error = error.message
    result.hint = error.hint
    return result
  }
  try {
    const listed = await runKubectl(settings, ['config', 'get-contexts', '-o', 'name'], { timeoutSeconds: Math.min(settings.timeoutSeconds, 20), signal: options.signal })
    const names = listed.stdout.split(/\r?\n/).map(item => item.trim()).filter(Boolean)
    const effective = await runKubectl(settings, ['config', 'view', '--minify', '--output', 'jsonpath={.contexts[0].name}'], { timeoutSeconds: Math.min(settings.timeoutSeconds, 20), maxOutputBytes: 4096, signal: options.signal })
    const current = effective.stdout.trim()
    result.ok = true
    result.effective = current || null
    result.configured = settings.context || null
    result.items = contextSummary(current, names)
  } catch (error) {
    result.error = error.message
    result.hint = error.hint
  }
  return result
}

/** Read logs for the page's log viewer. Inputs are validated by the route. */
export async function readPodLogs(config, options) {
  const settings = settingsOf(config)
  const args = ['logs', options.pod, '--tail', String(options.tailLines), '--timestamps']
  const namespace = options.namespace || settings.namespace
  if (namespace) args.push('--namespace', namespace)
  if (options.container) args.push('--container', options.container)
  if (options.previous) args.push('--previous')
  const result = await runKubectl(settings, args, {
    timeoutSeconds: settings.timeoutSeconds,
    maxOutputBytes: settings.maxOutputBytes,
    truncate: 'tail',
    signal: options.signal,
  })
  return { text: formatKubectlResult(result), result }
}
