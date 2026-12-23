import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { test } from 'node:test'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')

function loadClient(code = source) {
  let definition
  const sandbox = {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    document: { baseURI: 'http://127.0.0.1:7284/' },
    URL,
    AbortController,
    Date,
    Intl,
    console,
  }
  vm.createContext(sandbox)
  vm.runInContext(code, sandbox, { filename: 'client.js' })
  assert.ok(definition, 'client module registers through window.__ModuleLoader__.load')
  return { definition, sandbox }
}

function loadHistoryHelpers() {
  const marker = '    function KubernetesPage({ t, form }) {'
  assert.ok(source.includes(marker), 'KubernetesPage declaration found')
  const instrumented = source.replace(marker,
    '    globalThis.__dshK8sHistoryTestables = { parseKubeconfigHistory, historyFromSnapshot, rememberHistory, serializeHistory, draftForKubeconfig, draftFromValue, pathKey, sameConfigValues, forwardSlashes }\n' + marker)
  const { definition, sandbox } = loadClient(instrumented)
  const fakeReact = {
    createElement: () => null,
    useCallback: fn => fn,
    useEffect: () => {},
    useMemo: fn => fn(),
    useRef: value => ({ current: value }),
    useState: value => [typeof value === 'function' ? value() : value, () => {}],
  }
  definition.factory(name => {
    if (name === 'react') return fakeReact
    throw new Error(`unexpected client require: ${name}`)
  })
  return sandbox.__dshK8sHistoryTestables
}

test('client module loads as a classic script with the package id and classic-script safety', () => {
  assert.doesNotMatch(source, /^\s*(?:import|export)\s/m, 'client.js must stay a classic script')
  assert.doesNotMatch(source, /dangerouslySetInnerHTML|innerHTML|document\.write|<iframe/i)
  const { definition } = loadClient()
  assert.equal(definition.id, 'dsh-k8s-manager')
  assert.equal(typeof definition.factory, 'function')
})

