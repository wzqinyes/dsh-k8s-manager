/**
 * Live configuration for the Kubernetes manager.
 *
 * Every field is volatile so that a connection change (kubeconfig path,
 * context, safety switches, output limits) takes effect on the next tool call
 * without reloading the plugin. The same schema powers the settings form in
 * the Kubernetes page through DSH's `configForms` service.
 */
import z from '@deepseek-ai/schemastery'

export const DEFAULT_SETTINGS = Object.freeze({
  connectionName: '',
  kubeconfig: '',
  context: '',
  kubectlPath: '',
  namespace: '',
  allowMutations: true,
  allowExec: false,
  timeoutSeconds: 30,
  maxOutputBytes: 65536,
})

export const MIN_TIMEOUT_SECONDS = 5
export const MAX_TIMEOUT_SECONDS = 300
export const MIN_OUTPUT_BYTES = 4096
export const MAX_OUTPUT_BYTES = 262144

export const Config = z.object({
  connectionName: z.string()
    .default('')
    .description('Display name of the current connection. Shown in History and used to switch, edit, or delete saved connections.')
    .volatile(),
  kubeconfig: z.string()
    .default('')
    .description('Path to a kubeconfig file. Enter or choose the path in the K8s Manager; ~/ is expanded and relative paths resolve from the DSH host home directory.')
    .volatile(),
  context: z.string()
    .default('')
    .description('Kube context to use. Leave empty to use the kubeconfig current-context.')
    .volatile(),
  kubectlPath: z.string()
    .default('')
    .description('Path to the kubectl executable. Enter or choose the path in the K8s Manager (kubectl.exe on Windows; kubectl on Linux and macOS).')
    .volatile(),
  namespace: z.string()
    .default('')
    .description('Default namespace for namespaced operations. Leave empty to use the kubeconfig default.')
    .volatile(),
  allowMutations: z.boolean()
    .default(true)
    .description('Allow apply, patch, delete, scale, and rollout changes. Turn off for read-only access.')
    .volatile(),
  allowExec: z.boolean()
    .default(false)
    .description('Expose k8s_exec. Disabled by default because it runs arbitrary commands inside containers.')
    .volatile(),
  timeoutSeconds: z.number()
    .step(1)
    .min(MIN_TIMEOUT_SECONDS)
    .max(MAX_TIMEOUT_SECONDS)
    .default(30)
    .description('Maximum time in seconds for one kubectl operation.')
    .volatile(),
  maxOutputBytes: z.number()
    .step(1)
    .min(MIN_OUTPUT_BYTES)
    .max(MAX_OUTPUT_BYTES)
    .default(65536)
    .description('Maximum UTF-8 bytes of stdout returned from one tool call.')
    .volatile(),
  showInSidebar: z.boolean()
    .default(true)
    .description('Show the K8s Manager entry in the DSH sidebar. Change it from the K8s Manager page header or the plugin detail page.')
    .volatile(),
  kubeconfigHistory: z.string()
    .default('[]')
    .description('Internal JSON list of saved connections (connection name, kubeconfig, kubectl executable, context, namespace, safety switches, and limits). Managed by the K8s Manager page.')
    .volatile(),
})

/** Read one config entry whether it is a live Volatile reference or a plain value. */
export function readValue(config, key) {
  const value = config?.[key]
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    return value.get()
  }
  return value
}

function text(value, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback
}

function integer(value, fallback, min, max) {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(number)))
}

/**
 * Snapshot live configuration into plain values, applying defaults and bounds.
 * Schema validation normally guarantees these types; the normalizer also lets
 * unit tests and older stored configs call the core safely.
 */
export function settingsOf(config) {
  const allowMutations = readValue(config, 'allowMutations')
  const allowExec = readValue(config, 'allowExec')
  return {
    connectionName: text(readValue(config, 'connectionName')),
    kubeconfig: text(readValue(config, 'kubeconfig')),
    context: text(readValue(config, 'context')),
    kubectlPath: text(readValue(config, 'kubectlPath')),
    namespace: text(readValue(config, 'namespace')),
    allowMutations: allowMutations !== false,
    allowExec: allowExec === true,
    timeoutSeconds: integer(
      readValue(config, 'timeoutSeconds'),
      DEFAULT_SETTINGS.timeoutSeconds,
      MIN_TIMEOUT_SECONDS,
      MAX_TIMEOUT_SECONDS,
    ),
    maxOutputBytes: integer(
      readValue(config, 'maxOutputBytes'),
      DEFAULT_SETTINGS.maxOutputBytes,
      MIN_OUTPUT_BYTES,
      MAX_OUTPUT_BYTES,
    ),
  }
}
