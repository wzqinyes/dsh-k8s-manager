# Changelog

## 0.3.1 — 2026-12-26

- **Richer plugin descriptions** — `locale/en.json`, `locale/zh.json`, `package.json`, `README.md`, `README.zh.md`, and the plugin-market description now explain in more detail what the plugin does: the 14 kubectl-backed tools and their read/write scope, the K8s Manager page, named connections, safety gates, prerequisites, and how to use the sidebar switch.
- **Show in sidebar switch** — a labeled switch at the top right of the K8s Manager page (and on the plugin's detail page in **Plugins → Installed**) hides or restores the sidebar entry. It is persisted as the volatile `showInSidebar` config preference (default `true`). Turning it off hides only the sidebar entry — the plugin and its tools stay enabled — and it can be turned back on from the plugin detail page if the sidebar entry is hidden.
- **Wider DSH compatibility** — `engines.dsh` changed from `^0.3.0-rc.3` to `>=0.3.0-rc.3`, so DSH versions beyond the 0.3 line are accepted while retaining DSH 0.3.0-rc.3 support.
- Updated docs, tests, and the marketplace entry for 0.3.1.

## 0.3.0 — 2026-12-24

### Named connections and a dedicated connection editor

- **Connection settings is now a read-only summary of the current connection** — connection name, kubeconfig path, per-connection kubectl executable, context (or the kubeconfig's effective context), default namespace, safety switches, timeout, and output limit. The inline settings form was removed from this section.
- **History and New connection moved into the Connection settings heading**, immediately after the title and help icon. **New connection** opens a modal containing the complete set of connection fields.
- **Every connection is complete and named.** `connectionName` was added to the profile config and to every saved entry; the name is the first field in the dialog, required, trimmed, at most 64 characters, and unique within the profile (case-insensitive). Kubeconfig, context, kubectl executable, default namespace, safety switches, timeout, and output limit all travel with their connection. Different connections can point at the same kubeconfig path or use different kubectl executables.
- **Auto-save after a successful test** — **Test connection** / **Test & save** still runs the context-list probe first. A failed test keeps the dialog open and saves nothing; success saves automatically, shows a **Saved** state for 3 seconds, then closes the dialog and refreshes the page. A new connection becomes the current connection; editing the current connection applies the changes immediately, while editing a non-current connection updates only that saved entry. **Reset** restores the dialog's starting values (defaults for new, saved values for edit); **Cancel** discards the draft. Duplicate/blank names show localized validation errors.
- **Smaller follow-up tweaks** — the saved-and-loaded, loaded, and updated notice lines were removed from Connection settings (the dialog's 3-second saved state is the only save confirmation); **New connection** now uses the same neutral compact label-button style as **History**; and the status row now leads with the current connection name and the same accent bar as Connection settings, followed by the **Connected** pill and **Refresh**. The status card has no colored left edge while connected; only abnormal states add the accent.
- **History rows show connection names** instead of kubeconfig paths, with the **Current** marker immediately after the current connection's name. The list hint is now **“点击载入该配置”** (`Click to load this connection.`). Each row has a pencil edit button before the `×` delete button, and the delete confirmation shows the connection name. Clicking a row loads its full configuration as current; clicking the pencil opens the pre-filled **Edit connection** dialog.
- **Deletion stays connection-scoped** — deleting a non-current connection leaves the current one untouched; deleting the current connection clears the current connection fields/top-level settings to defaults and keeps the other saved connections. Only saved settings are removed; kubeconfig files on disk are untouched.
- **Legacy profiles migrate on read** — history entries without a name get a unique name from the kubeconfig basename; entries without `kubectlPath` inherit the current top-level kubectl; the active top-level config is matched by `connectionName` (or kubeconfig path for legacy rows) and is shown as current. History now stores complete named connections (including kubectl), up to 20, most recently saved first.
- Updated **README.md**, **README.zh.md**, **docs/PUBLISHING.md**, and the English/Chinese dictionaries; expanded client/unit tests for naming, migration, per-connection kubectl, validation, and the new UI structure.

## 0.2.1 — 2026-12-24

- Replaced author-machine path examples and internal-address markers in tests and the package preflight with generic placeholders and generic private-path/address checks.
- Removed the **Clear** button next to the kubectl executable label; the path field can be edited directly (and **Reset** still clears every option).
- Moved the **History** button next to the Kubeconfig label (immediately after the required marker and help icon) instead of right-aligned at the end of the label row; it keeps the compact label-button style. The history popover now anchors to the Kubeconfig label row and opens below it, left-aligned, so it no longer extends past the left edge of the page.
- **Manual path entry for Linux / Web / remote hosts.** The Kubeconfig path and kubectl executable fields are now editable text inputs everywhere. `Choose file…` buttons remain as optional shortcuts only when DSH Desktop exposes its host path bridge; without the bridge the buttons are hidden and a subtle inline note explains that paths must be typed on the DSH host.
- Kubeconfig history rows are now selectable to load that path's saved settings; the kubeconfig `<select>` dropdown was removed. History rows keep their current marker and `×` delete action and add a footer hint on how to load them.
- Typing a kubeconfig path does not auto-refresh contexts; selecting a file or a History entry still does. After typing, use the refresh icon or **Save & test**; the help copy explains both paths.
- Save preflight still blocks persistence when the context list cannot be read and keeps the existing localized context error; the Host's raw English error is not spliced into the Chinese UI. Placeholder, help, validation, and Host error copy now say "enter or choose"; English and Chinese are synchronized.
- README.md, README.zh.md, and docs/PUBLISHING.md updated for the manual-entry fallback.

### Verification

- 24/24 unit + client-module tests pass; package preflight passes.
- 10/10 live-cluster integration tests pass.
- GitHub Actions CI passes on Ubuntu/Windows and Node 22/24.
- React renderer harness plus headless Chrome previews covered no-bridge manual editing, optional Desktop file pickers, History loading and placement, and localized validation feedback.

## 0.2.0 — 2026-12-24

### Breaking changes

- **Kubeconfig path and kubectl executable are now required.** Both are chosen with file pickers (DSH Desktop host-path bridge); the Host no longer falls back to `KUBECONFIG`, `~/.kube/config`, `PATH`, or a command name. Windows paths are normalized to `/` when saved.
- **The kubectl executable is a global connection setting.** It is the first connection field, is shared by every kubeconfig, stays at your last choice when switching kubeconfigs, and is no longer written to `kubeconfigHistory`. Legacy per-entry kubectl values are ignored and cleaned on the next save.
- **Delete-current and Reset now clear everything.** Deleting the current kubeconfig config resets all options — including the kubectl executable — to defaults. Reset restores all form defaults (kubectl included) and is available whenever the form is not already at defaults. Deleting the current config also clears the cached overview/context data instead of immediately reporting an error.

### UI

- Renamed the sidebar entry and page title to **K8s 管理器** / **K8s Manager**; synchronized English/Chinese dictionaries, plugin metadata, and Host guidance text. Removed the remaining old page-name references.
- **Connection settings** and **connection details** are collapsed by default and toggled with chevron buttons. The top header no longer has action buttons; **Refresh** now sits directly after the connection status and effective context name.
- Connection details are a single-column label/value list; **Server version** is last. Values stay on one line with an ellipsis; the full value is exposed as a hover title only when it is actually truncated.
- **Nodes**, **Deployments**, and **Pods** are independent collapsible sections, all collapsed by default.
- The Namespace filter moved from Nodes to **Deployments and Pods**. Both selects share one value and stay in sync. Default selection is the connection's Default namespace, then `default`, then the first namespace; **All namespaces** is now the last option.
- Remembered kubeconfigs are reached via a button-style **History** entry at the right of the Kubeconfig path label. Each row shows path, context, default namespace, a current marker, and an `×` delete button with a confirmation dialog. Deleting a non-current entry only removes that row; deleting the current config resets all options to defaults.
- The kubectl field has a **Clear** button, visible whenever an executable is selected; `Use PATH` / PATH auto-detection was removed.
- Help text now uses OS-neutral kubectl wording (`kubectl.exe` on Windows; `kubectl` on Linux/macOS) and no longer prefixes descriptions with “Required.”/“必填。” or mentions `.cmd`/`.bat` wrappers.
- Context dropdown no longer has a synthetic “use current context” option or `(current)` suffix; it defaults to the kubeconfig's `current-context`. A refresh icon next to the Context label re-reads contexts using the current form values without saving. Selecting a kubeconfig path refreshes contexts automatically when kubectl is already set; auto-refresh failures show the friendly context error immediately.
- Saving/testing is blocked when the selected kubeconfig + kubectl pair cannot list contexts; the context error and a “Not saved” message are shown, and no config/history is written.

### Fixes and verification

- Reused the same context-probe path for the refresh icon, the automatic refresh after kubeconfig selection, and the save preflight; stale results from a different kubeconfig are not shown.
- Updated README.md, README.zh.md, docs/PUBLISHING.md, docs/market-entry.yml, locale metadata, and tests for 0.2.0.
- 22/22 unit + client-module tests and 10/10 live-cluster integration tests pass.

## 0.1.2 — 2026-12-23

- Renamed the sidebar entry and page title from "Kubernetes" to **K8s 控制台** (Chinese) / **K8s Console** (English). The Plugin Manager title remains "Kubernetes 管理器" / "Kubernetes manager" for discoverability; the package name and tool names are unchanged.
- Updated the README, security guide, plugin descriptions, and display-name test for the new name.

## 0.1.1 — 2026-12-23

- Moved **Connection settings** directly below the **Refresh** and **Connection settings** buttons, keeping the same show/hide toggle and automatic opening when the connection is unavailable.
- Added the official kubectl download and installation link beside the kubectl executable field.
- Added remembered kubeconfig paths (up to 20, most recently saved first). Selecting a remembered path restores its context, kubectl executable, default namespace, safety switches, timeout, and output limit; a new path starts from plugin defaults. The last saved configuration is restored on startup. History is stored in the internal `kubeconfigHistory` config field.
- Reset the namespace filter after switching the saved kubeconfig/context target.
- Added layout and kubeconfig-history tests (20 unit/client tests total).

## 0.1.0 — 2026-12-23

Initial public release.

- 14 model-facing Kubernetes tools backed by kubectl: status, get, describe, logs, events, top, raw read API, apply, patch, delete, scale, rollout, wait, and opt-in exec.
- Kubernetes sidebar page with live connection status, node/Deployment/Pod overview, namespace filter, Pod log viewer, and a connection settings form.
- Volatile kubeconfig-based configuration: kubeconfig path, context, kubectl executable, default namespace, allow/deny mutations, exec opt-in, timeout, and output limit.
- Safety boundaries: argv-only process spawning, no shell, Windows `.cmd` wrapper refusal, bounded runtime/output, exact-target deletion, dry-run support, read-only mode, owner-only read routes, and kubeconfig contents never read or returned.
- English and Simplified Chinese UI and plugin metadata.
- Unit, client-module, package-preflight, and live-cluster integration tests.
