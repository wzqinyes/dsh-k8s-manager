# Changelog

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
