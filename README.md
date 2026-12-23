# dsh-k8s-manager

**Kubernetes manager for DeepSeek Harness (DSH).** Give DSH a kubeconfig and let it inspect and operate a Kubernetes cluster through kubectl-backed tools, with the **K8s Manager** page in the sidebar for connection settings and an on-demand cluster overview.

English | [中文](README.zh.md)

Repository: [wzqinyes/dsh-k8s-manager](https://github.com/wzqinyes/dsh-k8s-manager) · [Issues](https://github.com/wzqinyes/dsh-k8s-manager/issues)

## What you get

- **14 agent tools** — `k8s_status`, `k8s_get`, `k8s_describe`, `k8s_logs`, `k8s_events`, `k8s_top`, `k8s_api`, `k8s_apply`, `k8s_patch`, `k8s_delete`, `k8s_scale`, `k8s_rollout`, `k8s_wait`, and opt-in `k8s_exec`.
- **A K8s Manager sidebar page** — a collapsible connection-details card (context, cluster, API server, node readiness, kubectl and kubeconfig paths, server version), collapsible Nodes / Deployments / Pods tables, Namespace filters on Deployments and Pods, in-page Pod logs, remembered kubeconfig paths, and a collapsible connection-settings panel. Both path fields accept DSH host paths directly; DSH Desktop adds optional **Choose file…** pickers. The kubectl executable is shared across kubeconfigs; each remembered kubeconfig path keeps its own context, default namespace, switches, and limits.
- **Generic kubeconfig support** — client certificates, bearer tokens, exec credential plugins, and cloud SSO work through kubectl without the plugin itself opening or copying your kubeconfig file.
- **No build step and no hard-coded cluster** — the Host half uses Node built-ins plus kubectl; the browser half is a plain React module. Only a few DSH APIs are used.

## Requirements

| Requirement | Details |
| --- | --- |
| DSH | 0.3.x; this release is verified against DSH `0.3.0-rc.3` Web/Desktop |
| `kubectl` | Installed on the **DSH host** (the machine running DSH, not necessarily your browser). Choose the real executable — `kubectl.exe` on Windows, `kubectl` on Linux and macOS. [Official download and install guide](https://kubernetes.io/docs/tasks/tools/) |
| Kubernetes access | A kubeconfig path readable by the DSH host, network access to the API server, and RBAC permissions for the operations you want |
| Optional | `metrics-server` for `k8s_top`; a valid exec credential plugin in the kubeconfig for managed clusters |

## Install

### From Plugins in DSH

1. Open **Plugins** in the DSH sidebar.
2. Choose **Add plugin**, then install `dsh-k8s-manager` from npm or select the local `dsh-k8s-manager` directory / packed tarball.
3. Enable **Kubernetes manager** if it is not enabled automatically.
4. If DSH reports that a restart is required (common for a newly linked local directory), restart DSH once. A clean profile that starts with the bundle enabled loads it at startup.

### From the CLI

```sh
# From npm:
dsh plugin --profile <profile> add dsh-k8s-manager

# Or from a local package directory / packed tarball:
dsh plugin --profile <profile> add /absolute/path/to/dsh-k8s-manager
dsh plugin --profile <profile> add /absolute/path/to/dsh-k8s-manager-0.2.0.tgz
```

Then start or restart DSH for that profile and open the **K8s Manager** entry in the sidebar.

## Configure

Open **K8s Manager** in the DSH sidebar. **Connection settings** is collapsed by default; expand it with the chevron on the right. The connection details in the status card are also collapsed by default.

| Setting | Key | What to enter |
| --- | --- | --- |
| Kubeconfig path | `kubeconfig` | Path to a kubeconfig file on the DSH host. Type it directly, or click **Choose file…** when running in DSH Desktop (the picker is hidden when no host path bridge is available). Open **History** to load a remembered path's saved context, namespace, switches, and limits. `~/` is expanded; relative paths resolve from the DSH host home directory. Selecting a file or a History entry refreshes contexts automatically when kubectl is set. |
| Context | `context` | The kube context kubectl uses. Defaults to the kubeconfig's `current-context`; choose another from the dropdown. The refresh icon reloads the list for the current form's kubeconfig/kubectl (after typing a path, use it or **Save & test**); selecting a file or a History entry also refreshes automatically when kubectl is set. |
| kubectl executable | `kubectlPath` | Full path to the kubectl executable on the DSH host (Windows: `kubectl.exe`; Linux/macOS: `kubectl`). Type it directly, or click **Choose file…** in DSH Desktop. Global setting: shared by every kubeconfig and kept when switching paths. Saved history never includes this path. |
| Default namespace | `namespace` | Used when a namespaced tool call omits its namespace. Leave empty to inherit the kubeconfig default. This value also seeds the Deployments/Pods Namespace filter (falling back to `default`, then the first namespace). |
| Allow cluster changes | `allowMutations` | On by default. Off = read-only mode: `apply`, `patch`, `delete`, `scale`, `rollout` changes, and `exec` are blocked; dry-run requests still work. |
| Allow k8s_exec | `allowExec` | Off by default. Enables the `k8s_exec` tool, which runs non-interactive commands inside Pod containers. Still requires cluster changes to be allowed. |
| Timeout (seconds) | `timeoutSeconds` | 5–300 seconds for one kubectl operation. Default 30. Individual tool calls can pass `timeoutSeconds` where supported. |
| Max output (bytes) | `maxOutputBytes` | 4096–262144 bytes returned from one tool call. Default 65536. |

Both the Kubeconfig path and kubectl executable are required; the plugin does not fall back to `KUBECONFIG` or `PATH`. Both paths are validated on the DSH host when you save: missing files or a non-executable kubectl block saving, and the Context field shows a reminder to check the kubeconfig and kubectl settings. Select **Save & test** to save and immediately refresh the connection, context list, and overview. Settings are DSH profile configuration and apply to the next tool call. The page does not display kubeconfig contents, and the plugin never parses or stores the kubeconfig body.

### Remembered kubeconfig paths

Use the **History** button right after the Kubeconfig label and help icon to open the remembered list (most recently saved first, up to 20). Each row shows the path, context, default namespace, current marker, and a `×` delete button. Click a path row to load its saved settings:

- Selecting a remembered path loads its saved context, default namespace, safety switches, timeout, and output limit.
- **Choose file…** (DSH Desktop only) opens the host file picker and starts the other per-path fields from defaults. In a plain browser, type the path into the Kubeconfig field instead.
- The **kubectl executable** is global: it is the first connection setting, shared by every path, kept when switching kubeconfigs, and excluded from history.
- **Save & test** applies the selection and remembers the per-path values. The last saved configuration is the one restored when the page or DSH starts.
- Clicking a row's `×` asks for confirmation before deleting that history entry. The current config can also be deleted; deleting it resets all options — including the kubectl executable — to defaults. Only the remembered settings are removed; the kubeconfig file on disk is untouched.
- **Reset** restores every option in the form to defaults, including clearing the kubectl executable, even when the form has no unsaved changes. A reset still has to be saved with **Save & test**.

The history is stored in the profile config row as the internal `kubeconfigHistory` JSON string; leave it out when hand-writing a patch. The kubectl field links to the [official download and install guide](https://kubernetes.io/docs/tasks/tools/).

The same values can be written in a profile patch when managing a profile as code:

```yaml
- id: dsh-k8s-manager
  name: dsh-k8s-manager
  config:
    kubeconfig: ~/.kube/config
    context: ''
    kubectlPath: /usr/local/bin/kubectl
    namespace: ''
    allowMutations: true
    allowExec: false
    timeoutSeconds: 30
    maxOutputBytes: 65536
```

### Multiple clusters

One profile selects one kubeconfig/context at a time. Enter a new path in the Kubeconfig field, use **Choose file…** in DSH Desktop, or click a row in **History** to switch between remembered paths; each path brings back its own context, namespace, switches, and limits, while the kubectl executable stays global. A single kubeconfig with several contexts is fully supported: choose a context from the dropdown; the refresh icon reloads contexts for the current kubeconfig/kubectl, and selecting a file or History entry refreshes them automatically when kubectl is set.

## Using it in chat

Ask DSH naturally. It sees the `k8s_*` tools and the K8s Manager page is not required for chat operations once the connection is configured.

- “Check the Kubernetes connection and list the nodes.”
- “Show all non-Running Pods across namespaces, newest first.”
- “Read the last 200 lines of logs from Pod `api-7f9c…`, including timestamps.”
- “Apply this manifest and then wait for the Deployment rollout to finish.”
- “Scale `deployment/web` in namespace `prod` to 3 replicas, previewing with a server dry run first.”
- “Patch the `config` ConfigMap so `LOG_LEVEL` is `debug`.”
- “Restart the `worker` Deployment and report the rollout status.”
- “Preview deleting the failed Job with a server dry run; delete it only if the preview targets the right Job.”

The model chooses arguments; this plugin validates them and returns the kubectl result. Destructive and cluster-changing tools should be used only for changes the user requested.

## Tool reference

All tools accept the configured kubeconfig and context. “Writes” means the call needs `allowMutations` (unless `dryRun` is used); `k8s_exec` additionally needs `allowExec`.

| Tool | Kind | Purpose and notable arguments |
| --- | --- | --- |
| `k8s_status` | read | Connection report: effective context, API server, server/client version, available contexts, node readiness, and active safety settings. Never throws for an unreachable cluster; use it first when diagnosing. |
| `k8s_get` | read | `kubectl get`: `resource` (built-in or CRD type), optional `name`, `namespace`, `allNamespaces`, `selector`, `fieldSelector`, `output` (`table`, `wide`, `name`, `json`, `yaml`, `jsonpath`, `custom-columns`), and `expression` for the last two. |
| `k8s_describe` | read | `kubectl describe` for a resource `name` or `selector` (at least one required). |
| `k8s_logs` | read | Bounded snapshot of logs for a pod or `TYPE/NAME` target: `container`, `tailLines` (1–5000, default 200), `sinceSeconds`, `timestamps`, `previous`, `allContainers`, `prefix`. Log truncation keeps the most recent lines. No follow/stream mode. |
| `k8s_events` | read | Recent events sorted by `lastTimestamp`; `namespace` or `allNamespaces`, and `warningsOnly`. |
| `k8s_top` | read | Metrics API usage for `nodes` or `pods`; optional `name`, `namespace`, `allNamespaces`, `containers`, `sortBy=cpu|memory`. Needs `metrics-server`. |
| `k8s_api` | read | Raw `GET` through `kubectl get --raw`: `/version`, `/readyz?verbose`, discovery paths, Metrics API paths, CRD subresources. Path must start with `/`; no write verbs. API server proxy routes and streaming subresources (`proxy`, `portforward`, `exec`, `attach`) are rejected so a “read-only” GET cannot reach an in-cluster endpoint with side effects. |
| `k8s_apply` | writes | Apply an inline YAML/JSON multi-document `manifest` through stdin. Options: `serverSide`, `fieldManager`, `forceConflicts` (only with server-side), `dryRun=none|client|server`. |
| `k8s_patch` | writes | Patch one resource with a JSON/YAML `patch`; `type=strategic|merge|json`; `dryRun`. Patch text goes through a private temporary file, not the shell command line. |
| `k8s_delete` | destructive | Delete one object with an explicit `name`; no selector, bulk, comma-type, `all`, or `--all` mode. Options: `namespace`, `dryRun`, `ignoreNotFound`, `wait`. Kubernetes garbage collection may delete owned dependents (a Namespace its contents, a Deployment its ReplicaSets/Pods, a CRD its custom resources), so preview the named target with dry-run when in doubt. |
| `k8s_scale` | writes | Set `replicas` (0–10000) on a scalable resource; `dryRun`. HPA-managed workloads may overwrite the count. |
| `k8s_rollout` | mixed | `action=status|history|restart|undo|pause|resume` for Deployment/StatefulSet/DaemonSet (or another rollout-capable resource); optional `revision` for history/undo; `timeoutSeconds`. Only read actions work in read-only mode. |
| `k8s_wait` | read | `kubectl wait` for a `condition` such as `condition=Available` or `condition=Ready`, on exactly one `name` or a `selector`; bounded by `timeoutSeconds`. |
| `k8s_exec` | opt-in | Non-interactive `kubectl exec` with an argv `command` array, optional `container`. No TTY, no stdin. Disabled unless `allowExec` is on and changes are allowed. |

Every call applies a process timeout derived from `timeoutSeconds` (plus a short grace period for termination). Errors include actionable hints for common kubectl failures (unreachable API server, TLS, kubeconfig, context, RBAC, missing CRD, metrics-server, etc.). Tool output is limited by `maxOutputBytes` (the `k8s_status` report is truncated at that limit; `k8s_logs` keeps the newest lines).

## Safety model

- **Kubeconfig stays with kubectl.** The plugin checks that the configured file exists and passes it to kubectl with `--kubeconfig`; it never opens the file directly and never returns its contents. Only connection metadata selected by kubectl (context, cluster name, API server) is shown. The plugin also does not return kubectl's raw args in tool results.
- **No shell command injection surface.** kubectl is spawned directly as an executable with an argv array, never through a shell. Resources, names, namespaces, containers, selectors, patches, and manifests are validated before reaching kubectl.
- **Bounded calls.** Every kubectl process has a runtime limit and stdout/stderr are collected up to configured byte limits. Logs keep the newest lines; other modes keep the beginning and report truncation.
- **Explicit gates for writes and exec.** `allowMutations` turns the whole toolset read-only (dry runs allowed); `allowExec` is a separate opt-in and must be confirmed by turning `allowMutations` back on as well. `k8s_delete` requires one explicit object name and offers no selector/bulk/`all` mode; deleting kinds with owner references (Namespace, Deployment, CRD, …) still cascades as Kubernetes defines. `k8s_patch` and `k8s_apply` are explicit/declarative operations.
- **Kubernetes Secrets are still data.** A kubeconfig with read access can read Secret values through `k8s_get` or `k8s_api`; the plugin does not redact arbitrary Kubernetes Secret payloads. Use RBAC and read-only mode deliberately, and do not ask the agent to fetch secrets unless that is intended.
- **Sidebar routes are read-only and owner-only.** `/api/dsh-k8s-manager/overview`, `/contexts`, and `/logs` are registered on DSH's authenticated connection; DSH admits owner connections and rejects cross-site / non-owner access. They only read, never mutate configuration or cluster state. Configuration persistence goes through DSH's own settings form.
- **No telemetry, no third-party network calls.** Requests go only to the API server named by your kubeconfig and to local browser routes on the DSH host. The kubectl download link opens the official Kubernetes documentation only when you click it.

## Limitations

- `kubectl` must be present on the DSH host. The plugin does not ship a Kubernetes client library or install kubectl.
- Kubeconfig **contents** cannot be pasted into the page; the file must exist on the DSH host. Both the kubeconfig path and kubectl executable are required. In DSH Desktop, **Choose file…** uses the host-path bridge; in a plain browser, Linux server deployment, or remote-host UI, type the absolute host paths directly — they are validated when you save.
- There is no `follow` mode for logs (bounded snapshots only), no port-forward, no interactive exec/attach, no node drain/cordon helper, no Helm or Kustomize renderer, and no arbitrary raw API writes. Those are deliberate v0.2 scope choices; common reads and the write operations above are covered.
- `k8s_events` sorting and `k8s_apply` ordering are kubectl's behavior. In particular, creating a **new Namespace** and namespaced resources (ConfigMap, Deployment, …) in the same `k8s_apply` call can fail with “namespace not found”; apply the Namespace first, then apply the resources in it.
- Nodes, Deployments, and Pods sections are collapsed by default and expand independently. Deployments and Pods share one Namespace filter, which defaults to the connection's Default namespace, then `default`, then the first namespace; **All namespaces** is the last option. Internally the overview JSON reads are capped (4 MiB for nodes, 8 MiB for Pods/Deployments, 128 KiB for namespaces) and every table shows at most 250 rows. Very large clusters can exceed those limits; choose a namespace filter or use `k8s_get` selectors/JSONPath instead.
- `k8s_top` depends on a working `metrics-server`; managed clusters may restrict `k8s_api` paths or exec via admission policy.
- One connection (kubeconfig/context) per DSH profile. Role changes in the kubeconfig are picked up by kubectl on the next call; context lists refresh automatically when you select a file or History entry with kubectl set, when you use the refresh icon, and after **Save & test**.
- A freshly linked local plugin directory can require a DSH restart before hot reload can publish the new runtime mapping; plugins installed from a registry/tarball in a clean profile load normally at startup.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| “kubectl executable not found” / “kubectl executable is not configured” | In **K8s Manager → Connection settings**, enter or choose the real `kubectl` / `kubectl.exe` path and save. |
| “Kubeconfig file not found” / “Kubeconfig path is not configured” | In **K8s Manager → Connection settings**, enter or choose a kubeconfig path that exists on the DSH host; `~/` and relative paths resolve from the host home directory. |
| “Could not read the context list” / “Not saved: fix the context list error first” | Check the kubeconfig path and kubectl executable (existence, path syntax, executability) under **K8s Manager → Connection settings**, then refresh contexts or **Save & test** again. Saving is blocked until the context list can be read. |
| API server unreachable | Check the kubeconfig server URL, VPN/network access, firewalls, and that the cluster is running. `k8s_status` reports the effective server separately from server version. |
| “Forbidden” / RBAC | The kubeconfig identity lacks permission. Check Role/RoleBinding or ClusterRole/ClusterRoleBinding. |
| Context missing | Pick an existing context from the dropdown and refresh the context list. The kubeconfig's `current-context` is selected by default when available. |
| `k8s_top` says Metrics API unavailable | Install/repair `metrics-server`. Other tools do not depend on it. |
| `k8s_exec` says disabled | Turn on **Allow k8s_exec** and **Allow cluster changes**, then save. |
| Writes say read-only mode | Turn on **Allow cluster changes**; dry runs are still available in read-only mode. |
| Settings area says unavailable | The plugin/presentation is not active in this window. Enable it in Plugins and reopen the page; a local link install may need a DSH restart. |
| Settings after a local install do not appear | DSH may require a restart to recompose the profile; restart DSH and reopen the sidebar entry. |

## Development

```sh
npm install --ignore-scripts
npm test                  # unit + client-module tests, no cluster needed
npm run check:package     # manifest, metadata, local-path scan, actual npm tarball list

# Live integration test. It creates and deletes its own namespace.
K8S_TEST_KUBECONFIG=/path/to/kubeconfig K8S_TEST_KUBECTL=/path/to/kubectl.exe npm run test:integration
```

The integration test uses `busybox:1.36` by default; override `K8S_TEST_IMAGE` (for example with a cached mirror image) and set `K8S_TEST_METRICS=1` to include `k8s_top`. Never point the integration test at a production cluster: it creates and deletes a temporary namespace and a Deployment in that namespace.

### Layout

| File | Role |
| --- | --- |
| [`index.js`](index.js) | Host entry: exported `Config`, `name`, `inject`, `apply`; registers tools, settings presentation, page routes |
| [`src/config.js`](src/config.js) | Live Schemastery Config (all fields volatile) and settings normalization |
| [`src/kubectl.js`](src/kubectl.js) | kubectl discovery, kubeconfig selection, bounded execution, output formatting |
| [`src/tools.js`](src/tools.js) | The 14 model-facing tool definitions and command builders |
| [`src/cluster.js`](src/cluster.js) | Connection diagnostics, status report, overview reducer, log read for the page |
| [`src/routes.js`](src/routes.js) | Three read-only same-origin routes under `/api/dsh-k8s-manager/` |
| [`src/validate.js`](src/validate.js) | Strict argument validation and Kubernetes name rules |
| [`src/errors.js`](src/errors.js) | Error type and actionable kubectl failure hints |
| [`client.js`](client.js) | Browser module: sidebar entry, K8s Manager page, settings form, logs panel |
| [`locale/en.json`](locale/en.json), [`locale/zh.json`](locale/zh.json) | Plugin Manager metadata (title/description) |
| [`docs/PUBLISHING.md`](docs/PUBLISHING.md) | Release and plugin-market checklist |

## Compatibility and versions

`engines.dsh` is `^0.3.0-rc.3` (the DSH 0.3 line, including the current rc). The Host uses `@deepseek-ai/schemastery` as a peer (resolved by DSH from its runtime) and Node built-ins; the browser uses the `react` supplied by DSH and no DSH client UI package imports. No build step is required.

## License

[MIT](LICENSE). This is an independent community plugin, not an official Kubernetes or DeepSeek product. Kubernetes and kubectl are trademarks of their respective owners.
