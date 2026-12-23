# Publishing and plugin-market checklist

This document is for the maintainer. It records everything that can be prepared in the repository and the steps that require the maintainer's npm/GitHub credentials.

## 1. Before the first release

- Confirm the package name. `dsh-k8s-manager` was unclaimed on the public npm registry when this release was prepared. An existing GitHub-only community plugin also uses `dsh-k8s-manager` in its manifest name (without an npm mapping); check the current catalog and decide whether to keep the unscoped name or switch to an owned scope (for example `@your-scope/dsh-k8s-manager`). If you rename, update `package.json`, `client.js` module id, `cordis.patch.yml`, `tests/client.test.mjs`, and the registry PR in one commit.
- Create the public GitHub repository for the package. Keep the runtime tree exactly as checked in here.
- Add real repository metadata to `package.json` (required for the market's automatic npm mapping):

```json
{
  "repository": {
    "type": "git",
    "url": "git+https://github.com/wzqinyes/dsh-k8s-manager.git"
  },
  "homepage": "https://github.com/wzqinyes/dsh-k8s-manager#readme",
  "bugs": { "url": "https://github.com/wzqinyes/dsh-k8s-manager/issues" },
  "author": "wzqinyes",
  "private": false
}
```

The repository URL must match the registry entry's `url`, otherwise the catalog does not link the npm package.

- Add the `dsh-plugin` topic on GitHub. The catalog requires a repository at least one day old before review.
- Keep `LICENSE`, `README.md`, `README.zh.md`, `locale/en.json`, `locale/zh.json`, `icon.svg`, and `assets/icon-180.png` in the repo. The raster `assets/icon-180.png` is for the market card; `icon.svg` is the DSH package icon.
- Do not add machine-local paths, personal kubeconfigs, cluster addresses, or tokens. The preflight scans for known local patterns, but review the diff yourself.

## 2. Verify before publishing

```sh
npm install --ignore-scripts
npm test
npm run check:package
```

Optionally run the live integration suite against a disposable test cluster:

```sh
K8S_TEST_KUBECONFIG=/path/to/kubeconfig \
K8S_TEST_KUBECTL=/path/to/kubectl.exe \
K8S_TEST_IMAGE=busybox:1.36 \
npm run test:integration
```

Check the actual tarball:

```sh
npm pack --dry-run
```

Expected runtime files: `index.js`, `client.js`, `src/*.js`, `cordis.patch.yml`, `locale/en.json`, `locale/zh.json`, `icon.svg`, `assets/icon-180.png`, `docs/PUBLISHING.md`, `docs/market-entry.yml`, `README.md`, `README.zh.md`, `CHANGELOG.md`, `SECURITY.md`, `LICENSE`. Tests, scripts, lockfiles, and `node_modules` must not be in the tarball. `npm run check:package` prints and verifies the actual list. Do not commit generated `.tgz` files; build them immediately before a release or local test.

## 3. Publish to npm

These commands need the maintainer's npm login and OTP/automation token. No publishing was performed while preparing this release.

```sh
npm whoami
npm publish --access public
npm view dsh-k8s-manager version dist.tarball repository.url --json
```

Then install the **pinned** published version into a clean DSH profile and verify it starts without a link:

```sh
dsh plugin --profile <clean-test-profile> add dsh-k8s-manager@0.2.1
```

Confirm in that clean profile:

- **Plugins** lists the bundle with the localized title/description and icon.
- The **K8s Manager** sidebar entry opens the page.
- Expanding **Connection settings**, entering or choosing a kubeconfig file and a kubectl executable, and pressing **Save & test** updates the overview without a restart. The context dropdown is populated and the default namespace/all-namespaces filter follows the configured default namespace.
- Without the Desktop host-path bridge (plain browser / Linux Web), both path fields are editable text inputs, the `Choose file…` buttons are hidden, and the manual-entry note is shown. An invalid host path blocks saving with the localized context-list reminder; clicking a **History** row loads its saved settings.
- Collapsing/expanding connection settings, connection details, and the Nodes/Deployments/Pods sections works; the Namespace filters on Deployments and Pods stay in sync.
- **History** shows remembered kubeconfigs and row-level `×` deletion; **Reset** restores all defaults including clearing kubectl.
- `k8s_status`, `k8s_get`, `k8s_apply`, `k8s_logs`, `k8s_delete` (on a disposable resource), and `k8s_exec` (after enabling) work from chat.
- With **Allow cluster changes** off, a write fails with read-only guidance.
- After turning **Allow k8s_exec** off (the default), `k8s_exec` is refused.

## 4. Submit to the community catalog

The in-app market (`dshmarket`) reads the curated [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) registry. It is a **pull request** submission; an issue is not accepted. The repository's own README is not the catalog.

1. Fork `awesome-dsh-plugin/awesome-dsh-plugin`.
2. Add **one new file only**: `data/plugins/wzqinyes__dsh-k8s-manager.yml`, following [the contributing guide](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md). Do not edit generated READMEs or unrelated entries. A PR can add at most three entries.
3. Copy [`market-entry.yml`](market-entry.yml), update the description only if the final facts change, and omit `npm` fields (the catalog derives them). If the plugin is renamed/scoped, use the final GitHub repo name and package.
4. Open the PR using the repository's PR template. Typical title: `Add wzqinyes/dsh-k8s-manager`.

Template:

```yaml
url: https://github.com/wzqinyes/dsh-k8s-manager
name: wzqinyes/dsh-k8s-manager
category: tools
icon: https://raw.githubusercontent.com/wzqinyes/dsh-k8s-manager/main/assets/icon-180.png
description:
  en: 'Kubeconfig-based Kubernetes operations for DeepSeek Harness: 14 kubectl-backed agent tools and a sidebar page for cluster overview, logs, connection settings, and safety limits.'
  zh: '基于 kubeconfig 的 DeepSeek Harness Kubernetes 运维插件：14 个 kubectl 智能体工具，以及用于集群概览、日志、连接设置和安全开关的侧栏页面。'
```

In the PR body include:

- the exact verification host (for example “DSH 0.3.0-rc.3, Web/Desktop”);
- evidence of a clean-profile install and real cluster calls;
- confirmation that `dsh.bundle` is declared, the `dsh-plugin` topic is set, the repo is not brand new, and one YAML file is the only change;
- any known limitations from the README (kubectl prerequisite, snapshot logs, no inline kubeconfig).

The catalog and market pick up merged entries automatically (usually within a day). Listing is not a security review; continue to monitor issues and update the package through npm.

## 5. Market assets

- Package icon (DSH): `icon.svg`.
- Market card icon (registry): `https://raw.githubusercontent.com/wzqinyes/dsh-k8s-manager/main/assets/icon-180.png`.
- Screenshots: optional. If real captures are added later, put sanitized PNG/WebP files under `docs/screenshots/` and add `screenshots.json` at the repo root (1–8 relative paths or GitHub HTTPS URLs). Do not use screenshots containing local kubeconfig paths, private addresses, tokens, or Secret data. No screenshots are shipped in 0.2.1.
- Do not add a `tarball:` entry when the npm mapping is available; npm is preferred. A `tarball:` fallback must be on this repository's own GitHub Release.

## 6. After publishing

- Verify `npm view ...` returns the intended version and repository.
- Confirm the catalog links the npm package to the correct GitHub URL.
- Install pinned in a clean profile, exercise a read-only call, an apply, and one delete on a disposable namespace.
- Tag the release in Git (`v0.2.1`) and add release notes from `CHANGELOG.md`.
- Keep `CHANGELOG.md` current and bump the version intentionally.
