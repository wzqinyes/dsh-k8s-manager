# Changelog

## 0.1.0 — 2026-12-23

Initial public release.

- 14 model-facing Kubernetes tools backed by kubectl: status, get, describe, logs, events, top, raw read API, apply, patch, delete, scale, rollout, wait, and opt-in exec.
- Kubernetes sidebar page with live connection status, node/Deployment/Pod overview, namespace filter, Pod log viewer, and a connection settings form.
- Volatile kubeconfig-based configuration: kubeconfig path, context, kubectl executable, default namespace, allow/deny mutations, exec opt-in, timeout, and output limit.
- Safety boundaries: argv-only process spawning, no shell, Windows `.cmd` wrapper refusal, bounded runtime/output, exact-target deletion, dry-run support, read-only mode, owner-only read routes, and kubeconfig contents never read or returned.
- English and Simplified Chinese UI and plugin metadata.
- Unit, client-module, package-preflight, and live-cluster integration tests.
