# dsh-k8s-manager

**Kubernetes manager for DeepSeek Harness (DSH).** Give DSH a kubeconfig and let it inspect and operate Kubernetes clusters through 14 kubectl-backed tools, with the **K8s Manager** page in the sidebar for cluster overview, Pod logs, named connections, and safety switches. Each named connection keeps its own kubeconfig path, context, kubectl executable, default namespace, safety switches, timeout, and output limit. A **Show in sidebar** switch at the top right of the page (and on the plugin detail page) hides or restores the sidebar entry.

English | [中文](README.zh.md)

Repository: [wzqinyes/dsh-k8s-manager](https://github.com/wzqinyes/dsh-k8s-manager) · [Issues](https://github.com/wzqinyes/dsh-k8s-manager/issues)

## What you get

- **14 agent tools** — `k8s_status`, `k8s_get`, `k8s_describe`, `k8s_logs`, `k8s_events`, `k8s_top`, `k8s_api`, `k8s_apply`, `k8s_patch`, `k8s_delete`, `k8s_scale`, `k8s_rollout`, `k8s_wait`, and opt-in `k8s_exec`.
- **A K8s Manager sidebar page** — a collapsible connection-details card (context, cluster, API server, node readiness, kubectl and kubeconfig paths, server version), collapsible Nodes / Deployments / Pods tables, Namespace filters on Deployments and Pods, in-page Pod logs, named saved connections, and a collapsible connection-settings summary. **Connection settings** shows the current connection read-only; **History** and **New connection** sit in its heading. Every named connection keeps its own kubeconfig path, context, kubectl executable, default namespace, switches, and limits. Both path fields accept DSH host paths directly; DSH Desktop adds optional **Choose file…** pickers. The **Show in sidebar** switch at the top right of the page (and on the plugin detail page) hides or restores the sidebar entry without disabling the plugin.
- **Generic kubeconfig support** — client certificates, bearer tokens, exec credential plugins, and cloud SSO work through kubectl without the plugin itself opening or copying your kubeconfig file.
- **No build step and no hard-coded cluster** — the Host half uses Node built-ins plus kubectl; the browser half is a plain React module. Only a few DSH APIs are used.

## Requirements

| Requirement | Details |
| --- | --- |
| DSH | `>=0.3.0-rc.3`; this release is verified against DSH `0.3.0-rc.3` Web/Desktop |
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
dsh plugin --profile <profile> add /absolute/path/to/dsh-k8s-manager-0.3.1.tgz
```

Then start or restart DSH for that profile and open the **K8s Manager** entry in the sidebar.

## Configure

Open **K8s Manager** in the DSH sidebar. **Connection settings** is collapsed by default; expand it with the chevron on the right. The expanded section is a read-only summary of the current connection: its name, kubeconfig path, kubectl executable, context, default namespace, safety switches, timeout, and output limit. The **History** and **New connection** buttons sit in the Connection settings heading, right after the title and help icon. The status row leads with the current connection's name and the same accent bar used by **Connection settings**, followed by the **Connected** pill and **Refresh**. A normally connected status card has no colored left edge; only an abnormal connection adds the colored accent. The connection details in the status card are also collapsed by default.

The **Show in sidebar** switch at the top right of the page hides or restores the K8s Manager entry in the left sidebar. The same switch appears on the plugin's detail page in **Plugins → Installed**, so the entry can be re-enabled even after it has been hidden. The preference is stored as `showInSidebar` in the profile config (default `true`).

**New connection** opens a dialog with every connection option. The connection name is always the first field:

| Setting | Key | What to enter |
| --- | --- | --- |
| Connection name | `connectionName` | Required and unique within the profile (case-insensitive). Shown in History; use the pencil on a History row to rename a saved connection. |
| kubectl executable | `kubectlPath` | Full path to the kubectl executable on the DSH host (Windows: `kubectl.exe`; Linux/macOS: `kubectl`). Type it directly, or click **Choose file…** in DSH Desktop. Saved per connection, so different connections can use different kubectl versions. The field links to the [official download and install guide](https://kubernetes.io/docs/tasks/tools/). |
| Kubeconfig path | `kubeconfig` | Path to a kubeconfig file on the DSH host. Type it directly, or click **Choose file…** when running in DSH Desktop (the picker is hidden when no host path bridge is available). `~/` is expanded; relative paths resolve from the DSH host home directory. Selecting a file refreshes contexts automatically when kubectl is filled in. |
| Context | `context` | The kube context kubectl uses. Defaults to the kubeconfig's `current-context`; choose another from the dropdown. The refresh icon reloads the list for the dialog's kubeconfig/kubectl (after typing a path, use it or **Test connection**). |
| Default namespace | `namespace` | Used when a namespaced tool call omits its namespace. Leave empty to inherit the kubeconfig default. This value also seeds the Deployments/Pods Namespace filter (falling back to `default`, then the first namespace). |
| Allow cluster changes | `allowMutations` | On by default. Off = read-only mode: `apply`, `patch`, `delete`, `scale`, `rollout` changes, and `exec` are blocked; dry-run requests still work. |
| Allow k8s_exec | `allowExec` | Off by default. Enables the `k8s_exec` tool, which runs non-interactive commands inside Pod containers. Still requires cluster changes to be allowed. |
| Timeout (seconds) | `timeoutSeconds` | 5–300 seconds for one kubectl operation. Default 30. Individual tool calls can pass `timeoutSeconds` where supported. |
| Max output (bytes) | `maxOutputBytes` | 4096–262144 bytes returned from one tool call. Default 65536. |

Connection name, Kubeconfig path, and kubectl executable are required; the plugin does not fall back to `KUBECONFIG` or `PATH`. A connection is a complete saved configuration: name, kubeconfig path, context, kubectl executable, default namespace, safety switches, timeout, and output limit. The primary button reads **Test connection** until you edit the draft and **Test & save** after that. In both cases the dialog tests the connection first, including the context list; a failed test keeps the dialog open and saves nothing. When the test succeeds, the connection is saved automatically; the dialog shows a **Saved** state for 3 seconds before it closes, and the page refreshes: a new connection becomes current, while editing the current connection applies its changes immediately. **Reset** restores the dialog's starting values (defaults for a new connection; the saved values while editing); **Cancel** discards the draft. Settings are DSH profile configuration and apply to the next tool call. The page does not display kubeconfig contents, and the plugin never parses or stores the kubeconfig body.

### History and saved connections

The **History** button in the Connection settings heading opens the saved-connection list (most recently saved first, up to 20). Each row shows the connection name (with a **Current** marker right after the name for the loaded connection), its context and default namespace, a pencil edit button, and a `×` delete button. The hint above the list reads **Click to load this connection.**

- Clicking a row loads that connection: its full configuration becomes the current connection and the page refreshes. No loaded-connection notice is added at the top of Connection settings — whether you add a connection, load one from History, or edit one.
- The pencil opens the **Edit connection** dialog for that row. Saving updates only that saved connection; if it is the current connection, the top-level configuration and read-only summary update too. Renaming is done here, and the name must still be unique.
- `×` asks for confirmation before deleting that connection; only the saved settings are removed, never the kubeconfig file on disk. Deleting a non-current connection leaves the current connection untouched. Deleting the current one clears the connection options (including connection name and kubectl) to defaults while keeping the other saved connections.
- **Choose file…** (DSH Desktop only) opens the host file picker inside the dialog. In a plain browser, type host paths directly. Selecting a kubeconfig file resets the context field and refreshes contexts when kubectl is filled in.
- The last saved configuration is the one loaded when the page or DSH starts.

History is stored in the profile config row as the internal `kubeconfigHistory` JSON string; it now contains complete named connections, including their kubectl executable, context, namespace, switches, timeout, and output limit. Leave it out when hand-writing a patch. Profiles created before named connections existed are migrated on read: entries without a name take the kubeconfig file's base name (with a numeric suffix on conflicts), entries without `kubectlPath` inherit the current top-level kubectl executable, and the active top-level config is matched by `connectionName` (or by kubeconfig path for legacy rows) and shown as the current connection.

The same values can be written in a profile patch when managing a profile as code:

```yaml
- id: dsh-k8s-manager
  name: dsh-k8s-manager
  config:
    connectionName: dev
    kubeconfig: ~/.kube/config
    context: ''
    kubectlPath: /usr/local/bin/kubectl
    namespace: ''
    allowMutations: true
    allowExec: false
    timeoutSeconds: 30
    maxOutputBytes: 65536
    showInSidebar: true
```

### Multiple clusters and multiple connections

Each profile has one current connection at a time, chosen from its saved named connections. Create a new one with **New connection** (which becomes current after its test passes), edit it from a History row, or click another History row to load it. Every connection keeps its own name, kubeconfig path, context, kubectl executable, default namespace, safety switches, and limits, so you can switch between different kubeconfigs and even different kubectl versions without re-entering anything. A single kubeconfig with several contexts is fully supported: choose a context from the dropdown, or save several named connections that point at the same kubeconfig with different contexts, kubectl executables, and limits.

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
- One current connection at a time per DSH profile, selected from its named saved connections. Role changes in the kubeconfig are picked up by kubectl on the next call; context lists refresh automatically when you select a kubeconfig file (with kubectl set), use the refresh icon, open a saved connection for editing, or pass the connection test.
- A freshly linked local plugin directory can require a DSH restart before hot reload can publish the new runtime mapping; plugins installed from a registry/tarball in a clean profile load normally at startup.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| “kubectl executable not found” / “kubectl executable is not configured” | Open **History** and use the pencil to edit that connection (or create one with **New connection**), enter or choose the real `kubectl` / `kubectl.exe` path, and save. |
| “Kubeconfig file not found” / “Kubeconfig path is not configured” | Edit the connection the same way and enter or choose a kubeconfig path that exists on the DSH host; `~/` and relative paths resolve from the host home directory. |
| “Could not read the context list” / “Not saved: fix the context list error first” | In the connection editor, check the kubeconfig path and kubectl executable (existence, path syntax, executability), then refresh contexts or retry **Test connection** / **Test & save**. Nothing is saved until the context list can be read. |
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

`engines.dsh` is `>=0.3.0-rc.3`: the plugin accepts DSH 0.3.0-rc.3 and later releases rather than being capped at the 0.3 line. This release is verified against DSH `0.3.0-rc.3` Web/Desktop. The Host uses `@deepseek-ai/schemastery` as a peer (resolved by DSH from its runtime) and Node built-ins; the browser uses the `react` supplied by DSH and no DSH client UI package imports. No build step is required.

## License

[MIT](LICENSE). This is an independent community plugin, not an official Kubernetes or DeepSeek product. Kubernetes and kubectl are trademarks of their respective owners.
