/**
 * Live Kubernetes integration test.
 *
 * Requires a disposable test context (the test creates and deletes its own
 * namespace) and is skipped unless K8S_TEST_KUBECONFIG points at a working
 * kubeconfig:
 *
 *   $env:K8S_TEST_KUBECONFIG = 'C:\Users\me\.kube\config'
 *   $env:K8S_TEST_KUBECTL = 'C:\Program Files\Kubernetes\kubectl.exe' # optional
 *   $env:K8S_TEST_IMAGE = 'busybox:1.36'                            # optional
 *   $env:K8S_TEST_METRICS = '1'                                     # optional
 *   npm run test:integration
 */
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { after, before, test } from 'node:test'
import { createTools } from '../src/tools.js'
import { KubeError } from '../src/errors.js'

const kubeconfig = process.env.K8S_TEST_KUBECONFIG ?? ''
const enabled = kubeconfig.trim() !== ''
const kubectlPath = process.env.K8S_TEST_KUBECTL ?? ''
const testImage = process.env.K8S_TEST_IMAGE ?? 'busybox:1.36'
const namespace = `dsh-k8s-e2e-${Date.now().toString(36)}-${randomBytes(2).toString('hex')}`
const exec = () => ({ signal: new AbortController().signal })
let created = false

const baseSettings = {
  kubeconfig,
  kubectlPath,
  context: process.env.K8S_TEST_CONTEXT ?? '',
  namespace: '',
  allowMutations: true,
  allowExec: true,
  timeoutSeconds: 90,
  maxOutputBytes: 65536,
}
const adminTools = Object.fromEntries(createTools(baseSettings).map(tool => [tool.name, tool]))
const tools = Object.fromEntries(createTools({ ...baseSettings, namespace }).map(tool => [tool.name, tool]))

const deploymentManifest = `apiVersion: v1
kind: ConfigMap
metadata:
  name: demo-config
data:
  greeting: hello
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: demo-web
  labels:
    app: dsh-k8s-e2e
spec:
  replicas: 2
  selector:
    matchLabels:
      app: dsh-k8s-e2e
  template:
    metadata:
      labels:
        app: dsh-k8s-e2e
    spec:
      containers:
      - name: web
        image: ${testImage}
        imagePullPolicy: IfNotPresent
        command: ["sh", "-c", "echo dsh-k8s-manager-ready; sleep 3600"]
`

before(async () => {
  if (!enabled) return
  const result = await adminTools.k8s_status.execute({}, exec())
  assert.match(result, /Kubernetes connection: CONNECTED/)
  const applied = await adminTools.k8s_apply.execute({
    manifest: `apiVersion: v1\nkind: Namespace\nmetadata:\n  name: ${namespace}\n`,
  }, exec())
  assert.match(applied, new RegExp(`namespace/${namespace} created`))
  created = true
})

after(async () => {
  if (!enabled || !created) return
  try {
    await adminTools.k8s_delete.execute({ resource: 'namespace', name: namespace, timeoutSeconds: 120 }, exec())
  } catch (error) {
    // Report a cleanup hazard without failing assertions that already ran.
    process.stderr.write(`cleanup failed for namespace ${namespace}: ${error.message}\n`)
  }
})

