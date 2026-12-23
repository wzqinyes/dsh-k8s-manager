/**
 * Release preflight: checks the manifest, runtime imports, metadata and the
 * exact npm tarball contents. Run with `npm run check:package`.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const readJson = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'))
const manifest = readJson('package.json')

assert.equal(manifest.name, 'dsh-k8s-manager')
assert.equal(manifest.type, 'module')
assert.equal(manifest.private, undefined)
assert.equal(manifest.license, 'MIT')
assert.ok(manifest.engines?.dsh, 'engines.dsh is declared')
assert.equal(manifest.dsh?.bundle?.patch, './cordis.patch.yml')
assert.equal(manifest.dsh?.client?.platform, 'web')
assert.ok(manifest.exports?.['.'] && manifest.exports?.['./client'] && manifest.exports?.['./icon'])
assert.ok(fs.existsSync(path.join(root, 'LICENSE')), 'LICENSE exists')
assert.ok(fs.existsSync(path.join(root, 'README.md')), 'README exists')
assert.ok(fs.existsSync(path.join(root, 'cordis.patch.yml')), 'bundle patch exists')
for (const locale of ['en', 'zh']) {
  const meta = readJson(`locale/${locale}.json`).meta
  assert.ok(meta?.title && meta?.description, `${locale} meta exists`)
}

// No author-machine paths, internal addresses, or test credentials can reach a published bundle.
const forbidden = [
  /\b[A-Za-z]:[\\/]/,
  /\b192\.168\.\d{1,3}\.\d{1,3}\b/,
  /\b172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b/,
  /\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/,
]
const textExtensions = new Set(['.js', '.mjs', '.json', '.md', '.yml', '.yaml', '.svg', '.txt'])
const skippedDirectories = new Set(['node_modules', '.git', 'tests', 'scripts', '.smoke.mjs'])
const textFiles = []
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (skippedDirectories.has(entry.name) || entry.name.startsWith('.smoke') || entry.name.endsWith('.tgz')) continue
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (textExtensions.has(path.extname(entry.name).toLowerCase())) textFiles.push(full)
  }
}
walk(root)
for (const file of textFiles) {
  const text = fs.readFileSync(file, 'utf8')
  for (const pattern of forbidden) {
    assert.doesNotMatch(text, pattern, `${path.relative(root, file)} contains local environment text matching ${pattern}`)
  }
}

// The runtime import set is small and resolvable without a build step.
for (const file of textFiles.filter(file => file.endsWith('.js') && !file.includes(`${path.sep}scripts${path.sep}`))) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' })
}

// Inspect the actual tarball npm would publish (not just the source tree).
const packed = JSON.parse(execFileSync('npm', ['pack', '--ignore-scripts', '--dry-run', '--json'], {
  cwd: root, encoding: 'utf8', shell: process.platform === 'win32',
}))
const entry = Array.isArray(packed) ? packed[0] : Object.values(packed)[0]
const shipped = new Set(entry.files.map(file => file.path.replaceAll('\\', '/')))
for (const required of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json', 'README.md', 'README.zh.md', 'CHANGELOG.md', 'LICENSE', 'SECURITY.md']) {
  assert.ok(shipped.has(required), `tarball must contain ${required}`)
}
for (const forbiddenFile of ['tests/unit.test.mjs', 'tests/integration.test.mjs', '.smoke.mjs', 'package-lock.json', 'node_modules']) {
  assert.ok(!shipped.has(forbiddenFile) && ![...shipped].some(name => name.startsWith(`${forbiddenFile}/`)), `tarball must not contain ${forbiddenFile}`)
}
console.log(`package preflight OK — ${shipped.size} files, ${entry.size ?? '?'} bytes packed`)
console.log([...shipped].sort().join('\n'))
