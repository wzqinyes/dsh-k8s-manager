import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'
import { Config, DEFAULT_SETTINGS, settingsOf } from '../src/config.js'
import { summariseNodes } from '../src/cluster.js'
import { KubeError, hintForError, kubectlFailure } from '../src/errors.js'
import { expandHome, formatKubectlResult, resolveKubeconfig, resolveKubectl, takeByBytes } from '../src/kubectl.js'
import { createTools } from '../src/tools.js'
import {
  argsObject,
  containerArg,
  integerArg,
  manifestArg,
  namespaceArg,
  objectNameArg,
  resourceArg,
  selectorArg,
  stringArrayArg,
  timeoutArg,
  validateNamespaceValue,
} from '../src/validate.js'

const tempDirs = []
async function tempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-k8s-unit-'))
  tempDirs.push(dir)
  return dir
}
after(async () => {
  await Promise.all(tempDirs.map(dir => fs.rm(dir, { recursive: true, force: true })))
})

function expectInvalid(fn, pattern) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof KubeError)
    assert.equal(error.code, 'INVALID_ARGUMENTS')
    if (pattern) assert.match(error.message, pattern)
    return true
  })
}

test('Config has live defaults and validates its schema', () => {
  const parsed = Config({})
  assert.equal(typeof parsed.kubeconfig.get, 'function')
  assert.equal(parsed.kubeconfigHistory.get(), '[]')
  assert.deepEqual(settingsOf(parsed), DEFAULT_SETTINGS)
  assert.equal(parsed.allowMutations.get(), true)
  assert.equal(parsed.allowExec.get(), false)
  assert.equal(parsed.timeoutSeconds.get(), 30)
  assert.equal(parsed.maxOutputBytes.get(), 65536)
  assert.equal(parsed.showInSidebar.get(), true)
  assert.equal(Config({ showInSidebar: false }).showInSidebar.get(), false)
  assert.throws(() => Config({ timeoutSeconds: 1 }))
  assert.throws(() => Config({ allowExec: 'yes' }))
  assert.throws(() => Config({ showInSidebar: 'yes' }))
})

test('settingsOf reads Volatile and plain values and clamps numbers', () => {
  const parsed = Config({ kubeconfig: '  /tmp/a  ', kubectlPath: ' /usr/bin/kubectl ', context: ' dev ', allowExec: true })
  const live = settingsOf(parsed)
  assert.equal(live.kubeconfig, '/tmp/a')
  assert.equal(live.kubectlPath, '/usr/bin/kubectl')
  assert.equal(live.context, 'dev')
  assert.equal(live.allowExec, true)
  assert.equal(settingsOf({ timeoutSeconds: 1, maxOutputBytes: 999999999 }).timeoutSeconds, 5)
  assert.equal(settingsOf({ timeoutSeconds: 1, maxOutputBytes: 999999999 }).maxOutputBytes, 262144)
  assert.equal(settingsOf({ allowMutations: false }).allowMutations, false)
})

test('expandHome resolves ~ paths', () => {
  assert.equal(expandHome('~'), os.homedir())
  assert.equal(expandHome('~/kube/config'), path.join(os.homedir(), 'kube', 'config'))
  if (process.platform === 'win32') assert.equal(expandHome('~\\kube\\config'), path.join(os.homedir(), 'kube', 'config'))
  assert.equal(expandHome('  ~/.kube/config  '), path.join(os.homedir(), '.kube', 'config'))
  assert.equal(expandHome('relative'), 'relative')
})

test('resolveKubeconfig requires an explicitly configured file and ignores environment fallbacks', async () => {
  const dir = await tempDir()
  const file = path.join(dir, 'config')
  await fs.writeFile(file, 'apiVersion: v1\nkind: Config\n')
  const explicit = resolveKubeconfig({ kubeconfig: file })
  assert.equal(explicit.source, 'configured')
  assert.deepEqual(explicit.args, [`--kubeconfig=${file}`])
  assert.equal(explicit.path, file)

  await assert.rejects(
    async () => resolveKubeconfig({ kubeconfig: '' }, { KUBECONFIG: 'C:/one/config;C:/two/config' }),
    error => error instanceof KubeError && error.code === 'KUBECONFIG_REQUIRED' && /not configured/i.test(error.message),
  )
  await assert.rejects(
    async () => resolveKubeconfig({ kubeconfig: path.join(dir, 'missing') }),
    error => error instanceof KubeError && error.code === 'KUBECONFIG_NOT_FOUND' && /file not found/i.test(error.message),
  )
})

