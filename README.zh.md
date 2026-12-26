# dsh-k8s-manager

**DeepSeek Harness（DSH）的 Kubernetes 管理器插件。** 配置 kubeconfig 后，DSH 可以通过 14 个基于 kubectl 的智能体工具查看并操作 Kubernetes 集群；侧栏的 **K8s 管理器** 页面用于查看集群概览、Pod 日志、管理命名连接和安全开关。每条命名连接独立保存自己的 kubeconfig 路径、上下文、kubectl 可执行文件、默认命名空间、安全开关、超时和输出上限；页面头部（以及插件详情页）的 **在侧边栏显示** 开关可以隐藏或恢复侧栏入口。

[English](README.md) | 中文

仓库：[wzqinyes/dsh-k8s-manager](https://github.com/wzqinyes/dsh-k8s-manager) · [问题反馈](https://github.com/wzqinyes/dsh-k8s-manager/issues)

## 功能

- **14 个智能体工具**：`k8s_status`、`k8s_get`、`k8s_describe`、`k8s_logs`、`k8s_events`、`k8s_top`、`k8s_api`、`k8s_apply`、`k8s_patch`、`k8s_delete`、`k8s_scale`、`k8s_rollout`、`k8s_wait`，以及默认关闭的 `k8s_exec`。
- **K8s 管理器侧栏页面**：显示连接状态与可折叠的连接详情（上下文、集群、API 服务器、节点就绪情况、kubectl 与 kubeconfig 路径、服务端版本），以及可收起/展开的节点、Deployment、Pod 表格；命名空间筛选位于 Deployment 与 Pod 区域，另有 Pod 日志、已命名的历史连接和可折叠的连接设置。**连接设置**只读显示当前连接；**历史配置**与 **新增连接** 位于该区域标题行。每条命名连接都独立保存自己的 kubeconfig 路径、上下文、kubectl 可执行文件、默认命名空间、安全开关和限额。两个路径字段都支持直接填写 DSH 宿主机路径；DSH Desktop 还提供可选的 **选择文件…** 按钮。页面右上角的 **在侧边栏显示** 开关（以及插件详情页的同一开关）可以隐藏或恢复侧栏入口，不会停用插件。
- **通用 kubeconfig 支持**：客户端证书、Bearer Token、exec 凭据插件、云厂商 SSO 等由 kubectl 原生处理，插件自身不会打开或复制 kubeconfig 文件。
- **无需构建、无硬编码集群**：Host 端只使用 Node 内置模块和 kubectl；浏览器端是普通 React 模块，只依赖少量 DSH API。

## 前提条件

| 条件 | 说明 |
| --- | --- |
| DSH | `>=0.3.0-rc.3`；本版本在 DSH `0.3.0-rc.3` 的 Web/Desktop 上验证 |
| `kubectl` | 安装在 **DSH 宿主机**（运行 DSH 的机器，不一定是浏览器所在机器）。请选择真正的可执行文件：Windows 通常为 `kubectl.exe`，Linux 和 macOS 为 `kubectl`。[官方下载与安装说明](https://kubernetes.io/docs/tasks/tools/) |
| Kubernetes 访问权限 | DSH 宿主机可读的 kubeconfig 文件、可访问 API 服务器的网络，以及完成对应操作所需的 RBAC 权限 |
| 可选 | `metrics-server` 用于 `k8s_top`；访问托管集群时 kubeconfig 中有效的 exec 凭据插件 |

## 安装

### 在 DSH 的插件页面安装

1. 打开 DSH 侧栏的 **Plugins**（插件）。
2. 点击 **Add plugin**，从 npm 安装 `dsh-k8s-manager`，或选择本地 `dsh-k8s-manager` 目录 / 打包生成的 tarball。
3. 如未自动启用，请启用 **Kubernetes 管理器**。
4. 如果 DSH 提示需要重启（新链接的本地目录常见），重启一次 DSH。以干净配置启动时，启用的 bundle 会在启动阶段正常加载。

### 命令行安装

```sh
# 从 npm 安装：
dsh plugin --profile <profile> add dsh-k8s-manager

# 或从本地目录 / tarball 安装：
dsh plugin --profile <profile> add /absolute/path/to/dsh-k8s-manager
dsh plugin --profile <profile> add /absolute/path/to/dsh-k8s-manager-0.3.1.tgz
```

然后启动或重启对应 profile 的 DSH，打开侧栏的 **K8s 管理器**。

## 配置

打开侧栏 **K8s 管理器**。**连接设置** 默认收起，点击右侧箭头展开；展开后只读显示当前连接的信息：连接名称、kubeconfig 路径、kubectl 可执行文件、上下文、默认命名空间、安全开关、超时和最大输出。**历史配置** 和 **新增连接** 按钮位于“连接设置”标题与问号说明之后。状态行把当前连接名称放在最前，并沿用 **连接设置** 标题前的竖条样式，之后依次是 **已连接** 标记和 **刷新** 按钮。连接正常时状态卡左侧不加彩色边线；连接异常才会显示彩色标记。下方状态卡里的连接详情同样默认收起。

页面右上角的 **在侧边栏显示** 开关可以隐藏或恢复左侧边栏的 K8s 管理器入口。**插件 → 已安装** 中本插件的详情页右上角也提供同一开关，因此隐藏入口后仍可重新开启。此偏好保存在 profile 配置的 `showInSidebar` 字段中（默认 `true`）。

点击 **新增连接** 会打开包含全部连接选项的弹窗。连接名称始终是第一项：

| 设置 | 配置键 | 填写说明 |
| --- | --- | --- |
| 连接名称 | `connectionName` | 必填，同一 profile 内不可重复（忽略大小写）。历史配置列表显示该名称；编辑历史连接时可用铅笔按钮改名。 |
| kubectl 可执行文件 | `kubectlPath` | DSH 宿主机上 kubectl 可执行文件的完整路径（Windows：`kubectl.exe`；Linux/macOS：`kubectl`）。可直接填写，或在 DSH Desktop 中点击 **选择文件…**。每个连接单独保存，不同连接可以使用不同版本的 kubectl。字段旁提供 [kubectl 官方下载与安装说明](https://kubernetes.io/docs/tasks/tools/) 链接。 |
| Kubeconfig 路径 | `kubeconfig` | DSH 宿主机上的 kubeconfig 文件路径。可直接填写，或在 DSH Desktop 中点击 **选择文件…**（没有宿主路径桥时按钮隐藏）。支持 `~/`；相对路径按宿主机用户主目录解析。通过文件选择选定 kubeconfig 后，已填写 kubectl 时会自动刷新上下文。 |
| 上下文 | `context` | kubectl 使用的 kube context。默认选中 kubeconfig 的 `current-context`，也可以从下拉框改选。刷新图标按弹窗里的 kubeconfig / kubectl 重新读取（手动填写路径后请使用它或 **测试连接**）。 |
| 默认命名空间 | `namespace` | 当带命名空间的工具调用未明确指定 namespace 时使用。留空沿用 kubeconfig 的默认值。该值也决定 Deployment / Pod 的命名空间筛选初始值（没有时回退到 `default`，再回退到第一个命名空间）。 |
| 允许修改集群 | `allowMutations` | 默认开启。关闭后进入只读模式：`apply`、`patch`、`delete`、`scale`、rollout 变更和 `exec` 都会被阻止；dry-run 仍然可用。 |
| 允许 k8s_exec | `allowExec` | 默认关闭。开启后允许在 Pod 容器内运行非交互命令；仍要求允许修改集群。 |
| 超时（秒） | `timeoutSeconds` | 单次 kubectl 操作 5–300 秒，默认 30。支持的工具可单独传入 `timeoutSeconds`。 |
| 最大输出（字节） | `maxOutputBytes` | 单次工具调用返回 4096–262144 字节，默认 65536。 |

连接名称、Kubeconfig 路径和 kubectl 可执行文件都必须填写，插件不会回退读取 `KUBECONFIG` 或 `PATH`。每个连接都是一份完整配置：连接名称、kubeconfig 路径、上下文、kubectl 可执行文件、默认命名空间、安全开关、超时和输出上限。主按钮在未修改草稿时显示 **测试连接**，修改后显示 **测试并保存**；两种情况下都会先测试连接（包括上下文列表），测试失败时弹窗保持打开且不会保存。测试通过后自动保存，弹窗会显示 **已保存** 状态，3 秒后才关闭，页面同步刷新：新增连接会成为当前连接，编辑当前连接会立即应用修改。**重置** 会把弹窗恢复到打开时的值（新增连接恢复默认值，编辑时恢复该连接已保存的值）；**取消** 丢弃草稿。配置保存在 DSH profile 中，对下一次工具调用生效。页面不会显示 kubeconfig 内容，插件也不会解析或保存 kubeconfig 正文。

### 历史配置与已保存连接

“连接设置”标题后的 **历史配置** 按钮打开已保存连接列表（最近保存的在最前，最多 20 条）。每行显示连接名称（当前连接会在名称后显示 **当前** 标记）、上下文与默认命名空间、铅笔编辑按钮和 `×` 删除按钮。列表顶部提示为 **点击载入该配置**。

- 点击某行即可载入该连接：它的完整配置成为当前连接，页面随之刷新。“连接设置”内不会显示“已载入连接”之类的提示——无论是新增连接、从历史配置载入，还是编辑连接。
- 铅笔按钮会打开该连接对应的 **编辑连接** 弹窗。保存只更新这一条历史连接；如果它正是当前连接，顶层配置和只读当前信息也会同步更新。改名也在这里完成，且名称仍必须唯一。
- 点击 `×` 会先确认再删除该连接；只删除保存的连接设置，不会删除磁盘上的 kubeconfig 文件。删除非当前连接不会影响当前连接；删除当前连接会把连接相关选项（包括连接名称和 kubectl）恢复为默认值，并保留其他已保存连接。
- **选择文件…**（仅 DSH Desktop）会在弹窗内打开宿主文件选择框；普通浏览器可直接填写路径。选择 kubeconfig 文件会清空上下文，并在已填写 kubectl 时自动刷新上下文。
- 页面或 DSH 下次启动时，默认载入最后一次保存的配置。

历史记录保存在 profile 配置行的内部字段 `kubeconfigHistory`（JSON 字符串）中，现在保存完整的已命名连接（含各自的 kubectl 可执行文件、上下文、命名空间、开关、超时和输出上限）；手写 profile patch 时无需填写它。读取旧版 profile 时会自动迁移：没有名称的条目使用 kubeconfig 文件名（重名时加数字后缀），没有 `kubectlPath` 的条目继承当前顶层 kubectl 可执行文件，当前顶层配置按 `connectionName`（旧数据按 kubeconfig 路径）匹配并显示为当前连接。

也可以把配置写进 profile patch：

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

### 多集群与多连接

每个 profile 同一时刻只有一个当前连接，它可以来自多条已保存的命名连接。通过 **新增连接** 创建（测试通过后自动成为当前连接），在历史配置中点击铅笔编辑，或点击另一条历史记录来载入。每条连接都独立保存自己的名称、kubeconfig 路径、上下文、kubectl 可执行文件、默认命名空间、安全开关和限额，因此可以在不同 kubeconfig、甚至不同 kubectl 版本之间切换而无需重新填写。同一 kubeconfig 的多个上下文完全支持：在下拉框中选择上下文，或保存多条指向同一 kubeconfig、但上下文 / kubectl / 限额不同的命名连接。

## 在对话中使用

直接向 DSH 提出自然语言请求即可，模型能看到 `k8s_*` 工具；连接配置完成后，不打开 K8s 管理器页面也能操作。

- “检查 Kubernetes 连接并列出节点。”
- “列出所有非 Running 的 Pod，按命名空间显示。”
- “读取 Pod `api-7f9c…` 最近 200 行日志，带时间戳。”
- “应用这份 manifest，然后等待 Deployment rollout 完成。”
- “先把 `prod` 命名空间中 `deployment/web` 扩到 3 个副本并做 server dry-run 预览，再正式执行。”
- “把 `config` ConfigMap 里的 `LOG_LEVEL` 改成 `debug`。”
- “重启 `worker` Deployment 并报告 rollout 状态。”
- “先用 server dry-run 预览删除失败的 Job；确认目标正确后再删除。”

参数由模型填写，插件负责严格校验并返回 kubectl 结果。修改/破坏性工具应只用于用户明确要求的操作。

## 工具参考

所有工具都使用已配置的 kubeconfig/context。“写操作”表示 `dryRun` 为 `none` 时需要 `allowMutations`；`k8s_exec` 额外需要 `allowExec`。

| 工具 | 类型 | 用途与主要参数 |
| --- | --- | --- |
| `k8s_status` | 只读 | 连接报告：生效上下文、API 服务器、服务端/客户端版本、可用上下文、节点就绪情况和当前安全设置。连接不可达时不会抛错，适合首先诊断。 |
| `k8s_get` | 只读 | 等价 `kubectl get`：`resource`（内置资源或 CRD 类型）、可选 `name`、`namespace`、`allNamespaces`、`selector`、`fieldSelector`、`output`（`table`/`wide`/`name`/`json`/`yaml`/`jsonpath`/`custom-columns`）以及后两种格式的 `expression`。 |
| `k8s_describe` | 只读 | 等价 `kubectl describe`；`name` 与 `selector` 至少提供一项。 |
| `k8s_logs` | 只读 | 获取 Pod 或 `TYPE/NAME` 目标的有界日志快照：`container`、`tailLines`（1–5000，默认 200）、`sinceSeconds`、`timestamps`、`previous`、`allContainers`、`prefix`。输出截断时保留最近的日志行；不支持 follow 流式输出。 |
| `k8s_events` | 只读 | 按 `lastTimestamp` 排序的近期事件；`namespace` 或 `allNamespaces`，及 `warningsOnly`。 |
| `k8s_top` | 只读 | Metrics API 用量：`nodes` 或 `pods`；可选 `name`、`namespace`、`allNamespaces`、`containers`、`sortBy=cpu|memory`。需要 metrics-server。 |
| `k8s_api` | 只读 | 通过 `kubectl get --raw` 发起原始 GET：`/version`、`/readyz?verbose`、发现路径、Metrics API、CRD 子资源等。路径必须以 `/` 开头，无写操作。API 服务器代理路径和流式子资源（`proxy`、`portforward`、`exec`、`attach`）会被拒绝，避免“只读”GET 到达带副作用的集群内端点。 |
| `k8s_apply` | 写 | 通过 stdin 应用 YAML/JSON 多文档 `manifest`：`serverSide`、`fieldManager`、`forceConflicts`（仅 server-side）、`dryRun=none|client|server`。 |
| `k8s_patch` | 写 | 对单个资源应用 JSON/YAML `patch`：`type=strategic|merge|json`、`dryRun`。补丁写入私有临时文件，不放在命令行里。 |
| `k8s_delete` | 破坏性 | 必须提供明确的 `name` 删除单个对象；没有 selector、批量、逗号多类型、`all` 或 `--all` 模式。选项：`namespace`、`dryRun`、`ignoreNotFound`、`wait`。Kubernetes 垃圾回收可能级联删除被拥有者引用的从属对象（Namespace 删除其内容、Deployment 删除其 ReplicaSet/Pod、CRD 删除其自定义资源），不确定时请先用 dry-run 预览目标。 |
| `k8s_scale` | 写 | 设置 `replicas`（0–10000），支持带 scale 子资源的资源；`dryRun`。若 HPA 管理该负载，副本数可能被覆盖。 |
| `k8s_rollout` | 混合 | `action=status|history|restart|undo|pause|resume`；`revision` 用于 history/undo；`timeoutSeconds`。只读模式下仅 status/history 可用。 |
| `k8s_wait` | 只读 | `kubectl wait`，`condition` 如 `condition=Available`、`condition=Ready`；必须提供 `name` 或 `selector` 中的一个；由 `timeoutSeconds` 限制等待时间。 |
| `k8s_exec` | 需显式开启 | 非交互 `kubectl exec`，`command` 为 argv 数组，可选 `container`。无 TTY、无 stdin。只有 `allowExec` 且允许修改集群时才可用。 |

每次调用都有进程超时（由 `timeoutSeconds` 加短暂终止宽限计算）。错误信息会针对常见 kubectl 失败给出可操作提示：API 不可达、TLS、kubeconfig、上下文、RBAC、CRD 不存在、metrics-server 等。工具输出受 `maxOutputBytes` 限制（`k8s_status` 报告超过该上限时截断；`k8s_logs` 保留最新日志行）。

## 安全模型

- **Kubeconfig 留在 kubectl 一侧。** 插件只检查文件是否存在并通过 `--kubeconfig` 传给 kubectl；插件不会直接打开该文件，也不会返回其内容。页面只展示由 kubectl 选取的连接元数据（上下文、集群名、API 服务器）。工具结果也不会回显原始 kubectl 参数。
- **无 shell 命令注入面。** 直接以可执行文件 + argv 方式启动 kubectl，从不经过 shell。resource、name、namespace、container、selector、patch、manifest 均先校验。
- **调用有界。** 每次 kubectl 进程都有运行时限，stdout/stderr 按配置字节上限收集。日志保留最新行；其他模式保留开头并明确报告截断。
- **写操作与 exec 双重门禁。** `allowMutations` 可一键只读（仍允许 dry-run）；`allowExec` 单独默认关闭，且需要同时开启允许修改。`k8s_delete` 必须提供单个明确对象名，不提供 selector/批量/`all` 模式；但对带 ownerReference 的资源（Namespace、Deployment、CRD 等）删除时，Kubernetes 仍会按规则级联回收从属对象。`k8s_patch` 与 `k8s_apply` 是显式/声明式操作。
- **Kubernetes Secret 仍是数据。** 有读权限的 kubeconfig 可通过 `k8s_get` 或 `k8s_api` 读到 Secret 值；插件不会对任意 Kubernetes Secret 内容脱敏。请配合 RBAC 与只读模式使用，除非确有需要，不要让智能体读取 Secret。
- **侧栏路由只读且仅限所有者。** `/api/dsh-k8s-manager/overview`、`/contexts`、`/logs` 注册在 DSH 已认证连接上；DSH 只允许所有者连接并拒绝跨站/非所有者访问。这些路由只读取，不修改配置或集群；配置保存走 DSH 自带的设置表单。
- **无遥测、无第三方网络调用。** 请求只发往 kubeconfig 指定的 API 服务器，以及 DSH 宿主机上的本地页面路由。只有在你主动点击 kubectl 下载链接时，浏览器才会打开 Kubernetes 官方文档。

## 限制

- DSH 宿主机必须安装 `kubectl`；插件不内置 Kubernetes 客户端库，也不安装 kubectl。
- 页面不支持直接粘贴 kubeconfig **内容**；文件必须存在于 DSH 宿主机。Kubeconfig 路径和 kubectl 可执行文件都必须填写。DSH Desktop 中的 **选择文件…** 使用宿主路径桥；普通浏览器、Linux 服务器部署或远端 Host 界面，请直接填写 DSH 宿主机上的绝对路径，保存时会自动校验。
- 不支持日志 follow 流、port-forward、交互式 exec/attach、节点 drain/cordon 辅助命令、Helm/Kustomize 渲染，也不支持任意原始 API 写操作。这是 v0.2 的有意范围；常见只读操作和上表中的写操作均已覆盖。
- 事件排序与 apply 顺序遵循 kubectl 的行为。特别注意：**新建 Namespace** 和该命名空间下的资源（ConfigMap、Deployment 等）放在同一次 `k8s_apply` 中可能报 “namespace not found”；请先 apply Namespace，再 apply 其余资源。
- 节点、Deployment、Pod 三个区域默认收起，可分别展开。Deployment 与 Pod 共用同一个命名空间筛选：默认取连接配置的“默认命名空间”，没有则 `default`，再没有则第一个命名空间；“全部命名空间”放在最后。概览内部 JSON 读取有上限（节点 4 MiB、Pod/Deployment 8 MiB、命名空间 128 KiB），所有表格最多显示 250 行。超大集群可能超过这些上限；请选择命名空间或改用带 selector / JSONPath 的 `k8s_get`。
- `k8s_top` 依赖正常工作的 `metrics-server`；托管集群的准入策略可能限制 `k8s_api` 路径或 exec。
- 每个 DSH profile 同一时刻只有一个当前连接，来自其已保存的命名连接。kubeconfig 中角色变更在下次 kubectl 调用生效；上下文列表会在通过文件选择选定 kubeconfig（已填写 kubectl）、点击刷新图标、打开已保存连接的编辑弹窗或连接测试通过后刷新。
- 新链接的本地插件目录可能需要重启 DSH 才能发布新的运行时映射；干净 profile 中从 registry/tarball 安装的插件可在启动时正常加载。

## 故障排查

| 现象 | 检查项 |
| --- | --- |
| “kubectl executable not found” / “kubectl executable is not configured” | 打开 **历史配置**，用铅笔编辑对应连接（或用 **新增连接** 新建），填写或选择真正的 `kubectl` / `kubectl.exe` 路径并保存。 |
| “Kubeconfig file not found” / “Kubeconfig path is not configured” | 同样在连接编辑弹窗中填写或选择 DSH 宿主机上存在的 kubeconfig 路径；`~/` 与相对路径按用户主目录解析。 |
| “Could not read the context list” / “Not saved: fix the context list error first” | 在连接编辑弹窗中检查 kubeconfig 路径与 kubectl 可执行文件（是否存在、路径写法、可执行权限），然后刷新上下文或重试 **测试连接** / **测试并保存**。上下文列表无法读取时不会保存。 |
| API 服务器不可达 | 检查 kubeconfig 中 server 地址、VPN/网络、防火墙和集群是否运行。`k8s_status` 会分别报告服务器地址与服务端版本。 |
| “Forbidden” / RBAC | kubeconfig 身份权限不足；检查 Role/RoleBinding 或 ClusterRole/ClusterRoleBinding。 |
| 上下文不存在 | 在下拉框中改选已有上下文并刷新上下文列表；kubeconfig 的 `current-context` 可作为默认值自动选中。 |
| `k8s_top` 提示 Metrics API 不可用 | 安装/修复 `metrics-server`；其他工具不依赖它。 |
| `k8s_exec` 提示已禁用 | 打开 **允许 k8s_exec** 与 **允许修改集群** 并保存。 |
| 写操作提示只读模式 | 打开 **允许修改集群**；只读模式下仍可使用 dry-run。 |
| 设置区提示不可用 | 插件/界面尚未在当前窗口激活。在插件页启用后重新打开页面；本地链接安装可能需要重启 DSH。 |
| 本地安装后设置没有出现 | DSH 可能需要重启以重新组合 profile；重启后重新打开侧栏入口。 |

## 开发

```sh
npm install --ignore-scripts
npm test                  # 单元测试 + 客户端模块测试，不需要集群
npm run check:package     # 清单、元数据、本地路径扫描、实际 npm 包文件清单

# 实时集成测试：会创建并删除自己的测试命名空间
K8S_TEST_KUBECONFIG=/path/to/kubeconfig K8S_TEST_KUBECTL=/path/to/kubectl.exe npm run test:integration
```

集成测试默认镜像为 `busybox:1.36`，可通过 `K8S_TEST_IMAGE` 覆盖；设置 `K8S_TEST_METRICS=1` 可额外验证 `k8s_top`。请勿对生产集群运行集成测试：它会在临时命名空间内创建和删除 Deployment 等资源。

### 目录

| 文件 | 作用 |
| --- | --- |
| [`index.js`](index.js) | Host 入口：导出 `Config`、`name`、`inject`、`apply`；注册工具、设置展示策略与页面路由 |
| [`src/config.js`](src/config.js) | 实时 Schemastery Config（全部 volatile）与配置规范化 |
| [`src/kubectl.js`](src/kubectl.js) | kubectl 查找、kubeconfig 选择、有界执行、输出格式化 |
| [`src/tools.js`](src/tools.js) | 14 个面向模型的工具定义与命令构造 |
| [`src/cluster.js`](src/cluster.js) | 连接诊断、状态报告、概览归约、页面日志读取 |
| [`src/routes.js`](src/routes.js) | `/api/dsh-k8s-manager/` 下三个只读同源路由 |
| [`src/validate.js`](src/validate.js) | 参数校验与 Kubernetes 名称规则 |
| [`src/errors.js`](src/errors.js) | 错误类型与常见 kubectl 失败提示 |
| [`client.js`](client.js) | 浏览器模块：侧栏入口、K8s 管理器页面、设置表单、日志面板 |
| [`locale/en.json`](locale/en.json)、[`locale/zh.json`](locale/zh.json) | 插件管理器元数据（标题/描述） |
| [`docs/PUBLISHING.md`](docs/PUBLISHING.md) | 发布与插件市场提交清单 |

## 兼容性与版本

`engines.dsh` 为 `>=0.3.0-rc.3`：接受 DSH 0.3.0-rc.3 及后续版本，不再局限于 0.3 系列。本版本在 DSH `0.3.0-rc.3` 的 Web/Desktop 上验证。Host 端仅依赖 Node 内置模块，并把 `@deepseek-ai/schemastery` 声明为 peer（由 DSH 运行时提供）；浏览器端使用 DSH 提供的 `react`，不导入 DSH 客户端 UI 包。无需构建步骤。

## 许可证

[MIT](LICENSE)。本插件是独立社区插件，不是 Kubernetes 或 DeepSeek 官方产品。Kubernetes 与 kubectl 是其各自所有者的商标。
