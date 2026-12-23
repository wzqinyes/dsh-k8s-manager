/**
 * kubectl execution layer.
 *
 * The plugin intentionally talks to Kubernetes only through kubectl: it
 * inherits every kubeconfig authentication mechanism (client certificates,
 * bearer tokens, exec credential plugins, cloud SSO) and supports CRDs,
 * discovery, logs, and exec without a second client implementation.
 *
 * Safety properties:
 *  - arguments are passed as an argv array to a real executable (never a shell);
 *  - .cmd/.bat wrappers are not executed; Windows users point kubectlPath at kubectl.exe;
 *  - output and runtime are bounded on every call;
 *  - kubeconfig contents are never read, logged, or returned.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { KubeError, kubectlFailure } from './errors.js'

/**
 * Clamp a one-shot string accumulator to an upper bound while remembering how
 * many bytes arrived. Head mode keeps the beginning; tail mode keeps the end.
 */
class BoundedText {
  constructor(limitBytes, mode) {
    this.limit = Math.max(1, limitBytes)
    this.mode = mode === 'tail' ? 'tail' : 'head'
    this.decoder = new StringDecoder('utf8')
    this.text = ''
    this.totalBytes = 0
    this.overflowed = false
  }

  push(chunk) {
    this.#append(this.decoder.write(chunk))
  }

  #append(text) {
    if (text.length === 0) return
    this.totalBytes += Buffer.byteLength(text)
    if (this.mode === 'head') {
      if (Buffer.byteLength(this.text) >= this.limit) {
        this.overflowed = true
        return
      }
      this.text += text
      if (Buffer.byteLength(this.text) > this.limit) {
        this.text = takeByBytes(this.text, this.limit, 'head')
        this.overflowed = true
      }
      return
    }
    this.text += text
    if (Buffer.byteLength(this.text) > this.limit * 2) {
      this.text = takeByBytes(this.text, this.limit * 2, 'tail')
      this.overflowed = true
    }
  }

  finish() {
    this.#append(this.decoder.end())
    if (this.totalBytes <= this.limit) {
      return { text: this.text, truncated: false, totalBytes: this.totalBytes }
    }
    const text = this.mode === 'tail'
      ? takeByBytes(this.text, this.limit, 'tail')
      : takeByBytes(this.text, this.limit, 'head')
    return { text, truncated: true, totalBytes: this.totalBytes }
  }
}

/** Slice a string to fit a UTF-8 byte budget from either end. */
export function takeByBytes(text, limitBytes, mode = 'head') {
  if (Buffer.byteLength(text) <= limitBytes) return text
  if (mode === 'tail') {
    let low = 0
    let high = text.length
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (Buffer.byteLength(text.slice(mid)) <= limitBytes) high = mid
      else low = mid + 1
    }
    let start = low
    // Do not begin on a low surrogate left behind by a cut through a pair.
    if (start > 0 && start < text.length && /[\uDC00-\uDFFF]/.test(text[start])) start += 1
    return text.slice(start)
  }
  let low = 0
  let high = text.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (Buffer.byteLength(text.slice(0, mid)) <= limitBytes) low = mid
    else high = mid - 1
  }
  let end = low
  if (end > 0 && end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end -= 1
  return text.slice(0, end)
}

/** Expand a leading ~ using the host user's home directory. */
export function expandHome(input) {
  if (typeof input !== 'string') return ''
  const value = input.trim()
  if (value === '~') return os.homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return path.join(os.homedir(), value.slice(2))
  return value
}

function resolveUserPath(input) {
  const expanded = expandHome(input)
  if (path.isAbsolute(expanded)) return path.normalize(expanded)
  return path.resolve(os.homedir(), expanded)
}

function isFile(candidate) {
  try {
    return fs.statSync(candidate).isFile()
  } catch {
    return false
  }
}

function unsupportedWrapperMessage(candidate, configured) {
  return new KubeError(
    `kubectl at "${candidate}" is a Windows batch wrapper (.cmd/.bat). For safety the plugin only runs real executables. `
      + `Set kubectlPath in the Kubernetes plugin settings to kubectl.exe${configured ? '' : ' (for example the kubectl.exe inside your Kubernetes installation)'}.`,
    { code: 'KUBECTL_WRAPPER_UNSUPPORTED' },
  )
}

/**
 * Resolve the required kubectl executable from the configured path.
 * PATH is intentionally not searched: the user must choose an executable.
 * @returns {{ path: string, source: 'configured' }}
 */
