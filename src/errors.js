/** Error types and actionable hints for kubectl failures. */

export class KubeError extends Error {
  /**
   * @param {string} message - model- and user-readable explanation.
   * @param {{ code?: string, exitCode?: number | null, stderr?: string, stdout?: string, hint?: string }} [details]
   */
  constructor(message, details = {}) {
    super(message)
    this.name = 'KubeError'
    this.code = details.code ?? 'K8S_ERROR'
    this.exitCode = details.exitCode ?? null
    this.stderr = details.stderr ?? ''
    this.stdout = details.stdout ?? ''
    this.hint = details.hint
  }
}

const HINTS = [
  {
    test: /Unable to connect to the server|dial tcp|connection refused|connection to the server .*was refused|i\/o timeout|context deadline exceeded|no route to host|TLS handshake timeout|net\/http: TLS handshake timeout|Client\.Timeout/i,
    hint: 'The Kubernetes API server is unreachable from the DSH host. Check the kubeconfig server address, network access, VPN, and that the cluster is running.',
  },
  {
    test: /x509:|certificate signed by unknown authority|certificate is valid for|tls: failed to verify certificate/i,
    hint: 'TLS verification failed. Check that the kubeconfig certificate-authority data matches the API server and that the server address is correct.',
  },
  {
    test: /error loading config file|invalid configuration|no configuration has been provided|unable to load config|kubeconfig.*not.*found|no such file or directory.*config/i,
    hint: 'The kubeconfig could not be loaded. Verify the kubeconfig path in the plugin settings and that the file is readable by the DSH host.',
  },
  {
    test: /context ["']?[^"']+["']? does not exist|no context exists|context was not found/i,
    hint: 'The configured context does not exist in this kubeconfig. Choose an existing context on the K8s Manager page, or refresh the context list after checking that the kubeconfig defines it.',
  },
  {
    test: /getting credentials|exec: executable .* not found|no Auth Provider found|Unable to authenticate the request|token has expired|The provided credentials/i,
    hint: 'Authentication or credential refresh failed. Re-authenticate the kubeconfig on the DSH host (for example refresh an SSO, cloud, or exec-plugin login) and retry.',
  },
  {
    test: /You must be logged in to the server|Unauthorized|anonymous.*forbidden/i,
    hint: 'The kubeconfig identity was rejected by the API server. Verify that its client certificate or token is valid and not expired.',
  },
  {
    test: /is forbidden|Forbidden|cannot .* at the cluster scope|cannot .* in the namespace/i,
    hint: 'The kubeconfig identity lacks RBAC permission for this operation. Check the Role/RoleBinding or ClusterRole/ClusterRoleBinding for this user or service account.',
  },
  {
    test: /no matches for kind|the server doesn't have a resource type|the server could not find the requested resource/i,
    hint: 'The resource type, CRD, or API path may not exist on this cluster. Check the spelling/plural name and whether the CRD is installed.',
  },
  {
    test: /Metrics API not available|metrics\.k8s\.io.*unable|the server is currently unable to handle the request.*metrics/i,
    hint: 'The Metrics API is unavailable. Install or repair metrics-server, then retry k8s_top.',
  },
  {
    test: /unknown flag|flag provided but not defined|unknown shorthand flag/i,
    hint: 'kubectl rejected an argument. Check the kubectl version configured for this plugin and report the command text if the problem persists.',
  },
  {
    test: /timed out waiting for the condition|error: timed out waiting/i,
    hint: 'The requested condition was not met before the timeout. Inspect the resource with k8s_describe or k8s_get, then retry with a longer timeout if appropriate.',
  },
]

/** Return one concise, actionable hint for a kubectl error, if one applies. */
export function hintForError(text) {
  for (const { test, hint } of HINTS) {
    if (test.test(text)) return hint
  }
  return undefined
}

/** Bound and trim an error stream before showing it in a tool result. */
export function clipErrorText(text, maxChars = 8000) {
  const cleaned = String(text ?? '').replace(/\r\n/g, '\n').trim()
  if (cleaned.length <= maxChars) return cleaned
  return `${cleaned.slice(0, maxChars)}\n… [error output truncated]`
}

/**
 * Build a single readable error for a failed kubectl invocation.
 * @param {{ stderr?: string, stdout?: string, exitCode?: number | null, timedOut?: boolean, timeoutSeconds?: number }} result
 */
export function kubectlFailure(result) {
  const stderr = clipErrorText(result.stderr ?? '')
  const stdout = clipErrorText(result.stdout ?? '')
  if (result.timedOut) {
    const seconds = result.timeoutSeconds ?? 30
    return new KubeError(
      `kubectl did not finish within ${seconds}s and was stopped. Check connectivity with k8s_status, reduce the request size, or increase timeoutSeconds (in the plugin settings or this call).`,
      { code: 'KUBECTL_TIMEOUT' },
    )
  }
  const detail = stderr || stdout || (result.exitCode === null ? 'kubectl did not return an exit code.' : `kubectl exited with status ${result.exitCode}.`)
  const hint = hintForError(`${stderr}\n${stdout}`)
  const message = hint ? `${detail}\nHint: ${hint}` : detail
  return new KubeError(message, {
    code: 'KUBECTL_FAILED',
    exitCode: result.exitCode ?? null,
    stderr,
    stdout,
    hint,
  })
}
