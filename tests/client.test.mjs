import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { test } from 'node:test'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')

function loadClient() {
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
  vm.runInContext(source, sandbox, { filename: 'client.js' })
  assert.ok(definition, 'client module registers through window.__ModuleLoader__.load')
  return { definition, sandbox }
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
  assert.equal(registrations.find(item => item.options?.name === 'sidebar.panellist').options.label(), 'Kubernetes')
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