export function resolveKubectl(settings) {
  const configured = typeof settings.kubectlPath === 'string' ? settings.kubectlPath.trim() : ''
  const platform = process.platform

  if (!configured) {
    throw new KubeError(
      'kubectl executable is not configured. Enter or choose the kubectl executable in K8s Manager → Connection settings (for example kubectl.exe on Windows), then save.',
      { code: 'KUBECTL_REQUIRED' },
    )
  }
  const candidate = resolveUserPath(configured)
  const ext = path.extname(candidate).toLowerCase()
  if (platform === 'win32' && (ext === '.cmd' || ext === '.bat')) {
    throw unsupportedWrapperMessage(candidate, configured)
  }
  if (!isFile(candidate)) {
    throw new KubeError(
      `kubectl executable not found at "${candidate}". Enter or choose a real kubectl executable file in K8s Manager → Connection settings.`,
      { code: 'KUBECTL_NOT_FOUND' },
    )
  }
  return { path: candidate, source: 'configured' }
}

/**
 * Resolve the required kubeconfig that kubectl should use.
 * Deliberately never reads the file: kubectl resolves certificates, tokens,
 * and credential plugins on its own.
 * Environment KUBECONFIG and ~/.kube/config are intentionally not used as fallbacks:
 * the user must choose a kubeconfig file.
 * @returns {{ args: string[], source: 'configured', path: string, isExplicitFile: true }}
 */
export function resolveKubeconfig(settings) {
  const configured = typeof settings.kubeconfig === 'string' ? settings.kubeconfig.trim() : ''
  if (!configured) {
    throw new KubeError(
      'Kubeconfig path is not configured. Enter or choose a kubeconfig file in K8s Manager → Connection settings, then save.',
      { code: 'KUBECONFIG_REQUIRED' },
    )
  }
  const candidate = resolveUserPath(configured)
  if (!isFile(candidate)) {
    throw new KubeError(
      `Kubeconfig file not found: "${candidate}". Enter or choose a valid kubeconfig file in K8s Manager → Connection settings.`,
      { code: 'KUBECONFIG_NOT_FOUND' },
    )
  }
  return { args: [`--kubeconfig=${candidate}`], source: 'configured', path: candidate, isExplicitFile: true }
}

/** Global flags shared by every kubectl invocation. */
function globalArgs(settings, kubeconfig) {
  const args = [...kubeconfig.args]
  if (settings.context) args.push(`--context=${settings.context}`)
  return args
}

function abortError() {
  const error = new Error('Kubernetes operation was cancelled.')
  error.name = 'AbortError'
  return error
}

/**
 * Run one kubectl command with a bounded runtime and bounded output.
 *
 * @param {ReturnType<import('./config.js').settingsOf>} settings
 * @param {string[]} commandArgs - subcommand and arguments, without global
 *   kubeconfig/context flags (the runner prepends those).
 * @param {{ signal?: AbortSignal, stdin?: string, timeoutSeconds?: number, maxOutputBytes?: number, truncate?: 'head' | 'tail', allowFailure?: boolean, hardTimeoutMs?: number }} [options]
 * @returns {Promise<{ stdout: string, stderr: string, exitCode: number | null, signal: string | null, truncated: boolean, totalBytes: number, truncateMode: 'head' | 'tail', timeoutSeconds: number, durationMs: number }>}
 */