test('k8s_status reports a connected context and nodes', { skip: !enabled, timeout: 60_000 }, async () => {
  const output = await tools.k8s_status.execute({}, exec())
  assert.match(output, /Kubernetes connection: CONNECTED/)
  assert.match(output, /API server: https?:\/\//)
  assert.match(output, /Nodes: \d+\/\d+ ready/)
  assert.match(output, /Kubernetes connection/)
})

test('k8s_api performs a read-only raw API GET', { skip: !enabled, timeout: 60_000 }, async () => {
  const output = await tools.k8s_api.execute({ path: '/version' }, exec())
  assert.match(output, /"gitVersion"\s*:\s*"v\d+/)
})

test('k8s_apply creates a ConfigMap and Deployment; k8s_get returns JSONPath and YAML', { skip: !enabled, timeout: 120_000 }, async () => {
  const dryRun = await tools.k8s_apply.execute({ manifest: deploymentManifest, dryRun: 'server' }, exec())
  assert.match(dryRun, /configmap\/demo-config created \(server dry run\)/)
  assert.match(dryRun, /deployment\.apps\/demo-web created \(server dry run\)/)

  const applied = await tools.k8s_apply.execute({ manifest: deploymentManifest }, exec())
  assert.match(applied, /configmap\/demo-config created/)
  assert.match(applied, /deployment\.apps\/demo-web created/)

  const yaml = await tools.k8s_get.execute({ resource: 'configmap', name: 'demo-config', output: 'yaml' }, exec())
  assert.match(yaml, /greeting: hello/)
  const names = await tools.k8s_get.execute({
    resource: 'pods',
    selector: 'app=dsh-k8s-e2e',
    output: 'jsonpath',
    expression: '{.items[*].metadata.name}',
  }, exec())
  assert.match(names, /demo-web-/)
  const all = await tools.k8s_get.execute({
    resource: 'pods',
    selector: 'app=dsh-k8s-e2e',
    allNamespaces: true,
    output: 'json',
  }, exec())
  const parsed = JSON.parse(all)
  assert.ok(parsed.items.some(item => item.metadata.namespace === namespace))
})

test('k8s_patch changes a ConfigMap and reports the result', { skip: !enabled, timeout: 60_000 }, async () => {
  const patched = await tools.k8s_patch.execute({
    resource: 'configmap',
    name: 'demo-config',
    patch: '{"data":{"greeting":"hello-patched","extra":"yes"}}',
  }, exec())
  assert.match(patched, /configmap\/demo-config patched/)
  const value = await tools.k8s_get.execute({
    resource: 'configmap/demo-config',
    output: 'jsonpath',
    expression: '{.data.greeting} {.data.extra}',
  }, exec())
  assert.equal(value.trim(), 'hello-patched yes')
})

test('k8s_wait waits for deployment availability and k8s_describe shows conditions', { skip: !enabled, timeout: 120_000 }, async () => {
  const waited = await tools.k8s_wait.execute({ resource: 'deployment', name: 'demo-web', condition: 'condition=Available', timeoutSeconds: 90 }, exec())
  assert.match(waited, /condition met/)
  const described = await tools.k8s_describe.execute({ resource: 'deployment', name: 'demo-web' }, exec())
  assert.match(described, /Replicas:/)
  assert.match(described, /Available\s+True/)
})

test('k8s_logs and k8s_exec reach the running pod', { skip: !enabled, timeout: 120_000 }, async () => {
  const pod = (await tools.k8s_get.execute({
    resource: 'pods',
    selector: 'app=dsh-k8s-e2e',
    output: 'jsonpath',
    expression: '{.items[0].metadata.name}',
  }, exec())).trim()
  assert.match(pod, /^demo-web-/)
  const logs = await tools.k8s_logs.execute({ resource: pod, container: 'web', tailLines: 20, timestamps: true }, exec())
  assert.match(logs, /dsh-k8s-manager-ready/)
  const execResult = await tools.k8s_exec.execute({
    pod,
    container: 'web',
    command: ['sh', '-c', 'echo exec-ok; test -f /etc/hostname'],
  }, exec())
  assert.match(execResult, /exec-ok/)
  assert.match(execResult, /\[exit code: 0\]/)
})

test('k8s_scale, k8s_rollout restart/status/history work', { skip: !enabled, timeout: 180_000 }, async () => {
  const scaled = await tools.k8s_scale.execute({ resource: 'deployment', name: 'demo-web', replicas: 1 }, exec())
  assert.match(scaled, /deployment\.apps\/demo-web scaled/)
  await tools.k8s_wait.execute({ resource: 'deployment', name: 'demo-web', condition: 'condition=Available', timeoutSeconds: 90 }, exec())
  const replicas = await tools.k8s_get.execute({
    resource: 'deployment', name: 'demo-web', output: 'jsonpath', expression: '{.spec.replicas} {.status.readyReplicas}',
  }, exec())
  assert.equal(replicas.trim(), '1 1')

  const restarted = await tools.k8s_rollout.execute({ action: 'restart', name: 'demo-web' }, exec())
  assert.match(restarted, /deployment\.apps\/demo-web restarted/)
  const status = await tools.k8s_rollout.execute({ action: 'status', name: 'demo-web', timeoutSeconds: 90 }, exec())
  assert.match(status, /successfully rolled out/)
  const history = await tools.k8s_rollout.execute({ action: 'history', name: 'demo-web' }, exec())
  assert.match(history, /REVISION/)
  assert.match(history, /1\s+/)
})

test('k8s_events and k8s_top return data for the test namespace', { skip: !enabled, timeout: 60_000 }, async () => {
  const events = await tools.k8s_events.execute({ namespace }, exec())
  assert.match(events, /demo-web|demo-config/)
  if (process.env.K8S_TEST_METRICS === '1') {
    const top = await tools.k8s_top.execute({ resource: 'nodes' }, exec())
    assert.match(top, /CPU\(cores\)/)
    assert.match(top, /MEMORY\(bytes\)/)
  }
})

test('k8s_delete dry-run previews and real delete removes resources', { skip: !enabled, timeout: 120_000 }, async () => {
  const preview = await tools.k8s_delete.execute({ resource: 'deployment', name: 'demo-web', dryRun: 'client' }, exec())
  assert.match(preview, /dry run/)
  const stillThere = await tools.k8s_get.execute({ resource: 'deployment', name: 'demo-web', output: 'name' }, exec())
  assert.match(stillThere, /demo-web/)

  const deleted = await tools.k8s_delete.execute({ resource: 'deployment', name: 'demo-web', timeoutSeconds: 90 }, exec())
  assert.match(deleted, /deployment\.apps "demo-web" deleted/)
  await assert.rejects(
    tools.k8s_get.execute({ resource: 'deployment', name: 'demo-web', output: 'name' }, exec()),
    error => error instanceof KubeError && /NotFound/.test(error.message),
  )
  const configDeleted = await tools.k8s_delete.execute({ resource: 'configmap', name: 'demo-config', timeoutSeconds: 60 }, exec())
  assert.match(configDeleted, /configmap "demo-config" deleted/)
})

test('read-only and exec-disabled configurations are enforced against a live config', { skip: !enabled, timeout: 60_000 }, async () => {
  const readOnly = Object.fromEntries(createTools({ ...baseSettings, namespace, allowMutations: false, allowExec: true }).map(tool => [tool.name, tool]))
  await assert.rejects(readOnly.k8s_apply.execute({ manifest: deploymentManifest }, exec()), error => error.code === 'READ_ONLY_MODE')
  await assert.rejects(readOnly.k8s_exec.execute({ pod: 'nope', command: ['true'] }, exec()), error => error.code === 'READ_ONLY_MODE')
  const noExec = Object.fromEntries(createTools({ ...baseSettings, namespace, allowExec: false }).map(tool => [tool.name, tool]))
  await assert.rejects(noExec.k8s_exec.execute({ pod: 'nope', command: ['true'] }, exec()), error => error.code === 'EXEC_DISABLED')
})
