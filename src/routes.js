/**
 * Same-origin, authenticated browser routes for the Kubernetes sidebar page.
 * These routes are read-only: configuration changes go through DSH's own
 * settings form service, never through custom mutation endpoints.
 */
import { getOverview, probeContexts, readPodLogs } from './cluster.js'
import { settingsOf } from './config.js'
import { KubeError } from './errors.js'
import {
  argsObject,
  containerArg,
  integerArg,
  namespaceArg,
  objectNameArg,
  validateNamespaceValue,
} from './validate.js'

export const ROUTES = {
  overview: '/api/dsh-k8s-manager/overview',
  contexts: '/api/dsh-k8s-manager/contexts',
  logs: '/api/dsh-k8s-manager/logs',
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  })
}

function failure(error, fallbackStatus = 500) {
  const known = error instanceof KubeError
  return json({
    ok: false,
    error: error?.message ?? String(error),
    hint: error?.hint ?? undefined,
    code: error?.code ?? 'K8S_PAGE_ERROR',
  }, known && error.code === 'INVALID_ARGUMENTS' ? 400 : fallbackStatus)
}

function parseLogQuery(searchParams) {
  const args = argsObject({
    pod: searchParams.get('pod') ?? undefined,
    namespace: searchParams.get('namespace') ?? undefined,
    container: searchParams.get('container') ?? undefined,
  }, ['pod', 'namespace', 'container'])
  const pod = objectNameArg(args, 'pod', { required: true })
  const namespace = namespaceArg(args)
  const container = containerArg(args, 'container')
  const rawTail = searchParams.get('tailLines')
  const tailLines = rawTail === null ? 200 : Number(rawTail)
  const tail = integerArg({ tailLines }, 'tailLines', { min: 1, max: 5000, defaultValue: 200, description: 'tailLines' })
  const previous = searchParams.get('previous') === '1' || searchParams.get('previous') === 'true'
  return { pod, namespace, container, tailLines: tail, previous }
}

function contextsOverride(config, searchParams) {
  const rawKubeconfig = searchParams.get('kubeconfig')
  const rawKubectl = searchParams.get('kubectlPath')
  if (rawKubeconfig === null && rawKubectl === null) return undefined
  for (const value of [rawKubeconfig, rawKubectl]) {
    if (value !== null && (value.length > 4096 || /[\u0000\r\n]/.test(value))) {
      throw new KubeError('Invalid kubeconfig or kubectl path in the contexts request.', { code: 'INVALID_ARGUMENTS' })
    }
  }
  return {
    ...settingsOf(config),
    kubeconfig: (rawKubeconfig ?? '').trim(),
    kubectlPath: (rawKubectl ?? '').trim(),
    context: '',
  }
}

/**
 * Register the page's three read-only routes on the DSH connection.
 * @param {object} connection - resolved `ctx.connection` service
 * @param {object} config - live plugin Config
 * @returns {Array<() => Promise<void>>} route disposers
 */
export function registerRoutes(connection, config) {
  const disposers = []
  const overviewHandler = async (request) => {
    try {
      const url = new URL(request.url)
      if (request.method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405)
      const namespace = validateNamespaceValue(url.searchParams.get('namespace') ?? '')
      return json(await getOverview(config, { namespace, signal: request.signal }))
    } catch (error) {
      return failure(error)
    }
  }
  const contextsHandler = async (request) => {
    try {
      if (request.method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405)
      const url = new URL(request.url)
      const settings = contextsOverride(config, url.searchParams)
      return json(await probeContexts(config, { signal: request.signal, settings }))
    } catch (error) {
      return failure(error)
    }
  }
  const logsHandler = async (request) => {
    try {
      if (request.method !== 'GET') return json({ ok: false, error: 'Method not allowed.' }, 405)
      const url = new URL(request.url)
      const query = parseLogQuery(url.searchParams)
      const result = await readPodLogs(config, { ...query, signal: request.signal })
      return json({ ok: true, ...query, text: result.text, truncated: result.result.truncated, exitCode: result.result.exitCode })
    } catch (error) {
      if (error instanceof KubeError && error.code === 'INVALID_ARGUMENTS') return failure(error, 400)
      return json({ ok: false, error: error?.message ?? String(error), hint: error?.hint ?? undefined }, 200)
    }
  }
  const routes = [
    { path: ROUTES.overview, handler: overviewHandler },
    { path: ROUTES.contexts, handler: contextsHandler },
    { path: ROUTES.logs, handler: logsHandler },
  ]
  for (const route of routes) {
    const dispose = connection.fetch.register({
      path: route.path,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: route.handler,
    })
    disposers.push(dispose)
  }
  return disposers
}
