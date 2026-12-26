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
    '    globalThis.__dshK8sHistoryTestables = { parseKubeconfigHistory, connectionStateFromSnapshot, historyFromSnapshot, rememberHistory, serializeHistory, connectionFromValues, connectionNameKey, connectionBaseName, uniqueConnectionName, draftFromValue, pathKey, sameConfigValues, forwardSlashes, validateDraft }\n' + marker)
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
    ['plugins.detail.actions', 'dsh-k8s-manager-sidebar-visibility'],
    ['sidebar.panellist', 'k8s-manager'],
  ])
  assert.equal(registrations.find(item => item.options?.name === 'sidebar.panellist').options.label(), 'K8s Manager')
  assert.ok(registrations.some(item => item.injected === 'main'))
  assert.ok(registrations.some(item => item.injected === 'plugins.detail.actions'))
})

test('showInSidebar hides and restores the sidebar entry live and the detail action targets only this bundle', () => {
  const { definition } = loadClient()
  const fakeReact = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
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
  let snapshot = { status: 'ready', revision: 1, writable: true, value: { showInSidebar: false } }
  const listeners = new Set()
  const form = {
    getSnapshot: () => snapshot,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
  const setSidebar = value => {
    snapshot = { ...snapshot, revision: snapshot.revision + 1, value: { ...snapshot.value, showInSidebar: value } }
    for (const listener of [...listeners]) listener()
  }
  const active = new Map()
  const injected = []
  const ctx = {
    effect(fn) { return fn() },
    locale: { register() { return () => {} }, bind() { return key => key } },
    slots: {
      inject(name, callback) {
        injected.push(name)
        const disposeRegistered = callback()
        let disposed = false
        return () => { if (disposed) return; disposed = true; if (typeof disposeRegistered === 'function') disposeRegistered() }
      },
      register(options, component) {
        const token = { options, component }
        active.set(options.name, token)
        return () => { if (active.get(options.name) === token) active.delete(options.name) }
      },
    },
    configForms: { get: () => form },
    get() {},
  }
  exports.apply(ctx)

  assert.ok(active.has('main'))
  assert.ok(active.has('plugins.detail.actions'))
  assert.ok(!active.has('sidebar.panellist'), 'an initially hidden sidebar is not registered')
  assert.deepEqual(injected, ['main', 'plugins.detail.actions'])

  const detail = active.get('plugins.detail.actions')
  assert.equal(detail.component({ subject: { kind: 'bundle', pkg: { name: 'other-plugin' } }, t: key => key }), null)
  assert.equal(detail.component({ subject: { kind: 'item', id: 'other' }, t: key => key }), null)
  const ownAction = detail.component({ subject: { kind: 'bundle', pkg: { name: 'dsh-k8s-manager' } }, t: key => key })
  assert.equal(typeof ownAction.type, 'function')
  assert.equal(ownAction.props.form, form)

  setSidebar(true)
  assert.ok(active.has('sidebar.panellist'))
  assert.equal(active.get('sidebar.panellist').options.id, 'k8s-manager')
  assert.equal(active.get('sidebar.panellist').options.label(), 'panel')
  assert.equal(injected.filter(name => name === 'sidebar.panellist').length, 1)

  setSidebar(false)
  assert.ok(!active.has('sidebar.panellist'), 'turning the preference off unregisters the sidebar entry')

  setSidebar(true)
  assert.ok(active.has('sidebar.panellist'), 'turning it back on registers the entry again')
  assert.equal(injected.filter(name => name === 'sidebar.panellist').length, 2)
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
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(manifest.engines.dsh, '>=0.3.0-rc.3')
  const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /^<svg[^>]+viewBox="0 0 36 36"/)
  assert.doesNotMatch(icon, /<script|<style|<foreignObject|onload=/i)
  assert.ok(Buffer.byteLength(icon) < 256 * 1024)
})