test('resolveKubectl requires an explicitly configured executable and refuses Windows command wrappers', async () => {
  const dir = await tempDir()
  const isWindows = process.platform === 'win32'
  const name = isWindows ? 'kubectl.exe' : 'kubectl'
  const executable = path.join(dir, name)
  await fs.writeFile(executable, 'placeholder')
  const explicit = resolveKubectl({ kubectlPath: executable })
  assert.equal(explicit.source, 'configured')
  assert.equal(explicit.path, executable)

  await assert.rejects(
    async () => resolveKubectl({ kubectlPath: '' }, { PATH: dir }),
    error => error instanceof KubeError && error.code === 'KUBECTL_REQUIRED' && /not configured/i.test(error.message),
  )
  await assert.rejects(
    async () => resolveKubectl({ kubectlPath: path.join(dir, 'missing-kubectl') }),
    error => error instanceof KubeError && error.code === 'KUBECTL_NOT_FOUND',
  )
  if (isWindows) {
    const wrapper = path.join(dir, 'kubectl.cmd')
    await fs.writeFile(wrapper, '@echo off\nkubectl.exe %*\n')
    await assert.rejects(
      async () => resolveKubectl({ kubectlPath: wrapper }),
      error => error instanceof KubeError && error.code === 'KUBECTL_WRAPPER_UNSUPPORTED',
    )
  }
})

test('Windows backslash paths resolve for kubeconfig and kubectl', { skip: process.platform !== 'win32' }, async () => {
  const dir = await tempDir()
  const kubeconfig = path.join(dir, 'config')
  const kubectl = path.join(dir, 'kubectl.exe')
  await fs.writeFile(kubeconfig, 'apiVersion: v1\nkind: Config\n')
  await fs.writeFile(kubectl, 'placeholder')
  assert.ok(kubeconfig.includes('\\') && kubectl.includes('\\'))
  const configResult = resolveKubeconfig({ kubeconfig }, {})
  assert.equal(configResult.source, 'configured')
  assert.deepEqual(configResult.args, [`--kubeconfig=${kubeconfig}`])
  const kubectlResult = resolveKubectl({ kubectlPath: kubectl }, { PATH: '' })
  assert.equal(kubectlResult.source, 'configured')
  assert.equal(kubectlResult.path, kubectl)
})

test('takeByBytes respects UTF-8 byte budgets at both ends', () => {
  const text = 'ab中文cd'
  assert.equal(takeByBytes(text, 1024, 'head'), text)
  assert.equal(takeByBytes(text, 5, 'head'), 'ab中')
  assert.equal(takeByBytes(text, 5, 'tail'), '文cd')
  assert.equal(takeByBytes(text, 4, 'head'), 'ab')
  assert.equal(takeByBytes(text, 4, 'tail'), 'cd')
  assert.equal(takeByBytes('😀😀', 4, 'head'), '😀')
})

test('formatKubectlResult formats stdout, stderr, exit status and truncation', () => {
  const ok = formatKubectlResult({ stdout: 'hello\n', stderr: 'warning\n', exitCode: 0, truncated: false })
  assert.equal(ok, 'hello\n\n[stderr]\nwarning')
  const failed = formatKubectlResult({ stdout: '', stderr: 'failed', exitCode: 3, truncated: false })
  assert.match(failed, /failed/)
  assert.match(failed, /\[exit code: 3\]/)
  const cut = formatKubectlResult({
    stdout: 'prefix…', stderr: '', exitCode: 0, truncated: true, truncateMode: 'tail', outputLimit: 8192, totalBytes: 20000,
  })
  assert.match(cut, /output truncated: showing the last 8 KiB/)
  assert.match(cut, /about 20 KiB/)
})

test('error helpers give useful hints and bounded text', () => {
  assert.match(hintForError('The connection to the server localhost:6443 was refused'), /API server is unreachable/)
  assert.match(hintForError('Error from server (Forbidden): pods is forbidden'), /RBAC/)
  assert.match(hintForError('error: timed out waiting for the condition'), /condition was not met/)
  const failure = kubectlFailure({ stderr: 'Error from server (NotFound): pods "nope" not found', exitCode: 1 })
  assert.equal(failure.code, 'KUBECTL_FAILED')
  assert.match(failure.message, /NotFound/)
  const timeout = kubectlFailure({ timedOut: true, timeoutSeconds: 7 })
  assert.equal(timeout.code, 'KUBECTL_TIMEOUT')
  assert.match(timeout.message, /did not finish within 7s/)
  assert.match(timeout.message, /k8s_status/)
})

test('argument validators reject malformed, oversized and option-like input', () => {
  expectInvalid(() => argsObject({ nope: 1 }, ['resource']), /unknown parameter/)
  expectInvalid(() => argsObject([], ['resource']), /expected an object/)
  expectInvalid(() => resourceArg({ resource: '--help' }), /resource type/)
  expectInvalid(() => resourceArg({}), /required/)
  expectInvalid(() => objectNameArg({ name: '--namespace=evil' }, 'name'), /valid Kubernetes object name/)
  expectInvalid(() => namespaceArg({ namespace: 'Default' }), /namespace name/)
  expectInvalid(() => containerArg({ container: 'bad name' }), /container name/)
  expectInvalid(() => integerArg({ replicas: 2.5 }, 'replicas', { min: 0, max: 10 }), /integer/)
  expectInvalid(() => integerArg({ replicas: 11 }, 'replicas', { min: 0, max: 10 }), /between 0 and 10/)
  expectInvalid(() => timeoutArg({ timeoutSeconds: 301 }), /between 1 and 300/)
  expectInvalid(() => stringArrayArg({ command: ['echo', ''] }, 'command'), /must not be empty/)
  expectInvalid(() => selectorArg({ selector: 'a=b\nc=d' }), /newline/)
  expectInvalid(() => manifestArg({ manifest: '   ' }), /non-empty/)
  expectInvalid(() => validateNamespaceValue('a/b'), /namespace name/)
  assert.equal(validateNamespaceValue(''), '')
  assert.equal(validateNamespaceValue('demo-ns'), 'demo-ns')
  assert.equal(argsObject({ resource: 'pods' }, ['resource']).resource, 'pods')
})