export function runKubectl(settings, commandArgs, options = {}) {
  if (!Array.isArray(commandArgs) || commandArgs.some(item => typeof item !== 'string')) {
    return Promise.reject(new KubeError('Internal error: kubectl arguments must be strings.', { code: 'INVALID_COMMAND' }))
  }
  const signal = options.signal
  if (signal?.aborted) return Promise.reject(abortError())

  let executable
  let kubeconfig
  try {
    executable = resolveKubectl(settings)
    kubeconfig = resolveKubeconfig(settings)
  } catch (error) {
    return Promise.reject(error)
  }
  const args = [...globalArgs(settings, kubeconfig), ...commandArgs]
  const timeoutSeconds = options.timeoutSeconds ?? settings.timeoutSeconds
  const hardTimeoutMs = options.hardTimeoutMs ?? Math.max(1000, timeoutSeconds * 1000 + 5000)
  const outputLimit = options.maxOutputBytes ?? settings.maxOutputBytes
  const truncateMode = options.truncate === 'tail' ? 'tail' : 'head'
  const stdout = new BoundedText(outputLimit, truncateMode)
  const stderr = new BoundedText(Math.min(outputLimit, 16384), 'head')
  const startedAt = Date.now()

  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(executable.path, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
        env: process.env,
        cwd: os.homedir(),
        shell: false,
      })
    } catch (error) {
      reject(new KubeError(`Could not start kubectl at "${executable.path}": ${error.message}`, { code: 'KUBECTL_SPAWN_FAILED' }))
      return
    }

    let settled = false
    let timedOut = false
    let aborted = false
    let killFallback
    let settleFallback
    let stopping = false

    const cleanup = () => {
      clearTimeout(timer)
      clearTimeout(killFallback)
      clearTimeout(settleFallback)
      signal?.removeEventListener('abort', onAbort)
      child.stdout?.removeAllListeners()
      child.stderr?.removeAllListeners()
    }
    const stop = () => {
      if (stopping) return
      stopping = true
      try { child.kill() } catch { /* process already gone */ }
      killFallback = setTimeout(() => {
        try { child.kill('SIGKILL') } catch { /* process already gone */ }
      }, 2000)
      killFallback.unref?.()
      // A credential helper or grandchild can keep inherited pipes open after
      // kubectl exits. Do not let an aborted/timed-out call hang on `close`.
      settleFallback = setTimeout(() => {
        try { child.stdout?.destroy(); child.stderr?.destroy() } catch { /* already closed */ }
        if (aborted) fail(abortError())
        else if (timedOut) fail(kubectlFailure({ stderr: '', stdout: '', timedOut: true, timeoutSeconds }))
      }, 5000)
      settleFallback.unref?.()
    }
    const timer = setTimeout(() => {
      timedOut = true
      stop()
    }, hardTimeoutMs)
    timer.unref?.()
    const onAbort = () => {
      aborted = true
      stop()
    }
    signal?.addEventListener('abort', onAbort, { once: true })

    const fail = (error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }
    const done = (result) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(result)
    }

    child.stdout?.on('data', chunk => stdout.push(chunk))
    child.stderr?.on('data', chunk => stderr.push(chunk))
    child.stdin?.on('error', () => { /* kubectl may exit before reading stdin */ })
    child.on('error', (error) => {
      fail(new KubeError(
        `Could not start kubectl at "${executable.path}": ${error.message}. Check kubectlPath in the Kubernetes plugin settings.`,
        { code: 'KUBECTL_SPAWN_FAILED' },
      ))
    })
    child.on('close', (exitCode, exitSignal) => {
      const out = stdout.finish()
      const err = stderr.finish()
      const durationMs = Date.now() - startedAt
      if (aborted) {
        fail(abortError())
        return
      }
      if (timedOut) {
        fail(kubectlFailure({ stderr: err.text, stdout: out.text, timedOut: true, timeoutSeconds }))
        return
      }
      const result = {
        stdout: out.text,
        stderr: err.text,
        exitCode,
        signal: exitSignal,
        truncated: out.truncated || err.truncated,
        stdoutTruncated: out.truncated,
        stderrTruncated: err.truncated,
        totalBytes: out.totalBytes,
        outputLimit,
        truncateMode,
        timeoutSeconds,
        durationMs,
      }
      if (exitCode !== 0 && options.allowFailure !== true) {
        fail(kubectlFailure(result))
        return
      }
      done(result)
    })

    try {
      if (options.stdin !== undefined) child.stdin?.end(String(options.stdin), 'utf8')
      else child.stdin?.end()
    } catch {
      // The close/error handlers report the real failure.
    }
  })
}

/**
 * Convert a successful or intentionally tolerated kubectl result to text for
 * the model. Preserves stdout, includes stderr when present, and explains any
 * output truncation with enough context to narrow the next call.
 */
export function formatKubectlResult(result, options = {}) {
  const parts = []
  const out = result.stdout.replace(/\s+$/, '')
  const err = result.stderr.replace(/\s+$/, '')
  if (out) parts.push(out)
  if (err) parts.push(out ? `[stderr]\n${err}` : err)
  if (options.includeExitCode === true || result.exitCode !== 0) {
    parts.push(result.exitCode === 0 ? '[exit code: 0]' : result.exitCode === null ? '[exit code: null]' : `[exit code: ${result.exitCode}]`)
  }
  if (result.truncated) {
    const kept = result.truncateMode === 'tail' ? 'last' : 'first'
    const limitBytes = options.limitBytes ?? result.outputLimit
    const limitKb = typeof limitBytes === 'number' ? Math.round(limitBytes / 1024) : 0
    const totalKb = Math.ceil(result.totalBytes / 1024)
    parts.push(
      `[output truncated: showing the ${kept} ${limitKb ? `${limitKb} KiB` : 'configured byte limit'} of about ${totalKb} KiB. `
        + (result.truncateMode === 'tail'
          ? 'Reduce tailLines/sinceSeconds or narrow the pod/container for more context.'
          : 'Use selectors, a JSONPath projection, a namespace filter, or a larger maxOutputBytes setting to narrow the request.')
        + ']',
    )
  }
  return parts.length > 0 ? parts.join('\n\n') : '(kubectl returned no output)'
}
