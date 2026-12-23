# Security policy

## Reporting

Report security issues privately to the maintainer of the repository where this plugin is published (use the repository's private security advisory channel). Do not open a public issue containing a kubeconfig, token, private key, cluster address, or Secret value. Include the plugin version, DSH version, and a minimal reproduction when possible.

## Threat model

`dsh-k8s-manager` runs in the DSH Host process and invokes `kubectl` on the DSH host with the kubeconfig selected by the user. The model can request Kubernetes operations through agent tools; the user decides which kubeconfig identity to attach via RBAC, and can switch off writes or exec on the K8s Console page.

### Boundaries and intended controls

| Risk | Control |
| --- | --- |
| Command injection through model-provided args | kubectl is started with an argv array and `shell: false`; every positional value and flag value is validated or constructed by the plugin. Never accepts free-form kubectl flags, shell strings, manifests as argv, or paths outside the configured kubeconfig. Windows `.cmd`/`.bat` wrappers are refused. |
| Unintended cluster changes | `allowMutations` gates apply, patch, delete, scale, and rollout changes. `k8s_delete` requires one explicit object name and never emits selector, comma-type, `all`, `--all`, or force-delete flags. Deleting an owner (Namespace, Deployment, CRD, …) still cascades through Kubernetes garbage collection; use dry-run to preview the named target. Apply/patch/delete/scale support dry-run. |
| Arbitrary container execution | `k8s_exec` is disabled by default, separately gated by `allowExec`, uses argv with an explicit `--`, and is non-interactive (no TTY or stdin). |
| Resource exhaustion from output/runtime | kubectl processes have a timeout derived from `timeoutSeconds`; stdout and stderr are byte-bounded; list output for the page is capped at 250 rows. |
| Secret exposure from plugin code | The kubeconfig file is only passed to kubectl and is never opened by the plugin. Kubernetes Secret objects returned by a user-requested `k8s_get`/`k8s_api` call are ordinary cluster data and are not redacted by the plugin. |
| Unauthorized browser access | Page routes are registered through DSH's authenticated connection fetch registry. DSH admits the owner connection; non-owner/protected requests are rejected by DSH before the handler. Routes only read cluster state; configuration writes use DSH's own settings form. |
| Cross-site requests | DSH's connection trust fence rejects cross-site origins and checks the request authority. The plugin adds no permissive CORS and exposes no mutation route. |
| Local machine path leakage into a published bundle | `npm run check:package` scans runtime files/docs for author-machine paths and checks the actual tarball allowlist. |

### Out of scope

- A malicious kubeconfig, kubectl binary, exec credential plugin, DSH installation, or other Host plugin can execute code with the user's permissions. Install trusted software and review configuration changes.
- Kubernetes RBAC and admission controls are authoritative for what the configured identity may read or change. The plugin does not perform additional Kubernetes authorization.
- A malicious model response can request any operation the tools expose and settings allow. Use a least-privileged kubeconfig for untrusted conversations, enable read-only mode, and keep `allowExec` off unless needed.
- A user who grants filesystem access to the DSH host process to another tool cannot be protected from that tool.

## Data handling

- Configuration (kubeconfig path, context, kubectl path, namespace and limits) is stored in the DSH profile configuration chosen by the user.
- No kubeconfig contents, tokens, client keys, or Secret values are logged or transmitted by this plugin.
- Tool calls spawn local kubectl processes which contact the API server in the kubeconfig and may use credential plugins already configured on the host.
- The plugin has no telemetry and makes no third-party network requests.