test('page CSS stays inside the host theme tokens and does not use literal UI colors', () => {
  const cssMatch = source.match(/const css = `([\s\S]*?)`\r?\n/)
  assert.ok(cssMatch, 'CSS block found')
  const css = cssMatch[1]
  const sidebarCssMatch = source.match(/const sidebarToggleCss = `([\s\S]*?)`\r?\n/)
  assert.ok(sidebarCssMatch, 'sidebar toggle CSS block found')
  const allowedTokens = new Set([
    '--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-alias-bg-overlay',
    '--dsw-alias-border-l1', '--dsw-alias-border-l2', '--dsw-alias-brand-primary',
    '--dsw-alias-label-primary', '--dsw-alias-label-secondary', '--dsw-alias-label-primary-foreground',
    '--dsw-alias-state-error-primary', '--dsw-alias-state-idle-primary',
    '--dsw-alias-state-success-primary', '--dsw-alias-state-warn-primary',
    '--dsh-frame-top-clearance',
  ])
  for (const block of [css, sidebarCssMatch[1]]) {
    for (const match of block.matchAll(/--[a-z0-9-]+/g)) assert.ok(allowedTokens.has(match[0]), `unexpected theme token ${match[0]}`)
    assert.doesNotMatch(block, /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
    assert.doesNotMatch(block, /@import|url\(/i)
  }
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

test('connection settings use header actions, read-only current info, and named connection modals', () => {
  assert.match(source, /const filePickerAvailable = hostFilePickerAvailable\(\)/)
  assert.match(source, /const pathPickerButton = \(labelKey, onClick\) => filePickerAvailable \? h\('button'/)
  assert.ok(source.includes("id: 'dsh-k8s-kubectl', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text'"))
  assert.ok(source.includes("id: 'dsh-k8s-kubeconfig', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text'"))
  assert.ok(source.includes("id: 'dsh-k8s-connection-name', className: 'dsh-k8s-input', type: 'text'"))
  assert.doesNotMatch(source, /id: 'dsh-k8s-kubectl'[^\n]*readOnly: true/)
  assert.doesNotMatch(source, /id: 'dsh-k8s-kubeconfig', className: 'dsh-k8s-select/)
  assert.match(source, /pathPickerButton\('pickKubectlFile', pickKubectlFile\)/)
  assert.match(source, /pathPickerButton\('pickKubeconfigFile', pickKubeconfigFile\)/)
  assert.match(source, /pathPickerNote,/)
  assert.match(source, /className: 'dsh-k8s-kubeconfig-item-main dsh-k8s-kubeconfig-item-pick'/)
  assert.match(source, /onClick: \(\) => \{ void onLoadHistoryEntry\(entry\) \}/)
  assert.match(source, /className: 'dsh-k8s-label-btn dsh-k8s-history-trigger'/)
  assert.match(source, /className: 'dsh-k8s-label-btn dsh-k8s-add-connection'/)
  assert.match(source, /h\('h2', \{ className: 'dsh-k8s-section-title' \}, t\('connectionSettings'\)\),[\s\S]{0,260}kubeconfigHistoryAction,\s+addConnectionButton\)/)
  assert.match(source, /className: 'dsh-k8s-settings-head dsh-k8s-history-anchor'/)
  assert.match(source, /className: 'dsh-k8s-current-card'/)
  assert.match(source, /className: 'dsh-k8s-modal dsh-k8s-editor-modal'/)
  assert.ok(source.includes("historyPopoverHint: '点击载入该配置'"))
  assert.match(source, /dsh-k8s-kubeconfig-item-title-row/)
  assert.match(source, /dsh-k8s-kubeconfig-edit/)
  assert.match(source, /onClick: \(\) => openEditConnection\(entry\)/)
  assert.match(source, /onClick: \(\) => setPendingDeleteName\(entry.connectionName\)/)
  assert.ok(source.includes('top:calc(100% + 8px);left:0;z-index:42;'))
  assert.doesNotMatch(source, /kubectlClear|kubectl-clear|labelAction:/)
  assert.doesNotMatch(source, /historyLoadLabel', \{ path:/)
  assert.doesNotMatch(source, /historyDeleteLabel', \{ path:/)
  assert.doesNotMatch(source, /dsh-k8s-kubeconfig-item-path/)
})

test('connection editor uses Test & save, a three-second saved state, and the connection name in the status row', () => {
  assert.match(source, /const SAVED_CLOSE_DELAY_MS = 3000/)
  assert.match(source, /saveAndTest: 'Test & save'/)
  assert.match(source, /saveAndTest: '测试并保存'/)
  assert.match(source, /savedClosing: 'Saved\. Closing in 3 seconds…'/)
  assert.match(source, /savedClosing: '已保存，3 秒后关闭窗口…'/)
  assert.match(source, /setSaveMessage\(\{ tone: 'success', text: t\('savedClosing'\) \}\)/)
  assert.match(source, /await new Promise\(resolve => setTimeout\(resolve, SAVED_CLOSE_DELAY_MS\)\)/)
  assert.match(source, /const remainingCloseDelay = SAVED_CLOSE_DELAY_MS - \(Date\.now\(\) - savedAt\)/)
  assert.match(source, /saving \? \(saveClosing \? t\('saved'\) : t\('testingConnection'\)\) : dirty \? t\('saveAndTest'\) : t\('testConnection'\)/)
  assert.match(source, /dirty && !saving \? h\('span'/)
  assert.ok(!source.includes('connectionSaved'), 'the saved-and-loaded banner was removed')
  assert.ok(!source.includes('connectionLoaded'), 'loaded-connection banners are not shown for new connections or history loads')
  assert.ok(!source.includes('connectionUpdated'), 'editing a saved connection leaves no settings notice either')
  assert.doesNotMatch(source, /\.dsh-k8s-add-connection/, 'New connection shares the neutral History button style')
  assert.match(source, /h\('div', \{ className: 'dsh-k8s-status-label' \},\s+currentConnectionName\s+\? h\('span', \{ className: 'dsh-k8s-status-title' \}, currentConnectionName\) : null,\s+h\('span', \{ className: 'dsh-k8s-pill'/)
  assert.match(source, /\.dsh-k8s-status-title::before\{content:'';display:inline-block;width:3px;height:14px;margin-right:8px;border-radius:999px;background:var\(--dsw-alias-brand-primary\);vertical-align:-2px\}/)
  assert.doesNotMatch(source, /dsh-k8s-status-card\[data-tone='success'\]/)
  assert.match(source, /\.dsh-k8s-status-card\[data-tone='error'\]\{border-left:3px solid var\(--dsw-alias-state-error-primary\)\}/)
  assert.match(source, /\.dsh-k8s-status-card\[data-tone='warn'\]\{border-left:3px solid var\(--dsw-alias-state-warn-primary\)\}/)
  assert.doesNotMatch(source, /className: 'dsh-k8s-status-title dsh-k8s-mono'/)
})

test('context errors stay localized instead of exposing the raw Host error text', () => {
  assert.match(source, /const contextError = showContextError && contextListMatchesDraft && contexts && contexts\.ok === false \? t\('contextsError'\) : null/)
  assert.doesNotMatch(source, /contextsErrorDetail/)
})

test('connection helpers keep per-connection settings, names, and legacy migration', () => {
  const helpers = loadHistoryHelpers()
  const {
    parseKubeconfigHistory, connectionStateFromSnapshot, rememberHistory, serializeHistory, connectionNameKey,
  } = helpers

  assert.deepEqual(Array.from(parseKubeconfigHistory('not json')), [])
  assert.deepEqual(Array.from(parseKubeconfigHistory('{"kubeconfig":"/a"}')), [])
  const parsed = parseKubeconfigHistory(JSON.stringify([
    { connectionName: ' Prod ', kubeconfig: ' /a ', context: 'ctx-a', kubectlPath: '/bin/kubectl', namespace: 'ns-a', allowMutations: false, allowExec: true, timeoutSeconds: 45, maxOutputBytes: 12345 },
    { connectionName: 'Staging', kubeconfig: '/a', context: 'ctx-b', kubectlPath: '/bin/kubectl-2' },
    { connectionName: '', kubeconfig: '/legacy', context: 'ctx-l' },
    { kubeconfig: ' ' },
    null,
  ]), '/fallback/kubectl')
  assert.equal(parsed.length, 3, 'same kubeconfig paths are allowed for distinct named connections')
  assert.equal(parsed[0].connectionName, 'Prod')
  assert.equal(parsed[0].kubeconfig, '/a')
  assert.equal(parsed[0].context, 'ctx-a')
  assert.equal(parsed[0].allowMutations, false)
  assert.equal(parsed[0].allowExec, true)
  assert.equal(parsed[0].timeoutSeconds, 45)
  assert.equal(parsed[0].maxOutputBytes, 12345)
  assert.equal(parsed[0].kubectlPath, '/bin/kubectl')
  assert.equal(parsed[1].connectionName, 'Staging')
  assert.equal(parsed[1].kubectlPath, '/bin/kubectl-2')
  assert.equal(parsed[2].kubectlPath, '/fallback/kubectl', 'legacy entries without kubectl inherit the active executable')
  const explicitEmpty = parseKubeconfigHistory(JSON.stringify([{ connectionName: 'Blank', kubeconfig: '/x', kubectlPath: '' }]), '/fallback/kubectl')
  assert.equal(explicitEmpty[0].kubectlPath, '', 'an explicit empty kubectl path is not overwritten by the fallback')

  const legacy = connectionStateFromSnapshot({
    status: 'ready',
    value: {
      kubeconfig: '/home/demo/.kube/config', context: 'active', kubectlPath: '/usr/bin/kubectl', namespace: 'active-ns',
      allowMutations: true, allowExec: false, timeoutSeconds: 30, maxOutputBytes: 65536,
      kubeconfigHistory: JSON.stringify([
        { kubeconfig: '/home/demo/.kube/config', context: 'old', namespace: 'old-ns' },
        { kubeconfig: '/home/demo/.kube/other', context: 'other' },
        { kubeconfig: '/home/demo/.kube/other', context: 'other-2' },
      ]),
    },
  })
  assert.equal(legacy.currentName, 'config', 'legacy active connection gets a deterministic basename')
  assert.equal(legacy.current.context, 'active', 'the active top-level config wins over an old snapshot of the same path')
  assert.equal(legacy.current.kubectlPath, '/usr/bin/kubectl')
  assert.deepEqual(Array.from(legacy.connections.map(entry => entry.connectionName)), ['config', 'other', 'other (2)'])
  assert.ok(legacy.connections.every(entry => entry.kubectlPath === '/usr/bin/kubectl'))

  const named = connectionStateFromSnapshot({
    status: 'ready',
    value: {
      connectionName: 'Prod', kubeconfig: '/a', context: 'prod', kubectlPath: '/bin/ka', namespace: 'prod-ns',
      allowMutations: true, allowExec: false, timeoutSeconds: 30, maxOutputBytes: 65536,
      kubeconfigHistory: JSON.stringify([
        { connectionName: 'Prod', kubeconfig: '/a', context: 'prod', kubectlPath: '/bin/ka', namespace: 'prod-ns' },
        { connectionName: 'Staging', kubeconfig: '/a', context: 'staging', kubectlPath: '/bin/kb', namespace: 'staging-ns' },
      ]),
    },
  })
  assert.equal(named.currentName, 'Prod', 'named connections are matched by name even when kubeconfig paths match')
  assert.equal(named.connections.length, 2)
  assert.equal(named.connections.find(entry => entry.connectionName === 'Staging').kubectlPath, '/bin/kb', 'each named connection keeps its own kubectl executable')

  const duplicates = connectionStateFromSnapshot({
    status: 'ready',
    value: {
      connectionName: 'Same', kubeconfig: '/one', kubectlPath: '/bin/k', kubeconfigHistory: JSON.stringify([
        { connectionName: 'Same', kubeconfig: '/two', kubectlPath: '/bin/k2' },
        { connectionName: 'same', kubeconfig: '/three', kubectlPath: '/bin/k3' },
      ]),
    },
  })
  assert.equal(duplicates.currentName, 'Same')
  assert.deepEqual(Array.from(duplicates.connections.map(entry => entry.connectionName)), ['Same', 'same (2)'])

  const added = rememberHistory(named.connections, {
    connectionName: 'Dev', kubeconfig: '/dev', context: 'dev', kubectlPath: '/bin/dev', namespace: '',
    allowMutations: false, allowExec: false, timeoutSeconds: 45, maxOutputBytes: 8192,
  })
  assert.equal(added.length, 3)
  assert.equal(added[0].connectionName, 'Dev')
  assert.equal(added[0].kubectlPath, '/bin/dev')
  assert.equal(added[0].allowMutations, false)

  const renamed = rememberHistory(added, { ...added.find(entry => entry.connectionName === 'Staging'), connectionName: 'QA', context: 'qa' }, 'Staging')
  assert.equal(renamed.length, 3)
  assert.equal(renamed[0].connectionName, 'QA')
  assert.ok(!renamed.some(entry => entry.connectionName === 'Staging'))
  const roundTrip = parseKubeconfigHistory(serializeHistory(renamed))
  assert.deepEqual(Array.from(roundTrip.map(entry => entry.connectionName)), ['QA', 'Dev', 'Prod'])
  assert.deepEqual(Array.from(roundTrip.map(entry => entry.kubectlPath)), ['/bin/kb', '/bin/dev', '/bin/ka'])

  let many = []
  for (let index = 0; index < 25; index += 1) {
    many = rememberHistory(many, {
      connectionName: `C${index}`, kubeconfig: `/kube/${index}`, context: '', kubectlPath: '/bin/kubectl', namespace: '',
      allowMutations: true, allowExec: false, timeoutSeconds: 30, maxOutputBytes: 65536,
    })
  }
  assert.equal(many.length, 20)
  assert.equal(many[0].connectionName, 'C24')
  assert.equal(many[19].connectionName, 'C5')
  assert.equal(connectionNameKey('  Prod '), connectionNameKey('prod'))
})

test('connection validation requires a unique non-empty name before testing', () => {
  const { validateDraft, draftFromValue } = loadHistoryHelpers()
  const t = key => key
  const base = { ...draftFromValue(undefined), connectionName: 'Prod', kubeconfig: '/kube/config', kubectlPath: '/bin/kubectl' }
  assert.equal(validateDraft({ ...base, connectionName: '  ' }, t).error, 'validationConnectionNameRequired')
  assert.equal(validateDraft({ ...base, connectionName: ' prod ' }, t, { otherNames: ['Prod'] }).error, 'validationConnectionNameDuplicate')
  assert.equal(validateDraft(base, t, { otherNames: ['prod'] }).error, 'validationConnectionNameDuplicate')
  assert.equal(validateDraft({ ...base, connectionName: 'x'.repeat(65) }, t).error, 'validationConnectionNameInvalid')
  const ok = validateDraft({ ...base, connectionName: '  Prod  ' }, t, { otherNames: ['Staging'] })
  assert.equal(ok.error, undefined)
  assert.equal(ok.values.connectionName, 'Prod')
  assert.equal(ok.values.kubeconfig, '/kube/config')
  assert.equal(ok.values.kubectlPath, '/bin/kubectl')
})

test('path helpers normalize Windows slash styles while named connections stay distinct', () => {
  const { pathKey, sameConfigValues, parseKubeconfigHistory, connectionStateFromSnapshot, forwardSlashes } = loadHistoryHelpers()
  assert.equal(forwardSlashes('D:\\fixtures\\kubeconfig'), 'D:/fixtures/kubeconfig')
  assert.equal(forwardSlashes('  D:\\fixtures\\kubectl.exe  '), 'D:/fixtures/kubectl.exe')
  assert.equal(forwardSlashes('\\\\server\\share\\config'), '//server/share/config')
  assert.equal(forwardSlashes(''), '')
  assert.equal(pathKey('D:\\fixtures\\kubeconfig'), pathKey('d:/fixtures//kubeconfig'))
  assert.equal(pathKey('\\\\server\\share\\config'), '//server/share/config')
  assert.equal(pathKey('  D:\\kube\\config  '), 'd:/kube/config')
  assert.equal(pathKey('/opt/kube/config'), '/opt/kube/config')
  assert.equal(pathKey('relative\\kube\\config'), pathKey('relative/kube/config'))
  assert.equal(pathKey(''), '')
  assert.equal(pathKey(null), '')

  const entries = parseKubeconfigHistory(JSON.stringify([
    { connectionName: 'Win', kubeconfig: 'D:\\fixtures\\kubeconfig', context: 'win', kubectlPath: 'D:\\fixtures\\kubectl.exe', timeoutSeconds: 45 },
    { connectionName: 'SamePath', kubeconfig: 'd:/fixtures/kubeconfig', context: 'same-path' },
  ]), 'D:/fixtures/fallback-kubectl.exe')
  assert.equal(entries.length, 2)
  assert.equal(entries[0].kubeconfig, 'D:/fixtures/kubeconfig')
  assert.equal(entries[0].kubectlPath, 'D:/fixtures/kubectl.exe')
  assert.equal(entries[1].connectionName, 'SamePath')
  assert.equal(entries[1].kubectlPath, 'D:/fixtures/fallback-kubectl.exe')

  const state = connectionStateFromSnapshot({
    status: 'ready',
    value: {
      connectionName: 'Win', kubeconfig: 'D:\\fixtures\\kubeconfig', context: 'active', kubectlPath: 'D:\\fixtures\\kubectl.exe',
      timeoutSeconds: 30, maxOutputBytes: 65536,
      kubeconfigHistory: JSON.stringify(entries),
    },
  })
  assert.equal(state.currentName, 'Win')
  assert.equal(state.connections.length, 2)
  assert.equal(state.current.context, 'active')
  assert.equal(state.current.kubeconfig, 'D:/fixtures/kubeconfig')

  assert.equal(sameConfigValues(
    { kubeconfig: '/x', timeoutSeconds: 30, kubeconfigHistory: '[]' },
    { kubeconfig: '/x', timeoutSeconds: 30, kubeconfigHistory: '[{\"kubeconfig\":\"/y\"}]' },
  ), true)
  assert.equal(sameConfigValues({ kubeconfig: '/x', timeoutSeconds: 30 }, { kubeconfig: '/y', timeoutSeconds: 30 }), false)
  assert.equal(sameConfigValues({ connectionName: 'A', kubeconfig: '/x', timeoutSeconds: 30 }, { connectionName: 'B', kubeconfig: '/x', timeoutSeconds: 30 }), false)
  assert.equal(sameConfigValues({ connectionName: 'A', kubeconfig: '/x', timeoutSeconds: 30 }, { connectionName: 'A', kubeconfig: '/x', timeoutSeconds: 30 }), true)
})