test('safety gates run before any kubectl process is started', async () => {
  const blocked = Object.fromEntries(createTools({
    kubeconfig: 'C:/definitely/missing/kubeconfig',
    kubectlPath: process.execPath,
    allowMutations: false,
    allowExec: false,
  }).map(tool => [tool.name, tool]))
  const exec = { signal: new AbortController().signal }
  await assert.rejects(blocked.k8s_apply.execute({ manifest: 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: x\n' }, exec), error => error.code === 'READ_ONLY_MODE')
  await assert.rejects(blocked.k8s_exec.execute({ pod: 'x', command: ['true'] }, exec), error => error.code === 'EXEC_DISABLED')
  await assert.rejects(blocked.k8s_scale.execute({ resource: 'deployment', name: 'x', replicas: 1 }, exec), error => error.code === 'READ_ONLY_MODE')
  await assert.rejects(blocked.k8s_delete.execute({ resource: 'pod', name: 'x' }, exec), error => error.code === 'READ_ONLY_MODE')
  await assert.rejects(blocked.k8s_rollout.execute({ action: 'restart', name: 'x' }, exec), error => error.code === 'READ_ONLY_MODE')
  // Dry-run is allowed in read-only mode and should reach config resolution instead of being blocked.
  await assert.rejects(blocked.k8s_apply.execute({ manifest: 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: x\n', dryRun: 'server' }, exec), error => error.code === 'KUBECONFIG_NOT_FOUND')
})

test('unknown parameters and bad cross-field combinations fail with INVALID_ARGUMENTS', async () => {
  const tools = Object.fromEntries(createTools({ kubeconfig: 'C:/definitely/missing/kubeconfig' }).map(tool => [tool.name, tool]))
  const exec = { signal: new AbortController().signal }
  await assert.rejects(tools.k8s_get.execute({ resource: 'pods', unexpected: true }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_get.execute({ resource: 'pods', namespace: 'a', allNamespaces: true }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_get.execute({ resource: 'pods', output: 'jsonpath' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_delete.execute({ resource: 'pods' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_delete.execute({ resource: 'pods', name: 'a', selector: 'x=y' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_delete.execute({ resource: 'all', name: 'a' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_delete.execute({ resource: 'pods,deployments', name: 'a' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_logs.execute({ resource: 'pod/x', container: 'c', allContainers: true }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_apply.execute({ manifest: 'kind: ConfigMap', serverSide: false, forceConflicts: true }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_rollout.execute({ action: 'restart', name: 'x', revision: 2 }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_wait.execute({ resource: 'deployment', name: 'x', condition: 'bad\ncondition' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_api.execute({ path: 'version' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_api.execute({ path: '/api/../secrets' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_api.execute({ path: '/api/v1/namespaces/default/services/http:web:80/proxy/' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_api.execute({ path: '/api/v1/nodes/n1/proxy/healthz' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_api.execute({ path: '/api/v1/namespaces/default/pods/p/exec?command=id' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_top.execute({ resource: 'nodes', namespace: 'default' }, exec), error => error.code === 'INVALID_ARGUMENTS')
  await assert.rejects(tools.k8s_top.execute({ resource: 'nodes', allNamespaces: true }, exec), error => error.code === 'INVALID_ARGUMENTS')
})

test('missing kubeconfig produces an actionable error from read tools', async () => {
  const tools = Object.fromEntries(createTools({ kubeconfig: 'C:/definitely/missing/kubeconfig', kubectlPath: 'C:/definitely/missing/kubectl.exe' }).map(tool => [tool.name, tool]))
  await assert.rejects(
    tools.k8s_get.execute({ resource: 'pods' }, { signal: new AbortController().signal }),
    error => error instanceof KubeError && error.code === 'KUBECTL_NOT_FOUND' && /kubectl/.test(error.message),
  )
})

test('node summaries are capped at 250 rows while counts cover the full list', () => {
  const items = Array.from({ length: 251 }, (_, index) => ({
    metadata: { name: `node-${String(index).padStart(3, '0')}`, labels: { 'node-role.kubernetes.io/worker': '' } },
    status: {
      conditions: [{ type: 'Ready', status: index % 2 === 0 ? 'True' : 'False' }],
      addresses: [{ type: 'InternalIP', address: `10.0.0.${index % 250}` }],
      nodeInfo: { kubeletVersion: 'v1.37.4' },
    },
  }))
  const summary = summariseNodes({ items })
  assert.equal(summary.total, 251)
  assert.equal(summary.ready, 126)
  assert.equal(summary.items.length, 250)
  assert.equal(summary.truncated, true)
  assert.equal(summary.items[0].roles.join(','), 'worker')
})
