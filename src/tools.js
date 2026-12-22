/**
 * Model-facing Kubernetes tools.
 *
 * Each definition is a plain ToolDefinition accepted by `ctx.tools.register`.
 * Keeping the Host half dependency-free (other than the Schemastery Config)
 * makes the bundle portable across DSH Web, Desktop, and CLI profiles.
 */
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { settingsOf } from './config.js'
import { KubeError } from './errors.js'
import { formatStatusText, inspectConnection } from './cluster.js'
import { formatKubectlResult, runKubectl, takeByBytes } from './kubectl.js'
import {
  argsObject,
  boolArg,
  containerArg,
  dryRunArg,
  enumArg,
  integerArg,
  invalidArgs,
  manifestArg,
  namespaceArg,
  objectNameArg,
  patchArg,
  resourceArg,
  resourceRef,
  selectorArg,
  stringArg,
  stringArrayArg,
  timeoutArg,
  validateNamespaceValue,
} from './validate.js'

const TOOL_BUDGET_MS = 310_000
const TIMEOUT_PROPERTY = {
  type: 'integer',
  description: 'Optional timeout in seconds for this call (1-300). Defaults to the configured timeout (30s unless changed).',
}
const OUTPUT = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : String(value ?? '') }],
}

function namespaceFlags(namespace) {
  return namespace ? ['--namespace', namespace] : []
}

function effectiveNamespace(args, settings) {
  const fromArgs = namespaceArg(args)
  if (fromArgs) return fromArgs
  if (settings.namespace) return validateNamespaceValue(settings.namespace)
  return undefined
}

function readOnlyMode(action) {
  return new KubeError(
    `${action} is blocked: the Kubernetes plugin is in read-only mode. Turn on "Allow cluster changes" on the Kubernetes page or set allowMutations: true in the plugin settings.`,
    { code: 'READ_ONLY_MODE' },
  )
}

function assertWritable(settings, action, dryRun = 'none') {
  if (!settings.allowMutations && dryRun === 'none') throw readOnlyMode(action)
}

function assertExecAllowed(settings) {
  if (!settings.allowExec) {
    throw new KubeError(
      'k8s_exec is disabled. Enable "Allow k8s_exec" on the Kubernetes page (or set allowExec: true in the plugin settings) before running commands in containers.',
      { code: 'EXEC_DISABLED' },
    )
  }
  if (!settings.allowMutations) throw readOnlyMode('k8s_exec')
}

function plainResourceType(value, field = 'resource') {
  if (value.includes('/') || value.includes(',')) {
    invalidArgs(`"${field}" must be a resource type only (for example deployment or statefulset), not resource/name.`)
  }
  return value
}

function fieldManagerArg(value) {
  if (value === undefined) return undefined
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.length > 128 || !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(trimmed)) {
    invalidArgs('"fieldManager" must be 1-128 characters of letters, digits, ".", "_", ":" or "-", starting with a letter or digit.')
  }
  return trimmed
}

function conditionArg(value) {
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.length > 512 || /[\u0000\r\n]/.test(trimmed)) {
    invalidArgs('"condition" must be a non-empty kubectl --for value such as "condition=Available" or "condition=Ready" (maximum 512 characters).')
  }
  return trimmed
}

function apiPathArg(args) {
  const value = stringArg(args, 'path', { required: true, maxLength: 4096, description: 'API path' })
  if (!value.startsWith('/') || value.startsWith('//')) {
    invalidArgs('"path" must be a Kubernetes API path beginning with a single "/" (for example /version or /apis/metrics.k8s.io/v1beta1/nodes).')
  }
  if (/(?:^|\/)\.\.(?:\/|$|\?)/.test(value)) invalidArgs('"path" must not contain ".." segments.')
  if (/\s/.test(value)) invalidArgs('"path" must not contain whitespace.')
  let decoded = value
  try { decoded = decodeURIComponent(value) } catch { invalidArgs('"path" contains invalid percent-encoding.') }
  if (/(?:^|\/)(?:proxy|portforward|exec|attach)(?:\/|\?|$)/i.test(value)
    || /(?:^|\/)(?:proxy|portforward|exec|attach)(?:\/|\?|$)/i.test(decoded)) {
    invalidArgs('"path" must not target Kubernetes API proxy routes or streaming subresources (proxy, portforward, exec, attach); a raw GET there can trigger side effects. Use k8s_logs, k8s_exec, or the dedicated tool instead.')
  }
  return value
}