test('client factory registers locales, the sidebar entry and the main page through DSH services', () => {
  const { definition } = loadClient()
  const dictionaries = {}
  const registrations = []
  let requestedNamespace
  const fakeReact = {
    createElement: () => null,
    useCallback: fn => fn,
    useEffect: () => {},
    useMemo: fn => fn(),
    useRef: value => ({ current: value }),
    useState: value => [typeof value === 'function' ? value() : value, () => {}],
  }
  const exports = definition.factory(name => {
    if (name === 'react') return fakeReact
    throw new Error(`unexpected client require: ${name}`)
  })
  assert.deepEqual(Array.from(exports.inject), ['slots', 'locale', 'configForms'])
  const ctx = {
    effect(fn) { return fn() },
    locale: {
      register(namespace, language, dictionary) { dictionaries[language] = dictionary; return () => {} },
      bind() { return (key, params) => { let value = dictionaries.en[key] ?? key; if (params) for (const [k, v] of Object.entries(params)) value = value.replaceAll(`{${k}}`, String(v)); return value } },
    },
    slots: {
      inject(name, callback) { registrations.push({ injected: name, disposal: callback() }); return () => {} },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
    configForms: {
      get(namespace) { requestedNamespace = namespace; return { getSnapshot: () => ({ status: 'unavailable' }), subscribe: () => () => {} } },
    },
    get() { return undefined },
  }
  exports.apply(ctx)
  assert.equal(requestedNamespace, 'dsh-k8s-manager')
  assert.deepEqual(registrations.filter(item => item.options).map(item => [item.options.name, item.options.key ?? item.options.id]), [
    ['main', 'k8s-manager'],
    ['sidebar.panellist', 'k8s-manager'],
  ])
  assert.equal(registrations.find(item => item.options?.name === 'sidebar.panellist').options.label(), 'K8s Manager')
  assert.ok(registrations.some(item => item.injected === 'main'))
})

test('English and Chinese dictionaries have identical keys and cover static t() calls', () => {
  const { definition } = loadClient()
  const dictionaries = {}
  const fakeReact = { createElement: () => null, useCallback: fn => fn, useEffect: () => {}, useMemo: fn => fn(), useRef: v => ({ current: v }), useState: v => [typeof v === 'function' ? v() : v, () => {}] }
  const exports = definition.factory(name => name === 'react' ? fakeReact : null)
  exports.apply({
    effect: fn => fn(),
    locale: {
      register(_ns, lang, dict) { dictionaries[lang] = dict; return () => {} },
      bind() { return key => key },
    },
    slots: { inject() { return () => {} }, register() { return () => {} } },
    configForms: { get: () => ({ getSnapshot: () => ({ status: 'unavailable' }), subscribe: () => () => {} }) },
  })
  const enKeys = Object.keys(dictionaries.en).sort()
  const zhKeys = Object.keys(dictionaries.zh).sort()
  assert.deepEqual(enKeys, zhKeys)
  const used = new Set([...source.matchAll(/\bt\('([^']+)'/g)].map(match => match[1]))
  // These are selected dynamically from state/phase maps in the component.
  for (const key of ['phaseRunning', 'phasePending', 'phaseFailed', 'phaseSucceeded', 'phaseUnknown', 'stateReady', 'stateDegraded', 'stateUnavailable', 'stateScaledDown']) used.add(key)
  const missing = [...used].filter(key => !(key in dictionaries.en) || !(key in dictionaries.zh))
  assert.deepEqual(missing, [])
  for (const key of enKeys) {
    assert.equal(typeof dictionaries.en[key], 'string')
    assert.equal(typeof dictionaries.zh[key], 'string')
    assert.ok(dictionaries.en[key].length > 0 && dictionaries.zh[key].length > 0)
  }
})

test('global display metadata and icon are packaged and well-formed', () => {
  const en = JSON.parse(fs.readFileSync(path.join(root, 'locale/en.json'), 'utf8'))
  const zh = JSON.parse(fs.readFileSync(path.join(root, 'locale/zh.json'), 'utf8'))
  assert.ok(en.meta.title && en.meta.description)
  assert.ok(zh.meta.title && zh.meta.description)
  assert.notEqual(en.meta.title, 'My decoration')
  const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /^<svg[^>]+viewBox="0 0 36 36"/)
  assert.doesNotMatch(icon, /<script|<style|<foreignObject|onload=/i)
  assert.ok(Buffer.byteLength(icon) < 256 * 1024)
})

test('page CSS stays inside the host theme tokens and does not use literal UI colors', () => {
  const cssMatch = source.match(/const css = `([\s\S]*?)`\r?\n/)
  assert.ok(cssMatch, 'CSS block found')
  const css = cssMatch[1]
  const allowedTokens = new Set([
    '--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-alias-bg-overlay',
    '--dsw-alias-border-l1', '--dsw-alias-border-l2', '--dsw-alias-brand-primary',
    '--dsw-alias-label-primary', '--dsw-alias-label-secondary',
    '--dsw-alias-state-error-primary', '--dsw-alias-state-idle-primary',
    '--dsw-alias-state-success-primary', '--dsw-alias-state-warn-primary',
    '--dsh-frame-top-clearance',
  ])
  for (const match of css.matchAll(/--[a-z0-9-]+/g)) assert.ok(allowedTokens.has(match[0]), `unexpected theme token ${match[0]}`)
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  assert.doesNotMatch(css, /@import|url\(/i)
})

test('connection settings are rendered before the status and summary cards', () => {
  const header = source.indexOf("className: 'dsh-k8s-header'")
  const settings = source.indexOf("id: 'dsh-k8s-settings'")
  const status = source.indexOf("className: 'dsh-k8s-card dsh-k8s-status-card'")
  const summary = source.indexOf("className: 'dsh-k8s-summary'")
  assert.ok(header >= 0 && settings > header && status > settings && summary > status)
  assert.ok(source.includes("KUBECTL_DOWNLOAD_URL = 'https://kubernetes.io/docs/tasks/tools/'"))
  assert.match(source, /t\('kubectlDownloadPrefix'\)/)
})

test('kubeconfig and kubectl paths are manually editable with optional host picker shortcuts', () => {
  assert.match(source, /const filePickerAvailable = hostFilePickerAvailable\(\)/)
  assert.match(source, /const pathPickerButton = \(labelKey, onClick\) => filePickerAvailable \? h\('button'/)
  assert.ok(source.includes("id: 'dsh-k8s-kubectl', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text'"))
  assert.ok(source.includes("id: 'dsh-k8s-kubeconfig', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text'"))
  assert.doesNotMatch(source, /id: 'dsh-k8s-kubectl'[^\n]*readOnly: true/)
  assert.doesNotMatch(source, /id: 'dsh-k8s-kubeconfig', className: 'dsh-k8s-select/)
  assert.match(source, /pathPickerButton\('pickKubectlFile', pickKubectlFile\)/)
  assert.match(source, /pathPickerButton\('pickKubeconfigFile', pickKubeconfigFile\)/)
  assert.match(source, /pathPickerNote,/)
  assert.match(source, /className: 'dsh-k8s-kubeconfig-item-main dsh-k8s-kubeconfig-item-pick'/)
  assert.match(source, /onClick: \(\) => loadHistoryEntry\(entry\)/)
  assert.doesNotMatch(source, /labelAction: kubeconfigHistoryAction/)
  assert.match(source, /labelExtra: kubeconfigHistoryAction/)
  assert.match(source, /labelRowClass: 'dsh-k8s-history-anchor'/)
  assert.doesNotMatch(source, /pathPickerButton\('pickKubeconfigFile', pickKubeconfigFile\),\s+kubeconfigHistoryAction,/)
  assert.match(source, /className: 'dsh-k8s-label-btn dsh-k8s-history-trigger'/)
  assert.ok(source.includes('top:calc(100% + 8px);left:0;z-index:42;'))
  assert.doesNotMatch(source, /kubectlClear|kubectl-clear|labelAction:/)
})

test('context errors stay localized instead of exposing the raw Host error text', () => {
  assert.match(source, /const contextError = showContextError && contextListMatchesDraft && contexts && contexts\.ok === false \? t\('contextsError'\) : null/)
  assert.doesNotMatch(source, /contextsErrorDetail/)
})

test('kubeconfig history helpers keep per-path settings, default new paths, and cap the list', () => {
  const helpers = loadHistoryHelpers()
  const {
    parseKubeconfigHistory, historyFromSnapshot, rememberHistory, serializeHistory, draftForKubeconfig,
  } = helpers

  assert.deepEqual(Array.from(parseKubeconfigHistory('not json')), [])
  assert.deepEqual(Array.from(parseKubeconfigHistory('{"kubeconfig":"/a"}')), [])
  const parsed = parseKubeconfigHistory(JSON.stringify([
    { kubeconfig: ' /a ', context: 'ctx-a', kubectlPath: '/bin/kubectl', namespace: 'ns-a', allowMutations: false, allowExec: true, timeoutSeconds: 45, maxOutputBytes: 12345 },
    { kubeconfig: '/a' },
    { kubeconfig: '' },
    null,
  ]))
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].kubeconfig, '/a')
  assert.equal(parsed[0].context, 'ctx-a')
  assert.equal(parsed[0].allowMutations, false)
  assert.equal(parsed[0].allowExec, true)
  assert.equal(parsed[0].timeoutSeconds, 45)
  assert.equal(parsed[0].maxOutputBytes, 12345)
  assert.equal(parsed[0].kubectlPath, undefined, 'kubectlPath is not part of kubeconfig history')

  const snapshot = {
    status: 'ready',
    value: { kubeconfig: '/current', context: '', kubectlPath: '/bin/current-kubectl', namespace: '', allowMutations: true, allowExec: false, timeoutSeconds: 30, maxOutputBytes: 65536 },
  }
  const seeded = historyFromSnapshot(snapshot)
  assert.equal(seeded.length, 1)
  assert.equal(seeded[0].kubeconfig, '/current')
  assert.equal(seeded[0].kubectlPath, undefined)

  const other = {
    kubeconfig: '/other', context: 'other', kubectlPath: '/bin/kubectl', namespace: 'ns-other',
    allowMutations: false, allowExec: false, timeoutSeconds: 60, maxOutputBytes: 8192,
  }
  const withOther = rememberHistory(seeded, other)
  assert.equal(withOther.length, 2)
  assert.equal(withOther[0].kubeconfig, '/other')
  assert.equal(withOther[0].allowMutations, false)
  assert.equal(withOther[0].kubectlPath, undefined)
  const updated = rememberHistory(withOther, { ...other, context: 'other-2' })
  assert.equal(updated.length, 2)
  assert.equal(updated[0].context, 'other-2')

  const roundTrip = parseKubeconfigHistory(serializeHistory(updated))
  assert.deepEqual(roundTrip, updated)
  const fromSnapshotWithHistory = historyFromSnapshot({ status: 'ready', value: { ...snapshot.value, kubeconfig: '/other', kubeconfigHistory: serializeHistory(updated) } })
  assert.equal(fromSnapshotWithHistory.length, 2)
  assert.equal(fromSnapshotWithHistory[0].context, 'other-2')

  const newDraft = draftForKubeconfig('/new')
  assert.equal(newDraft.kubeconfig, '/new')
  assert.equal(newDraft.context, '')
  assert.equal(newDraft.kubectlPath, '')
  assert.equal(newDraft.namespace, '')
  assert.equal(newDraft.allowMutations, true)
  assert.equal(newDraft.allowExec, false)
  assert.equal(newDraft.timeoutSeconds, '30')
  assert.equal(newDraft.maxOutputBytes, '65536')
  assert.equal(draftForKubeconfig('/new', '/bin/kubectl').kubectlPath, '/bin/kubectl')

  let many = []
  for (let index = 0; index < 25; index += 1) many = rememberHistory(many, { ...other, kubeconfig: `/kube/${index}` })
  assert.equal(many.length, 20)
  assert.equal(many[0].kubeconfig, '/kube/24')
  assert.equal(many[19].kubeconfig, '/kube/5')
})

test('path helpers treat Windows slash styles as the same remembered kubeconfig path', () => {
  const { pathKey, sameConfigValues, parseKubeconfigHistory, historyFromSnapshot, rememberHistory, forwardSlashes } = loadHistoryHelpers()
  assert.equal(forwardSlashes('F:\\VMware\\k8s-lab\\kubeconfig'), 'F:/VMware/k8s-lab/kubeconfig')
  assert.equal(forwardSlashes('  C:\\Tools\\kubectl.exe  '), 'C:/Tools/kubectl.exe')
  assert.equal(forwardSlashes('\\\\server\\share\\config'), '//server/share/config')
  assert.equal(forwardSlashes(''), '')
  assert.equal(pathKey('F:\\VMware\\k8s-lab\\kubeconfig'), pathKey('f:/VMware//k8s-lab/kubeconfig'))
  assert.equal(pathKey('\\\\server\\share\\config'), '//server/share/config')
  assert.equal(pathKey('  F:\\kube\\config  '), 'f:/kube/config')
  assert.equal(pathKey('/opt/kube/config'), '/opt/kube/config')
  assert.equal(pathKey('relative\\kube\\config'), pathKey('relative/kube/config'))
  assert.equal(pathKey(''), '')
  assert.equal(pathKey(null), '')

  const entries = parseKubeconfigHistory(JSON.stringify([
    { kubeconfig: 'F:\\VMware\\kubeconfig', context: 'win', timeoutSeconds: 45 },
    { kubeconfig: 'f:/VMware/kubeconfig', context: 'duplicate' },
  ]))
  assert.equal(entries.length, 1)
  assert.equal(entries[0].context, 'win')

  const snap = historyFromSnapshot({
    status: 'ready',
    value: {
      kubeconfig: 'F:/VMware/kubeconfig', context: 'active', timeoutSeconds: 30,
      kubeconfigHistory: JSON.stringify([{ kubeconfig: 'F:\\VMware\\kubeconfig', context: 'old', timeoutSeconds: 45 }]),
    },
  })
  assert.equal(snap.length, 1, 'a slash-style variant of the active path does not create a duplicate history row')
  assert.equal(snap[0].context, 'old')

  const changed = rememberHistory(snap, {
    kubeconfig: 'F:\\VMware\\kubeconfig', context: 'new', kubectlPath: 'C:\\Tools\\kubectl.exe',
    namespace: '', allowMutations: true, allowExec: false, timeoutSeconds: 60, maxOutputBytes: 65536,
  })
  assert.equal(changed.length, 1)
  assert.equal(changed[0].kubeconfig, 'F:/VMware/kubeconfig')
  assert.equal(changed[0].kubectlPath, undefined)
  assert.equal(changed[0].context, 'new')

  assert.equal(sameConfigValues(
    { kubeconfig: '/x', timeoutSeconds: 30, kubeconfigHistory: '[]' },
    { kubeconfig: '/x', timeoutSeconds: 30, kubeconfigHistory: '[{\"kubeconfig\":\"/y\"}]' },
  ), true)
  assert.equal(sameConfigValues({ kubeconfig: '/x', timeoutSeconds: 30 }, { kubeconfig: '/y', timeoutSeconds: 30 }), false)
})