function outputArg(args) {
  const output = enumArg(args, 'output', ['table', 'wide', 'name', 'json', 'yaml', 'jsonpath', 'custom-columns'], 'wide')
  const expression = stringArg(args, 'expression', { maxLength: 4096, description: 'output expression' })
  if (output === 'jsonpath' || output === 'custom-columns') {
    if (!expression) {
      invalidArgs(`"expression" is required when output is "${output}". Example: {.items[*].metadata.name}`)
    }
    return `--output=${output}=${expression}`
  }
  if (expression !== undefined) {
    invalidArgs('"expression" is only valid when output is "jsonpath" or "custom-columns".')
  }
  return `--output=${output}`
}

function ensureOneOf(name, selector) {
  if (!name && !selector) invalidArgs('provide either "name" or "selector" (or set a default namespace and use a narrower selection).')
}

/**
 * @param {object} config - live plugin Config (Volatile fields, or plain test values)
 * @returns {import('@deepseek-ai/dsh-tools').ToolDefinition[]}
 */
export function createTools(config) {
  return [
    {
      name: 'k8s_status',
      description:
        'Check the configured Kubernetes connection and inspect the current context, API server, server/client versions, contexts, node readiness, and active safety settings. '
        + 'This is a read-only diagnostic that never throws for an unreachable cluster; call it first when Kubernetes operations fail or after changing the kubeconfig.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (_args, exec) => {
        const settings = settingsOf(config)
        const text = formatStatusText(await inspectConnection(config, { signal: exec.signal }))
        if (Buffer.byteLength(text) <= settings.maxOutputBytes) return text
        return `${takeByBytes(text, settings.maxOutputBytes, 'head')}\n\n[status output truncated to maxOutputBytes; increase maxOutputBytes in the plugin settings if needed.]`
      },
    },
    {
      name: 'k8s_get',
      description:
        'Get or list Kubernetes resources, equivalent to `kubectl get`. Supports built-in resources and CRDs by type, a single object name, all namespaces, label/field selectors, and table, wide, name, JSON, YAML, JSONPath, or custom-columns output. '
        + 'Use JSON/YAML when you need full object fields; prefer selectors and JSONPath to keep output small. Read-only. For warnings, k8s_events is more convenient.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', description: 'Resource type or type.name, e.g. pods, deployments, nodes, services, or widgets.example.com. Comma-separated types are allowed by kubectl.' },
          name: { type: 'string', description: 'Optional single resource name. Omit to list resources.' },
          namespace: { type: 'string', description: 'Namespace to query. Defaults to the plugin default namespace or the kubeconfig default.' },
          allNamespaces: { type: 'boolean', description: 'Query every namespace (kubectl -A). Cannot be combined with namespace.' },
          selector: { type: 'string', description: 'Label selector, e.g. app=web,tier!=cache or app in (web,api).' },
          fieldSelector: { type: 'string', description: 'Field selector, e.g. status.phase=Running.' },
          output: { type: 'string', enum: ['table', 'wide', 'name', 'json', 'yaml', 'jsonpath', 'custom-columns'], description: 'Output format. Defaults to wide. Use json or yaml for complete objects.' },
          expression: { type: 'string', description: 'JSONPath (e.g. {.items[*].metadata.name}) or custom-columns (e.g. NAME:.metadata.name,PHASE:.status.phase) expression. Required for jsonpath/custom-columns; omit otherwise.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['resource'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'name', 'namespace', 'allNamespaces', 'selector', 'fieldSelector', 'output', 'expression', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = resourceArg(args)
        const name = objectNameArg(args, 'name')
        const allNamespaces = boolArg(args, 'allNamespaces', false)
        const explicitNamespace = namespaceArg(args)
        if (allNamespaces && explicitNamespace) invalidArgs('"namespace" and "allNamespaces" cannot be combined; omit namespace when allNamespaces is true.')
        const namespace = allNamespaces ? undefined : effectiveNamespace(args, settings)
        const selector = selectorArg(args, 'selector')
        const fieldSelector = selectorArg(args, 'fieldSelector')
        const outputFlag = outputArg(args)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const flags = [
          ...(allNamespaces ? ['--all-namespaces=true'] : namespaceFlags(namespace)),
          ...(selector ? [`--selector=${selector}`] : []),
          ...(fieldSelector ? [`--field-selector=${fieldSelector}`] : []),
          outputFlag,
        ]
        const commandArgs = ['get', ...flags, resource, ...(name ? [name] : [])]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_describe',
      description:
        'Show detailed human-readable information for a Kubernetes resource, equivalent to `kubectl describe`: conditions, container state, events, and related configuration. '
        + 'Provide a name, a label selector, or both. Read-only; for full fields use k8s_get with output json.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', description: 'Resource type, e.g. pod, deployment, node, or service.' },
          name: { type: 'string', description: 'Resource name. Optional when selector is provided.' },
          namespace: { type: 'string', description: 'Namespace of the resource.' },
          selector: { type: 'string', description: 'Label selector to describe matching resources.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['resource'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'name', 'namespace', 'selector', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = resourceArg(args)
        const name = objectNameArg(args, 'name')
        const selector = selectorArg(args, 'selector')
        ensureOneOf(name, selector)
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'describe',
          ...namespaceFlags(namespace),
          ...(selector ? [`--selector=${selector}`] : []),
          resource,
          ...(name ? [name] : []),
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_logs',
      description:
        'Fetch a bounded snapshot of container logs with `kubectl logs`. The target may be a pod name or a workload reference such as pod/my-pod, deployment/my-app, job/my-job, or statefulset/my-db. '
        + 'Use tailLines, sinceSeconds, container, previous, and timestamps to narrow results. Logs are non-streaming; when output is truncated the most recent lines are kept.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', description: 'Pod name or TYPE/NAME target, e.g. pod/my-pod or deployment/my-app.' },
          container: { type: 'string', description: 'Container name. Needed when the pod has multiple containers; cannot be combined with allContainers.' },
          namespace: { type: 'string', description: 'Namespace of the target.' },
          tailLines: { type: 'integer', description: 'Number of lines from the end to return (1-5000). Defaults to 200.' },
          sinceSeconds: { type: 'integer', description: 'Only return logs newer than this many seconds (1-2592000).' },
          timestamps: { type: 'boolean', description: 'Include RFC3339 timestamps on each log line.' },
          previous: { type: 'boolean', description: 'Return logs from the previous terminated container instance.' },
          allContainers: { type: 'boolean', description: 'Return logs for all containers in the pod (pods only; cannot be combined with container).' },
          prefix: { type: 'boolean', description: 'Prefix each log line with pod and container name; useful with allContainers.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['resource'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'container', 'namespace', 'tailLines', 'sinceSeconds', 'timestamps', 'previous', 'allContainers', 'prefix', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = resourceArg(args)
        const container = containerArg(args, 'container')
        const allContainers = boolArg(args, 'allContainers', false)
        if (container && allContainers) invalidArgs('"container" and "allContainers" cannot be combined.')
        const tailLines = integerArg(args, 'tailLines', { min: 1, max: 5000, defaultValue: 200, description: 'tailLines' })
        const sinceSeconds = integerArg(args, 'sinceSeconds', { min: 1, max: 2_592_000, description: 'sinceSeconds' })
        const timestamps = boolArg(args, 'timestamps', false)
        const previous = boolArg(args, 'previous', false)
        const prefix = boolArg(args, 'prefix', false)
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'logs', resource,
          ...namespaceFlags(namespace),
          ...(container ? ['--container', container] : []),
          ...(allContainers ? ['--all-containers=true'] : []),
          ...(prefix ? ['--prefix=true'] : []),
          `--tail=${tailLines}`,
          ...(sinceSeconds !== undefined ? [`--since=${sinceSeconds}s`] : []),
          ...(timestamps ? ['--timestamps=true'] : []),
          ...(previous ? ['--previous=true'] : []),
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal, truncate: 'tail' })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_events',
      description:
        'Show recent Kubernetes events (equivalent to `kubectl get events`), sorted by last timestamp. Use warningsOnly to focus on Warning events. Read-only; specify a namespace or allNamespaces to scope the result.',
      parameters: {
        type: 'object',
        properties: {
          namespace: { type: 'string', description: 'Namespace to inspect. Defaults to the plugin default namespace or the kubeconfig default.' },
          allNamespaces: { type: 'boolean', description: 'Show events from every namespace (kubectl -A). Cannot be combined with namespace.' },
          warningsOnly: { type: 'boolean', description: 'Only return events with type=Warning.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['namespace', 'allNamespaces', 'warningsOnly', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const allNamespaces = boolArg(args, 'allNamespaces', false)
        const explicitNamespace = namespaceArg(args)
        if (allNamespaces && explicitNamespace) invalidArgs('"namespace" and "allNamespaces" cannot be combined; omit namespace when allNamespaces is true.')
        const namespace = allNamespaces ? undefined : effectiveNamespace(args, settings)
        const warningsOnly = boolArg(args, 'warningsOnly', false)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'get', 'events',
          ...(allNamespaces ? ['--all-namespaces=true'] : namespaceFlags(namespace)),
          ...(warningsOnly ? ['--field-selector=type=Warning'] : []),
          '--sort-by=.lastTimestamp',
          '--output=wide',
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal, truncate: 'tail' })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_top',
      description:
        'Show CPU and memory usage from the Kubernetes Metrics API (equivalent to `kubectl top`). resource=nodes shows node usage; resource=pods shows pod usage and optionally per-container usage. Read-only; requires metrics-server.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', enum: ['nodes', 'pods'], description: 'What to measure: nodes or pods.' },
          name: { type: 'string', description: 'Optional node or pod name.' },
          namespace: { type: 'string', description: 'Namespace for pods (pods only).' },
          allNamespaces: { type: 'boolean', description: 'Show pods from all namespaces. Cannot be combined with name or namespace.' },
          containers: { type: 'boolean', description: 'Break pod usage down by container (pods only).' },
          sortBy: { type: 'string', enum: ['cpu', 'memory'], description: 'Sort rows by CPU or memory.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['resource'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'name', 'namespace', 'allNamespaces', 'containers', 'sortBy', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = enumArg(args, 'resource', ['nodes', 'pods'], 'nodes')
        const name = objectNameArg(args, 'name')
        const allNamespaces = boolArg(args, 'allNamespaces', false)
        const containers = boolArg(args, 'containers', false)
        const sortBy = enumArg(args, 'sortBy', ['cpu', 'memory'], undefined)
        const explicitNamespace = namespaceArg(args)
        if (allNamespaces && (name || explicitNamespace)) invalidArgs('"allNamespaces" cannot be combined with "name" or "namespace".')
        const namespace = resource === 'pods' && !allNamespaces ? effectiveNamespace(args, settings) : undefined
        if (resource === 'nodes' && (allNamespaces || explicitNamespace || containers)) invalidArgs('"namespace", "allNamespaces", and "containers" apply only when resource is "pods".')
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'top', resource,
          ...(name ? [name] : []),
          ...(resource === 'pods' && allNamespaces ? ['--all-namespaces=true'] : []),
          ...(resource === 'pods' && !allNamespaces ? namespaceFlags(namespace) : []),
          ...(containers ? ['--containers=true'] : []),
          ...(sortBy ? [`--sort-by=${sortBy}`] : []),
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_api',
      description:
        'GET a Kubernetes API path through `kubectl get --raw`, for API-only reads such as /version, /readyz?verbose, /apis, metrics.k8s.io resources, or CRD subresources. API server proxy routes and streaming subresources (proxy, portforward, exec, attach) are rejected. Read-only: use k8s_apply, k8s_patch, or k8s_delete for changes.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'API path beginning with "/", e.g. /version, /readyz?verbose, /apis/metrics.k8s.io/v1beta1/nodes, or /api/v1/namespaces/default/pods?limit=10.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['path'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['path', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const apiPath = apiPathArg(args)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const result = await runKubectl(settings, ['get', `--raw=${apiPath}`], { timeoutSeconds, signal: exec.signal })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_apply',
      description:
        'Declaratively create or update resources from a YAML or JSON manifest using `kubectl apply -f -` (server-side apply optional). Provide the full manifest inline; multi-document YAML is supported. '
        + 'Use dryRun=server to validate without changing the cluster. This mutates the cluster unless dryRun is set; only apply changes the user asked for.',
      parameters: {
        type: 'object',
        properties: {
          manifest: { type: 'string', description: 'YAML or JSON manifest containing one or more Kubernetes objects.' },
          namespace: { type: 'string', description: 'Namespace for namespaced objects; overrides the plugin default namespace.' },
          serverSide: { type: 'boolean', description: 'Use server-side apply. Defaults to false (client-side apply).' },
          fieldManager: { type: 'string', description: 'Field manager name for apply (1-128 safe characters). Defaults to dsh-k8s-manager for server-side apply.' },
          forceConflicts: { type: 'boolean', description: 'With serverSide only: take ownership of fields managed by another field manager. Use with care.' },
          dryRun: { type: 'string', enum: ['none', 'client', 'server'], description: 'none (default) applies; client or server only validates and returns the would-be result.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['manifest'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['manifest', 'namespace', 'serverSide', 'fieldManager', 'forceConflicts', 'dryRun', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const manifest = manifestArg(args)
        const serverSide = boolArg(args, 'serverSide', false)
        const forceConflicts = boolArg(args, 'forceConflicts', false)
        const dryRun = dryRunArg(args)
        if (forceConflicts && !serverSide) invalidArgs('"forceConflicts" requires "serverSide": true.')
        assertWritable(settings, 'k8s_apply', dryRun)
        const requestedManager = stringArg(args, 'fieldManager', { maxLength: 128, description: 'fieldManager' })
        const fieldManager = fieldManagerArg(requestedManager ?? (serverSide ? 'dsh-k8s-manager' : undefined))
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'apply', '-f', '-',
          ...namespaceFlags(namespace),
          ...(serverSide ? ['--server-side=true'] : []),
          ...(fieldManager ? [`--field-manager=${fieldManager}`] : []),
          ...(forceConflicts ? ['--force-conflicts=true'] : []),
          ...(dryRun !== 'none' ? [`--dry-run=${dryRun}`] : []),
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal, stdin: manifest })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_patch',
      description:
        'Patch one existing resource using `kubectl patch`. Provide a JSON or YAML patch string; patch types are strategic (default), merge, or json. '
        + 'This mutates the cluster unless dryRun is set. Only patch changes the user asked for.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', description: 'Resource type or type.group, e.g. deployment, deployment.apps, or widget.example.com.' },
          name: { type: 'string', description: 'Name of the resource to patch.' },
          namespace: { type: 'string', description: 'Namespace of the resource.' },
          patch: { type: 'string', description: 'JSON or YAML patch document, e.g. {"spec":{"replicas":3}}.' },
          type: { type: 'string', enum: ['strategic', 'merge', 'json'], description: 'Patch type. Defaults to strategic.' },
          dryRun: { type: 'string', enum: ['none', 'client', 'server'], description: 'none (default) applies; client or server only validates.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['resource', 'name', 'patch'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'name', 'namespace', 'patch', 'type', 'dryRun', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = resourceArg(args)
        const name = objectNameArg(args, 'name', { required: true })
        const patch = patchArg(args)
        const patchType = enumArg(args, 'type', ['strategic', 'merge', 'json'], 'strategic')
        const dryRun = dryRunArg(args)
        assertWritable(settings, 'k8s_patch', dryRun)
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-k8s-patch-'))
        try {
          const looksJson = /^[\s]*[{[]/.test(patch)
          const patchFile = path.join(directory, looksJson ? 'patch.json' : 'patch.yaml')
          await fs.writeFile(patchFile, patch, { encoding: 'utf8', mode: 0o600 })
          const commandArgs = [
            'patch', resourceRef(resource, name),
            ...namespaceFlags(namespace),
            `--type=${patchType}`,
            `--patch-file=${patchFile}`,
            ...(dryRun !== 'none' ? [`--dry-run=${dryRun}`] : []),
          ]
          const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal })
          return formatKubectlResult(result)
        } finally {
          await fs.rm(directory, { recursive: true, force: true }).catch(() => {})
        }
      },
    },
    {
      name: 'k8s_delete',
      description:
        'Delete one explicitly named Kubernetes object with `kubectl delete`. An explicit name is required; there is no selector, bulk, comma-type, `all`, or `--all` mode. Deleting certain kinds cascades through owner references (for example a Namespace deletes its contents, a Deployment its ReplicaSets/Pods, a CRD its custom resources). '
        + 'Destructive and irreversible unless dryRun is set; only delete what the user explicitly asked to remove. Prefer dryRun=client or server to preview the named target first.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', description: 'Resource type, e.g. pod, deployment, service, or widget.example.com.' },
          name: { type: 'string', description: 'Name of the single object to delete. Required.' },
          namespace: { type: 'string', description: 'Namespace of the resources.' },
          dryRun: { type: 'string', enum: ['none', 'client', 'server'], description: 'none (default) deletes; client or server only previews.' },
          ignoreNotFound: { type: 'boolean', description: 'Succeed if the resource is already absent. Defaults to true.' },
          wait: { type: 'boolean', description: 'Wait for deletion to complete. Defaults to true.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['resource', 'name'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'name', 'namespace', 'dryRun', 'ignoreNotFound', 'wait', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = plainResourceType(resourceArg(args))
        if (resource.toLowerCase() === 'all') invalidArgs('"resource" cannot be the special category "all"; name one concrete resource type.')
        const name = objectNameArg(args, 'name', { required: true })
        const dryRun = dryRunArg(args)
        assertWritable(settings, 'k8s_delete', dryRun)
        const namespace = effectiveNamespace(args, settings)
        const ignoreNotFound = boolArg(args, 'ignoreNotFound', true)
        const wait = boolArg(args, 'wait', true)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const finalArgs = [
          'delete', resourceRef(resource, name), ...namespaceFlags(namespace),
          `--ignore-not-found=${ignoreNotFound ? 'true' : 'false'}`,
          `--wait=${wait ? 'true' : 'false'}`,
          ...(dryRun !== 'none' ? [`--dry-run=${dryRun}`] : []),
          ...(wait ? [`--timeout=${timeoutSeconds}s`] : []),
        ]
        const result = await runKubectl(settings, finalArgs, { timeoutSeconds, signal: exec.signal })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_scale',
      description:
        'Change the replica count of a scalable resource with `kubectl scale` (for example a Deployment, StatefulSet, ReplicaSet, or a CRD with the scale subresource). '
        + 'This mutates the cluster unless dryRun is set. If a HorizontalPodAutoscaler manages the workload, scaling may be overwritten.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', description: 'Scalable resource type, e.g. deployment, statefulset, or replicaset.' },
          name: { type: 'string', description: 'Name of the resource.' },
          replicas: { type: 'integer', description: 'Desired replica count (0-10000).' },
          namespace: { type: 'string', description: 'Namespace of the resource.' },
          dryRun: { type: 'string', enum: ['none', 'client', 'server'], description: 'none (default) scales; client or server only previews.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['resource', 'name', 'replicas'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'name', 'replicas', 'namespace', 'dryRun', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = plainResourceType(resourceArg(args))
        const name = objectNameArg(args, 'name', { required: true })
        const replicas = integerArg(args, 'replicas', { required: true, min: 0, max: 10000, description: 'replicas' })
        const dryRun = dryRunArg(args)
        assertWritable(settings, 'k8s_scale', dryRun)
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'scale', resourceRef(resource, name),
          ...namespaceFlags(namespace),
          `--replicas=${replicas}`,
          ...(dryRun !== 'none' ? [`--dry-run=${dryRun}`] : []),
          `--timeout=${timeoutSeconds}s`,
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_rollout',
      description:
        'Inspect or control a Deployment, DaemonSet, or StatefulSet rollout with `kubectl rollout`: action=status shows progress, history lists revisions, restart triggers a rolling restart, undo rolls back, and pause/resume control a rollout. '
        + 'Actions restart, undo, pause, and resume mutate the cluster; only use them on user request.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['status', 'history', 'restart', 'undo', 'pause', 'resume'], description: 'Rollout operation to perform.' },
          resource: { type: 'string', description: 'Workload type. Defaults to deployment; typically deployment, statefulset, or daemonset.' },
          name: { type: 'string', description: 'Name of the workload.' },
          namespace: { type: 'string', description: 'Namespace of the workload.' },
          revision: { type: 'integer', description: 'Revision number for history or undo (for undo this maps to --to-revision).' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['action', 'name'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['action', 'resource', 'name', 'namespace', 'revision', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const action = enumArg(args, 'action', ['status', 'history', 'restart', 'undo', 'pause', 'resume'], 'status')
        const resource = plainResourceType(resourceArg({ resource: args.resource ?? 'deployment' }))
        const name = objectNameArg(args, 'name', { required: true })
        const revision = integerArg(args, 'revision', { min: 1, max: 2_147_483_647, description: 'revision' })
        if (revision !== undefined && !['history', 'undo'].includes(action)) invalidArgs('"revision" applies only to action=history or action=undo.')
        if (['restart', 'undo', 'pause', 'resume'].includes(action)) assertWritable(settings, `k8s_rollout action=${action}`)
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = ['rollout', action, resourceRef(resource, name), ...namespaceFlags(namespace)]
        if (action === 'status') commandArgs.push(`--timeout=${timeoutSeconds}s`)
        if (action === 'history' && revision !== undefined) commandArgs.push(`--revision=${revision}`)
        if (action === 'undo' && revision !== undefined) commandArgs.push(`--to-revision=${revision}`)
        const result = await runKubectl(settings, commandArgs, {
          timeoutSeconds,
          hardTimeoutMs: timeoutSeconds * 1000 + 5000,
          signal: exec.signal,
        })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_wait',
      description:
        'Wait for a condition on one or more Kubernetes resources with `kubectl wait`, for example condition=Available on a deployment or condition=Ready on a pod. '
        + 'Provide exactly one of name or selector. Returns when the condition is met or reports a timeout. Read-only; timeoutSeconds bounds the wait.',
      parameters: {
        type: 'object',
        properties: {
          resource: { type: 'string', description: 'Resource type, e.g. pod, deployment, job, or statefulset.' },
          name: { type: 'string', description: 'Name of the resource. Provide this or selector.' },
          selector: { type: 'string', description: 'Label selector for waiting on matching resources. Provide this or name.' },
          namespace: { type: 'string', description: 'Namespace of the resources.' },
          condition: { type: 'string', description: 'kubectl --for condition, e.g. condition=Available, condition=Ready, or jsonpath={.status.phase}=Succeeded.' },
          timeoutSeconds: { type: 'integer', description: 'Maximum seconds to wait (1-300). Defaults to the configured timeout.' },
        },
        required: ['resource', 'condition'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['resource', 'name', 'selector', 'namespace', 'condition', 'timeoutSeconds'])
        const settings = settingsOf(config)
        const resource = resourceArg(args)
        const name = objectNameArg(args, 'name')
        const selector = selectorArg(args, 'selector')
        if (Boolean(name) === Boolean(selector)) invalidArgs('provide exactly one of "name" or "selector".')
        const condition = conditionArg(stringArg(args, 'condition', { required: true, maxLength: 512, description: 'condition' }))
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'wait',
          ...(name ? [resourceRef(resource, name)] : [resource]),
          ...(selector ? [`--selector=${selector}`] : []),
          ...namespaceFlags(namespace),
          `--for=${condition}`,
          `--timeout=${timeoutSeconds}s`,
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal })
        return formatKubectlResult(result)
      },
    },
    {
      name: 'k8s_exec',
      description:
        'Run a non-interactive command inside a pod container with `kubectl exec` (no TTY, no stdin). Provide the command as an argv array, e.g. ["sh", "-c", "ls -la /app"]. '
        + 'Disabled by default: the user must enable "Allow exec" in the Kubernetes plugin settings. This can run arbitrary commands and mutate the container or cluster; only use it for explicitly requested diagnostics or actions.',
      parameters: {
        type: 'object',
        properties: {
          pod: { type: 'string', description: 'Pod name.' },
          container: { type: 'string', description: 'Container name; optional for single-container pods.' },
          namespace: { type: 'string', description: 'Namespace of the pod.' },
          command: { type: 'array', items: { type: 'string' }, description: 'Command argv array, e.g. ["sh", "-c", "cat /etc/hosts"]. Not a shell string; pass each argument separately.' },
          timeoutSeconds: TIMEOUT_PROPERTY,
        },
        required: ['pod', 'command'],
        additionalProperties: false,
      },
      output: OUTPUT,
      timeoutMs: TOOL_BUDGET_MS,
      execute: async (rawArgs, exec) => {
        const args = argsObject(rawArgs, ['pod', 'container', 'namespace', 'command', 'timeoutSeconds'])
        const settings = settingsOf(config)
        assertExecAllowed(settings)
        const pod = objectNameArg(args, 'pod', { required: true })
        const container = containerArg(args, 'container')
        const command = stringArrayArg(args, 'command', { required: true, maxItems: 200, maxLength: 4096, description: 'command' })
        const namespace = effectiveNamespace(args, settings)
        const timeoutSeconds = timeoutArg(args, 'timeoutSeconds', settings.timeoutSeconds)
        const commandArgs = [
          'exec',
          ...namespaceFlags(namespace),
          ...(container ? ['--container', container] : []),
          pod,
          '--',
          ...command,
        ]
        const result = await runKubectl(settings, commandArgs, { timeoutSeconds, signal: exec.signal, allowFailure: true })
        const formatted = formatKubectlResult(result, { includeExitCode: true })
        return formatted
      },
    },
  ]
}
