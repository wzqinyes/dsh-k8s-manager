/**
 * dsh-k8s-manager browser half.
 *
 * A classic client module for the DSH Web shell. It adds the Kubernetes entry
 * to the sidebar and a configuration + live overview page. Configuration is
 * saved through DSH's own volatile settings form; all cluster reads go through
 * the read-only Host routes under /api/dsh-k8s-manager/.
 */
window.__ModuleLoader__.load({
  id: 'dsh-k8s-manager',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'k8s-manager'
    const PANEL_ID = 'k8s-manager'
    const CONFIG_NAMESPACE = 'dsh-k8s-manager'
    const KUBECTL_DOWNLOAD_URL = 'https://kubernetes.io/docs/tasks/tools/'
    const ROUTES = {
      overview: '/api/dsh-k8s-manager/overview',
      contexts: '/api/dsh-k8s-manager/contexts',
      logs: '/api/dsh-k8s-manager/logs',
    }
    const TOOL_NAMES = [
      'k8s_status', 'k8s_get', 'k8s_describe', 'k8s_logs', 'k8s_events', 'k8s_top', 'k8s_api',
      'k8s_apply', 'k8s_patch', 'k8s_delete', 'k8s_scale', 'k8s_rollout', 'k8s_wait', 'k8s_exec',
    ]

    const en = {
      panel: 'K8s Manager',
      title: 'K8s Manager',
      eyebrow: 'Kubernetes workspace',
      subtitle: 'Inspect the connected cluster and configure kubectl access. In a chat, ask DSH to operate the cluster with the k8s_* tools; this page is the connection and overview surface.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      updatedAt: 'Updated {time}',
      statusConnected: 'Connected',
      statusDisconnected: 'Not connected',
      statusChecking: 'Checking connection…',
      statusUnavailable: 'Unavailable',
      context: 'Context',
      cluster: 'Cluster',
      apiServer: 'API server',
      serverVersion: 'Server version',
      nodesFact: 'Nodes',
      lastChecked: 'Checked {time}',
      connectionSettings: 'Connection settings',
      collapseSettings: 'Collapse connection settings',
      expandSettings: 'Expand connection settings',
      collapseDetails: 'Collapse connection details',
      expandDetails: 'Expand connection details',
      collapseSection: 'Collapse {section}',
      expandSection: 'Expand {section}',
      connectionSettingsHint: 'The current connection is shown below in read-only form. Use New connection to add one, or History to load, edit, or delete a saved connection. Each connection keeps its own kubeconfig, context, kubectl executable, namespace, switches, and limits. A successful connection test saves automatically; the last saved connection is loaded on startup. Kubeconfig files stay on the DSH host and are never opened or uploaded.',
      loadingSettings: 'Loading settings…',
      settingsUnavailable: 'The configuration form is not available in this window. Make sure the plugin is enabled, then reopen the K8s Manager page.',
      settingsReadOnly: 'Settings are read-only in this window.',
      connectionNameLabel: 'Connection name',
      connectionNameHelp: 'Shown in History. Each connection needs a unique name.',
      connectionNamePlaceholder: 'e.g. Development cluster',
      currentConnection: 'Current connection',
      currentConnectionEmpty: 'No connection is loaded. Use New connection to create one, or load an existing one from History.',
      newConnection: 'New connection',
      editConnection: 'Edit connection',
      newConnectionSubtitle: 'Fill in the connection settings. A successful test saves and loads the connection.',
      editConnectionSubtitle: 'Update this connection. A successful test saves the changes.',
      closeEditor: 'Close connection editor',
      showInSidebar: 'Show in sidebar',
      showInSidebarHint: 'Show the K8s Manager entry in the sidebar. You can turn it back on from the plugin details page.',
      sidebarVisibilitySaveFailed: 'Could not update the sidebar setting. Try again.',
      contextAutoValue: 'kubeconfig current-context',
      valueOn: 'On',
      valueOff: 'Off',
      kubeconfigLabel: 'Kubeconfig path',
      kubeconfigHelp: 'Enter the kubeconfig path on the DSH host, or use Choose file to pick one in DSH Desktop. Selecting a file reads its contexts when this connection’s kubectl executable is set; after typing a path, use the refresh icon or Test connection.',
      kubeconfigPlaceholder: 'Full path to a kubeconfig file',
      historyHint: 'Removing a connection only forgets its saved settings. The kubeconfig file on disk is not deleted.',
      historyPopoverHint: 'Click to load this connection.',
      historyLoadHint: 'Load this connection',
      historyLoadLabel: 'Load connection: {name}',
      historyEditHint: 'Edit this connection',
      historyEditLabel: 'Edit connection: {name}',
      historyDelete: 'Remove',
      historyDeleteLabel: 'Remove connection: {name}',
      historyListLabel: 'Saved connections',
      historyEntry: 'History',
      historyEmpty: 'No saved connections yet.',
      historyContext: 'Context',
      historyNamespace: 'Default namespace',
      historyCurrent: 'Current',
      historyDeleteConfirmTitle: 'Remove this connection?',
      historyDeleteConfirmBody: 'This removes the connection and forgets its saved settings. The kubeconfig file on disk is not deleted.',
      historyDeleteActiveWarning: 'This is the current connection. After removal, the current settings will be cleared; other saved connections are not affected.',
      historyDeletedActive: 'Removed the current connection: {name}. Current settings were cleared.',
      cancel: 'Cancel',
      historyDeleting: 'Removing…',
      historyDeleted: 'Removed connection: {name}. The file on disk is untouched.',
      historyDeleteFailed: 'Could not remove the connection: {message}',
      historyDeleteConflict: 'Could not remove the connection because settings changed elsewhere. The latest values were loaded.',
      contextLabel: 'Context',
      contextHelp: 'Which kubeconfig context to use for kubectl calls. The kubeconfig current-context is selected by default. Selecting a file automatically reads its contexts when this connection’s kubectl executable is set; after typing a path, use the refresh icon or Test connection. This only affects this plugin, not the kubeconfig file.',
      contextRefresh: 'Refresh contexts',
      contextSelectPlaceholder: 'Select a context',
      contextUnset: 'Not set',
      contextsError: 'Could not read the context list. Check the kubeconfig and kubectl settings.',
      saveBlockedContexts: 'Not saved: fix the context list error first.',
      kubectlLabel: 'kubectl executable',
      kubectlHelp: 'Full path to the kubectl executable for this connection on the DSH host (kubectl.exe on Windows; kubectl on Linux and macOS), or use Choose file to pick it in DSH Desktop. A bare command name is not resolved through PATH.',
      filePickerUnavailable: 'File selection is not available in this window. Enter the path directly instead.',
      pickFile: 'Choose file…',
      pickKubeconfigFile: 'Choose a kubeconfig file',
      pickKubectlFile: 'Choose the kubectl executable',
      pathPickerNote: 'No host file picker is available in this window. Enter the kubeconfig and kubectl paths on the DSH host directly — they are validated when you save.',
      fieldHelp: 'Show explanation for {field}',
      requiredField: 'Required',
      validationKubectl: 'Enter or choose the kubectl executable path before saving.',
      validationConnectionNameRequired: 'Enter a connection name.',
      validationConnectionNameDuplicate: 'A connection with this name already exists.',
      validationConnectionNameInvalid: 'Connection name must be at most 64 characters and cannot contain line breaks.',
      kubectlDownloadPrefix: 'Official kubectl download and install: ',
      kubectlPlaceholder: 'Full path to the kubectl executable',
      namespaceLabel: 'Default namespace',
      namespaceHelp: 'Used when a namespaced tool call omits its namespace. Leave empty to inherit the kubeconfig default.',
      namespacePlaceholder: 'kubeconfig default',
      allowMutations: 'Allow cluster changes',
      allowMutationsHelp: 'Enables apply, patch, delete, scale, rollout, and exec. Turn off for read-only mode; dry runs still work.',
      allowExec: 'Allow k8s_exec',
      allowExecHelp: 'Lets the agent run non-interactive commands inside pod containers. Disabled by default, and still requires cluster changes to be allowed.',
      limits: 'Limits',
      timeoutLabel: 'Timeout (seconds)',
      timeoutHelp: '5–300 seconds for one kubectl operation.',
      maxOutputLabel: 'Max output (bytes)',
      maxOutputHelp: '4096–262144 bytes of output returned by one tool call.',
      saveAndTest: 'Test & save',
      testConnection: 'Test connection',
      saving: 'Saving…',
      testingConnection: 'Testing connection…',
      saved: 'Saved',
      savedClosing: 'Saved. Closing in 3 seconds…',
      reset: 'Reset',
      unsaved: 'Unsaved changes',
      saveConflict: 'Settings changed elsewhere or the write was refused. The latest values were loaded; review the draft and try again.',
      saveFailed: 'Could not save settings: {message}',
      refreshFailed: 'Could not load cluster state: {message}',
      pageForbidden: 'This page is available only to the owner of this DSH session. Shared viewers cannot read cluster data through it.',
      validationTimeout: 'Timeout must be a whole number from 5 to 300 seconds.',
      validationMaxOutput: 'Max output must be a whole number from 4096 to 262144 bytes.',
      validationNamespace: 'Default namespace must be a lowercase Kubernetes namespace name (at most 63 characters), or empty.',
      validationContext: 'Context must not contain newlines and must be at most 253 characters.',
      nodesReady: 'Nodes ready',
      podsRunning: 'Pods ready',
      deploymentsReady: 'Deployments ready',
      namespaces: 'Namespaces',
      nodes: 'Nodes',
      deployments: 'Deployments',
      pods: 'Pods',
      namespaceFilter: 'Namespace',
      allNamespaces: 'All namespaces',
      colNode: 'Node',
      colStatus: 'Status',
      colRoles: 'Roles',
      colVersion: 'Version',
      colIP: 'Internal IP',
      colDeployment: 'Deployment',
      colNamespace: 'Namespace',
      colReady: 'Ready',
      colState: 'State',
      colPod: 'Pod',
      colRestarts: 'Restarts',
      colLogs: 'Logs',
      noNodes: 'No nodes reported.',
      noDeployments: 'No deployments in this view.',
      noPods: 'No pods in this view.',
      rowsTruncated: 'Showing the first 250 rows.',
      sectionError: 'Could not read {section}: {message}',
      unknownError: 'Unexpected error.',
      logs: 'Logs',
      logsTitle: 'Logs · {namespace}/{pod}',
      logsContainer: 'Container',
      logsTail: 'Tail lines',
      logsReload: 'Reload',
      logsLoading: 'Loading logs…',
      logsEmpty: 'No log output.',
      logsError: 'Could not load logs: {message}',
      logsTruncated: 'Output was truncated to the most recent lines.',
      close: 'Close',
      nodesReadyHint: 'Ready nodes over total nodes',
      podsRunningHint: 'All containers ready over all Pods in this view',
      deploymentsReadyHint: 'Ready or intentionally scaled to zero, over all Deployments in this view',
      namespacesHint: 'Visible in the cluster',
      phaseRunning: 'Running',
      phasePending: 'Pending',
      phaseFailed: 'Failed',
      phaseSucceeded: 'Succeeded',
      phaseUnknown: 'Unknown',
      stateReady: 'Ready',
      stateDegraded: 'Degraded',
      stateUnavailable: 'Unavailable',
      stateScaledDown: 'Scaled down',
      nodeReady: 'Ready',
      nodeNotReady: 'NotReady',
      footer: 'DSH can use these k8s_* agent tools in chat: k8s_status, k8s_get, k8s_describe, k8s_logs, k8s_events, k8s_top, k8s_api, k8s_apply, k8s_patch, k8s_delete, k8s_scale, k8s_rollout, k8s_wait, k8s_exec. Mutating tools honor the switches above. Destructive calls should only be made at your explicit request; turn off cluster changes when you want the agent to stay read-only.',
      reading: 'Reading cluster data…',
      previous: 'Previous',
      noConnectionHint: 'Enter or choose a kubeconfig path above and save.',
      validationKubeconfig: 'Enter or choose a kubeconfig path before saving.',
      fixKubectlHint: 'Enter or choose the kubectl executable above and save & test.',
      viewNeedsConnection: 'Connect to the cluster to view this data.',
    }

    const zh = {
      panel: 'K8s 管理器',
      title: 'K8s 管理器',
      eyebrow: 'Kubernetes 工作台',
      subtitle: '查看当前集群并配置 kubectl 访问。在对话中直接让 DSH 使用 k8s_* 工具操作集群；本页面负责连接配置与按需刷新的集群概览。',
      refresh: '刷新',
      refreshing: '正在刷新…',
      updatedAt: '更新于 {time}',
      statusConnected: '已连接',
      statusDisconnected: '未连接',
      statusChecking: '正在检查连接…',
      statusUnavailable: '不可用',
      context: '上下文',
      cluster: '集群',
      apiServer: 'API 服务器',
      serverVersion: '服务端版本',
      nodesFact: '节点',
      lastChecked: '检查于 {time}',
      connectionSettings: '连接设置',
      collapseSettings: '收起连接设置',
      expandSettings: '展开连接设置',
      collapseDetails: '收起连接详情',
      expandDetails: '展开连接详情',
      collapseSection: '收起{section}',
      expandSection: '展开{section}',
      connectionSettingsHint: '这里只读显示当前连接。点击“新增连接”添加连接，点击“历史配置”可载入、编辑或删除已保存的连接。每个连接分别保存 kubeconfig、上下文、kubectl 可执行文件、命名空间、开关和限制；测试通过后自动保存。启动时使用最后一次保存的连接。kubeconfig 文件始终留在 DSH 宿主机上；插件不会打开或上传该文件。',
      loadingSettings: '正在加载设置…',
      settingsUnavailable: '当前窗口无法使用配置表单。请确认插件已启用，然后重新打开 K8s 管理器页面。',
      settingsReadOnly: '当前窗口的设置是只读的。',
      connectionNameLabel: '连接名称',
      connectionNameHelp: '用于在“历史配置”中识别这个连接，不能与已有连接重名。',
      connectionNamePlaceholder: '例如：开发集群',
      currentConnection: '当前连接',
      currentConnectionEmpty: '当前没有载入连接。点击“新增连接”创建，或从“历史配置”载入已有连接。',
      newConnection: '新增连接',
      editConnection: '编辑连接',
      newConnectionSubtitle: '填写连接配置，测试通过后会自动保存并载入该连接。',
      editConnectionSubtitle: '修改这个连接的配置，测试通过后自动保存。',
      closeEditor: '关闭连接编辑窗口',
      showInSidebar: '在侧边栏显示',
      showInSidebarHint: '在侧边栏显示 K8s 管理器入口；关闭后可随时在插件详情页重新开启。',
      sidebarVisibilitySaveFailed: '无法更新侧边栏显示设置，请重试。',
      contextAutoValue: 'kubeconfig 当前上下文',
      valueOn: '开启',
      valueOff: '关闭',
      kubeconfigLabel: 'Kubeconfig 路径',
      kubeconfigHelp: '填写 DSH 宿主机上的 kubeconfig 路径；在 DSH Desktop 中也可以点击“选择文件…”选取。已填写本连接的 kubectl 可执行文件时，选择文件会自动读取对应上下文；手动填写路径后，请点击刷新图标或“测试连接”。',
      kubeconfigPlaceholder: 'kubeconfig 文件的完整路径',
      historyHint: '删除连接只会移除该连接保存的设置，不会删除磁盘上的 kubeconfig 文件。',
      historyPopoverHint: '点击载入该配置',
      historyLoadHint: '载入该连接',
      historyLoadLabel: '载入连接：{name}',
      historyEditHint: '编辑该连接配置',
      historyEditLabel: '编辑连接：{name}',
      historyDelete: '删除',
      historyDeleteLabel: '删除连接：{name}',
      historyListLabel: '已保存的连接',
      historyEntry: '历史配置',
      historyEmpty: '还没有已保存的连接。',
      historyContext: '上下文',
      historyNamespace: '默认命名空间',
      historyCurrent: '当前',
      historyDeleteConfirmTitle: '删除这个连接？',
      historyDeleteConfirmBody: '这会移除该连接并忘记它保存的设置；磁盘上的 kubeconfig 文件不会被删除。',
      historyDeleteActiveWarning: '这是当前连接。删除后，当前设置会被清空并恢复默认；其他已保存的连接不受影响。',
      historyDeletedActive: '已删除当前连接：{name}。当前设置已清空。',
      cancel: '取消',
      historyDeleting: '正在删除…',
      historyDeleted: '已删除连接：{name}。磁盘上的文件未受影响。',
      historyDeleteFailed: '删除连接失败：{message}',
      historyDeleteConflict: '设置已在其他地方被修改，未能删除该连接；已加载最新值。',
      contextLabel: '上下文（Context）',
      contextHelp: '选择本插件调用 kubectl 时使用的 kubeconfig Context；默认选中 kubeconfig 当前上下文。已填写本连接的 kubectl 可执行文件时，选择文件会自动读取对应上下文；手动填写路径后，请点击刷新图标或“测试连接”。只会影响本插件，不会修改 kubeconfig 文件。',
      contextRefresh: '刷新上下文',
      contextSelectPlaceholder: '选择 Context',
      contextUnset: '未指定',
      contextsError: '无法读取上下文列表，请检查 Kubeconfig 和 kubectl 配置。',
      saveBlockedContexts: '未保存：请先处理上下文列表错误。',
      kubectlLabel: 'kubectl 可执行文件',
      kubectlHelp: '填写本连接使用的 kubectl 可执行文件在 DSH 宿主机上的完整路径（Windows 通常为 kubectl.exe；Linux 和 macOS 为 kubectl），在 DSH Desktop 中也可以点击“选择文件…”选取。不会通过 PATH 解析裸命令名。',
      filePickerUnavailable: '当前窗口无法使用文件选择器，请直接填写路径。',
      pickFile: '选择文件…',
      pickKubeconfigFile: '选择 kubeconfig 文件',
      pickKubectlFile: '选择 kubectl 可执行文件',
      pathPickerNote: '当前窗口未连接宿主文件选择器，请直接填写 DSH 宿主机上的 kubeconfig 和 kubectl 路径；保存时会自动校验。',
      fieldHelp: '显示“{field}”说明',
      requiredField: '必填',
      validationKubectl: '保存前请填写或选择 kubectl 可执行文件。',
      validationConnectionNameRequired: '请填写连接名称。',
      validationConnectionNameDuplicate: '连接名称已存在，请换一个。',
      validationConnectionNameInvalid: '连接名称最多 64 个字符，且不能包含换行。',
      kubectlDownloadPrefix: 'kubectl 官方下载与安装：',
      kubectlPlaceholder: 'kubectl 可执行文件的完整路径',
      namespaceLabel: '默认命名空间',
      namespaceHelp: '当带命名空间的工具调用未指定 namespace 时使用。留空则沿用 kubeconfig 的默认命名空间。',
      namespacePlaceholder: 'kubeconfig 默认值',
      allowMutations: '允许修改集群',
      allowMutationsHelp: '允许 apply、patch、delete、scale、rollout 与 exec。关闭后进入只读模式，dry-run 仍然可用。',
      allowExec: '允许 k8s_exec',
      allowExecHelp: '允许智能体在 Pod 容器内运行非交互命令。默认关闭，且仍要求允许修改集群。',
      limits: '限制',
      timeoutLabel: '超时（秒）',
      timeoutHelp: '单次 kubectl 操作最长 5–300 秒。',
      maxOutputLabel: '最大输出（字节）',
      maxOutputHelp: '单次工具调用返回的输出上限为 4096–262144 字节。',
      saveAndTest: '测试并保存',
      testConnection: '测试连接',
      saving: '正在保存…',
      testingConnection: '正在测试连接…',
      saved: '已保存',
      savedClosing: '已保存，3 秒后关闭窗口…',
      reset: '重置',
      unsaved: '有未保存的更改',
      saveConflict: '设置已在其他地方被修改，或本次写入被拒绝；已加载最新值，请检查草稿后重试。',
      saveFailed: '保存设置失败：{message}',
      refreshFailed: '无法加载集群状态：{message}',
      pageForbidden: '此页面仅对当前 DSH 会话的所有者开放；共享查看者无法通过它读取集群数据。',
      validationTimeout: '超时必须是 5 到 300 之间的整数秒。',
      validationMaxOutput: '最大输出必须是 4096 到 262144 之间的整数（字节）。',
      validationNamespace: '默认命名空间必须是合法的小写 Kubernetes 命名空间（最多 63 个字符），或留空。',
      validationContext: '上下文不能包含换行，且最多 253 个字符。',
      nodesReady: '就绪节点',
      podsRunning: '就绪 Pod',
      deploymentsReady: '就绪的 Deployment',
      namespaces: '命名空间',
      nodes: '节点',
      deployments: 'Deployment',
      pods: 'Pod',
      namespaceFilter: '命名空间',
      allNamespaces: '全部命名空间',
      colNode: '节点',
      colStatus: '状态',
      colRoles: '角色',
      colVersion: '版本',
      colIP: '内部 IP',
      colDeployment: 'Deployment',
      colNamespace: '命名空间',
      colReady: '就绪',
      colState: '状态',
      colPod: 'Pod',
      colRestarts: '重启',
      colLogs: '日志',
      noNodes: '没有节点数据。',
      noDeployments: '当前视图没有 Deployment。',
      noPods: '当前视图没有 Pod。',
      rowsTruncated: '仅显示前 250 行。',
      sectionError: '读取{section}失败：{message}',
      unknownError: '发生未知错误。',
      logs: '日志',
      logsTitle: '日志 · {namespace}/{pod}',
      logsContainer: '容器',
      logsTail: '末尾行数',
      logsReload: '重新加载',
      logsLoading: '正在加载日志…',
      logsEmpty: '没有日志输出。',
      logsError: '加载日志失败：{message}',
      logsTruncated: '输出已截断，仅保留最近的日志行。',
      close: '关闭',
      nodesReadyHint: '就绪节点 / 全部节点',
      podsRunningHint: '所有容器均就绪 / 当前视图全部 Pod',
      deploymentsReadyHint: '就绪或有意缩容到 0 / 当前视图全部 Deployment',
      namespacesHint: '集群中可见的命名空间',
      phaseRunning: '运行中',
      phasePending: '等待中',
      phaseFailed: '失败',
      phaseSucceeded: '已完成',
      phaseUnknown: '未知',
      stateReady: '就绪',
      stateDegraded: '降级',
      stateUnavailable: '不可用',
      stateScaledDown: '已缩容',
      nodeReady: '就绪',
      nodeNotReady: '未就绪',
      footer: '在对话中，DSH 可以使用这些 k8s_* 工具：k8s_status、k8s_get、k8s_describe、k8s_logs、k8s_events、k8s_top、k8s_api、k8s_apply、k8s_patch、k8s_delete、k8s_scale、k8s_rollout、k8s_wait、k8s_exec。修改类工具受上方开关约束。删除等破坏性操作应仅在你明确要求时执行；如果希望智能体保持只读，请关闭“允许修改集群”。',
      reading: '正在读取集群数据…',
      previous: '上一个',
      noConnectionHint: '请在上方填写或选择 kubeconfig 路径并保存。',
      validationKubeconfig: '保存前请填写或选择 kubeconfig 路径。',
      fixKubectlHint: '请在上方填写或选择 kubectl 可执行文件后保存并测试。',
      viewNeedsConnection: '连接到集群后才能查看这些数据。',
    }

    function SidebarIcon({ size = 24 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        'aria-hidden': true, style: { display: 'block' },
      },
      h('path', {
        d: 'M12 2.7 20.1 7.4v9.2L12 21.3 3.9 16.6V7.4Z',
        stroke: 'currentColor', strokeWidth: 1.55, strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M12 8.1 8.2 14.1M12 8.1l3.8 6M8.5 14.2h7',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round',
      }),
      h('circle', { cx: 12, cy: 7.7, r: 1.65, fill: 'currentColor' }),
      h('circle', { cx: 8.1, cy: 14.7, r: 1.65, fill: 'currentColor' }),
      h('circle', { cx: 15.9, cy: 14.7, r: 1.65, fill: 'currentColor' }))
    }

    const css = `
.dsh-k8s-page{height:100%;overflow-y:auto;box-sizing:border-box;background:radial-gradient(1100px 460px at 88% -12%,var(--dsw-alias-bg-layer-2),transparent 72%),var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.55}
.dsh-k8s-page *{box-sizing:border-box}
.dsh-k8s-shell{display:flex;flex-direction:column;gap:18px;max-width:1160px;min-height:100%;margin:0 auto;padding:32px clamp(20px,4vw,52px) 56px}
html[data-platform='darwin'] .dsh-k8s-shell{padding-top:calc(32px + var(--dsh-frame-top-clearance,0px))}
.dsh-k8s-header{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;flex-wrap:wrap}
.dsh-k8s-header-tools{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex:none;max-width:100%;margin-left:auto}
.dsh-k8s-brand{display:flex;align-items:flex-start;gap:14px;min-width:0}
.dsh-k8s-brand-mark{display:flex;align-items:center;justify-content:center;flex:none;width:48px;height:48px;border-radius:14px;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);box-shadow:0 14px 30px -18px var(--dsw-alias-brand-primary)}
.dsh-k8s-brand-copy{min-width:0}
.dsh-k8s-eyebrow{margin-bottom:3px;color:var(--dsw-alias-brand-primary);font-size:10.5px;font-weight:600;letter-spacing:.14em;line-height:1.4;text-transform:uppercase}
.dsh-k8s-title{margin:0;font-size:24px;line-height:32px;font-weight:600;letter-spacing:-.02em}
.dsh-k8s-subtitle{max-width:740px;margin:5px 0 0;color:var(--dsw-alias-label-secondary);font-size:13.5px;line-height:1.55}
.dsh-k8s-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 15px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:500;line-height:1;cursor:pointer;transition:background-color .15s ease,border-color .15s ease,transform .15s ease,opacity .15s ease}
.dsh-k8s-btn:hover:not(:disabled){background:var(--dsw-alias-bg-overlay)}
.dsh-k8s-btn:active:not(:disabled){transform:translateY(1px)}
.dsh-k8s-btn:disabled{opacity:.55;cursor:default}
.dsh-k8s-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);box-shadow:0 10px 24px -16px var(--dsw-alias-brand-primary)}
.dsh-k8s-btn-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);opacity:.9}
.dsh-k8s-btn-sm{height:28px;padding:0 10px;border-radius:8px;font-size:12px}
.dsh-k8s-link-btn{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 4px;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.dsh-k8s-link-btn:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:16px;padding:20px 22px;box-shadow:0 1px 2px var(--dsw-alias-border-l1),0 18px 44px -36px var(--dsw-alias-label-primary)}
.dsh-k8s-settings-card{border-color:var(--dsw-alias-border-l2);background:linear-gradient(180deg,var(--dsw-alias-bg-layer-2),var(--dsw-alias-bg-layer-1) 128px)}
.dsh-k8s-status-card{position:relative;background:linear-gradient(135deg,var(--dsw-alias-bg-layer-1),var(--dsw-alias-bg-layer-2))}
.dsh-k8s-status-card[data-tone='error']{border-left:3px solid var(--dsw-alias-state-error-primary)}
.dsh-k8s-status-card[data-tone='warn']{border-left:3px solid var(--dsw-alias-state-warn-primary)}
.dsh-k8s-status-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-status-label{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap}
.dsh-k8s-status-title{min-width:0;overflow-wrap:anywhere;font-size:17px;font-weight:600;line-height:1.3;letter-spacing:-.01em}
.dsh-k8s-status-side{display:flex;align-items:center;gap:8px;margin-left:auto;flex:none}
.dsh-k8s-status-time{padding:2px 8px;border-radius:999px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-secondary);font-size:11.5px;white-space:nowrap}
.dsh-k8s-status-time:empty{display:none}
.dsh-k8s-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500;line-height:1.6;white-space:nowrap}
.dsh-k8s-pill[data-tone='success'] .dsh-k8s-dot{background:var(--dsw-alias-state-success-primary)}
.dsh-k8s-pill[data-tone='warn'] .dsh-k8s-dot{background:var(--dsw-alias-state-warn-primary)}
.dsh-k8s-pill[data-tone='error'] .dsh-k8s-dot{background:var(--dsw-alias-state-error-primary)}
.dsh-k8s-pill[data-tone='idle'] .dsh-k8s-dot{background:var(--dsw-alias-state-idle-primary)}
.dsh-k8s-dot{display:inline-block;flex:none;width:6px;height:6px;border-radius:50%;background:currentColor}
.dsh-k8s-facts{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin:16px 0 0;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-k8s-fact{min-width:0}
.dsh-k8s-fact dt{color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.4}
.dsh-k8s-fact dd{margin:3px 0 0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;line-height:1.45}
.dsh-k8s-fact dd[data-truncated='true']{cursor:help}
.dsh-k8s-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:12.5px}
.dsh-k8s-alert{margin-top:12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.dsh-k8s-alert[data-tone='error']{border-left:3px solid var(--dsw-alias-state-error-primary)}
.dsh-k8s-alert[data-tone='warn']{border-left:3px solid var(--dsw-alias-state-warn-primary)}
.dsh-k8s-alert[data-tone='info']{border-left:3px solid var(--dsw-alias-border-l2)}
.dsh-k8s-alert-title{font-weight:600}
.dsh-k8s-alert + .dsh-k8s-alert{margin-top:8px}
.dsh-k8s-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.dsh-k8s-summary-card{position:relative;min-width:0;overflow:hidden;padding:18px 20px;transition:border-color .15s ease}
.dsh-k8s-summary-card::before{content:'';position:absolute;left:20px;right:20px;top:0;height:3px;border-radius:0 0 999px 999px;background:var(--dsw-alias-brand-primary);opacity:.55}
.dsh-k8s-summary-card:hover{border-color:var(--dsw-alias-border-l2)}
.dsh-k8s-summary-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4}
.dsh-k8s-summary-value{margin-top:6px;font-size:30px;font-weight:600;line-height:1.15;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.dsh-k8s-summary-note{margin-top:6px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.45}
.dsh-k8s-settings-card[data-open='false']{padding-top:14px;padding-bottom:14px}
.dsh-k8s-settings-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-settings-toggle,.dsh-k8s-status-toggle,.dsh-k8s-section-toggle{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;flex:none;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color .12s ease,border-color .12s ease,color .12s ease}
.dsh-k8s-settings-toggle:hover,.dsh-k8s-status-toggle:hover,.dsh-k8s-section-toggle:hover{background:var(--dsw-alias-bg-overlay);border-color:var(--dsw-alias-label-secondary);color:var(--dsw-alias-label-primary)}
.dsh-k8s-settings-toggle svg,.dsh-k8s-status-toggle svg,.dsh-k8s-section-toggle svg{display:block;transition:transform .15s ease}
.dsh-k8s-settings-toggle[aria-expanded='true'] svg,.dsh-k8s-status-toggle[aria-expanded='true'] svg,.dsh-k8s-section-toggle[aria-expanded='true'] svg{transform:rotate(180deg)}
.dsh-k8s-settings-body[hidden],.dsh-k8s-status-details[hidden],.dsh-k8s-section-body[hidden]{display:none}
.dsh-k8s-settings-content{display:flex;flex-direction:column;gap:12px;margin-top:14px;min-width:0}
.dsh-k8s-settings-notice{margin:0}
.dsh-k8s-current-card{padding:16px 18px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.dsh-k8s-current-head{display:flex;align-items:baseline;gap:9px;flex-wrap:wrap;margin-bottom:13px;padding-bottom:12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.dsh-k8s-current-kicker{color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:500;line-height:1.5}
.dsh-k8s-current-name{color:var(--dsw-alias-label-primary);font-size:16px;font-weight:600;line-height:1.35;overflow-wrap:anywhere}
.dsh-k8s-current-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 22px;margin:0}
.dsh-k8s-current-item{min-width:0}
.dsh-k8s-current-wide{grid-column:1/-1}
.dsh-k8s-current-item dt{margin:0 0 3px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4}
.dsh-k8s-current-item dd{margin:0;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55;overflow-wrap:anywhere}
.dsh-k8s-section-title{margin:0;font-size:15px;font-weight:600;line-height:1.4}
.dsh-k8s-toolbar .dsh-k8s-section-title::before,.dsh-k8s-settings-head .dsh-k8s-section-title::before,.dsh-k8s-status-title::before{content:'';display:inline-block;width:3px;height:14px;margin-right:8px;border-radius:999px;background:var(--dsw-alias-brand-primary);vertical-align:-2px}
.dsh-k8s-section-subtitle{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}
.dsh-k8s-form{display:flex;flex-direction:column;gap:18px;margin-top:18px}
.dsh-k8s-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px}
.dsh-k8s-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.dsh-k8s-field-wide{grid-column:1/-1}
.dsh-k8s-label{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500}
.dsh-k8s-label-row{display:flex;align-items:center;gap:6px;min-width:0;flex-wrap:wrap}
.dsh-k8s-label-extra{display:inline-flex;align-items:center;flex:none}
.dsh-k8s-refresh-btn{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);opacity:.8;cursor:pointer;transition:background-color .12s ease,color .12s ease,opacity .12s ease}
.dsh-k8s-refresh-btn:hover:not(:disabled){background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-brand-primary);opacity:1}
.dsh-k8s-refresh-btn:disabled{opacity:.4;cursor:not-allowed}
.dsh-k8s-refresh-btn svg{display:block}
.dsh-k8s-refresh-btn[data-loading='true'] svg{animation:dsh-k8s-spin .8s linear infinite}
.dsh-k8s-history-anchor{position:relative}
.dsh-k8s-history-menu{display:inline-flex;align-items:center;flex:none}
.dsh-k8s-label-btn{display:inline-flex;align-items:center;gap:5px;flex:none;padding:3px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;font-weight:500;line-height:1.4;cursor:pointer;white-space:nowrap;transition:background-color .12s ease,border-color .12s ease,color .12s ease}
.dsh-k8s-label-btn:hover:not(:disabled){background:var(--dsw-alias-bg-overlay);border-color:var(--dsw-alias-label-secondary)}
.dsh-k8s-label-btn:disabled{opacity:.5;cursor:not-allowed}
.dsh-k8s-label-btn svg{display:block;color:var(--dsw-alias-label-secondary)}
.dsh-k8s-history-trigger{position:relative;z-index:41}
.dsh-k8s-history-trigger[aria-expanded='true']{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-overlay)}
.dsh-k8s-history-trigger[aria-expanded='true'] svg{color:var(--dsw-alias-brand-primary)}
.dsh-k8s-history-backdrop{position:fixed;inset:0;z-index:39;background:transparent}
.dsh-k8s-history-popover{position:absolute;top:calc(100% + 8px);left:0;z-index:42;width:min(480px,calc(100vw - 56px));max-height:min(420px,60vh);overflow-y:auto;padding:10px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 20px 48px -26px var(--dsw-alias-label-primary)}
.dsh-k8s-history-popover .dsh-k8s-kubeconfig-list{max-height:none;margin-top:0;overflow:visible;padding-right:0}
.dsh-k8s-history-popover-note{margin:2px 2px 8px;color:var(--dsw-alias-label-secondary);font-size:11.5px;line-height:1.5}
.dsh-k8s-history-empty{padding:16px 12px}
.dsh-k8s-required{color:var(--dsw-alias-state-error-primary);font-weight:600}
.dsh-k8s-info{position:relative;display:inline-flex;flex:none;vertical-align:middle}
.dsh-k8s-info-trigger{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-secondary);opacity:.75;cursor:help;transition:color .12s ease,opacity .12s ease}
.dsh-k8s-info-trigger:hover,.dsh-k8s-info-trigger:focus-visible{color:var(--dsw-alias-brand-primary);opacity:1}
.dsh-k8s-info-trigger svg{display:block}
.dsh-k8s-tooltip{position:absolute;top:calc(100% + 6px);left:0;z-index:30;display:block;width:min(360px,calc(100vw - 56px));padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 16px 36px -22px var(--dsw-alias-label-primary);font-size:12px;font-weight:400;line-height:1.55;text-align:left;white-space:normal;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .12s ease,visibility .12s ease}
.dsh-k8s-tooltip::before{content:'';position:absolute;left:0;right:0;top:-7px;height:7px}
.dsh-k8s-info:hover .dsh-k8s-tooltip,.dsh-k8s-info:focus-within .dsh-k8s-tooltip{opacity:1;visibility:visible;pointer-events:auto}
.dsh-k8s-tooltip a{color:var(--dsw-alias-brand-primary);text-underline-offset:2px;overflow-wrap:anywhere}
.dsh-k8s-tooltip a:hover{text-decoration-thickness:2px}
.dsh-k8s-field-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.45}
.dsh-k8s-input,.dsh-k8s-select{width:100%;height:38px;padding:0 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.2;transition:border-color .12s ease}
.dsh-k8s-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.8}
.dsh-k8s-select[data-muted='true']{color:var(--dsw-alias-label-secondary)}
.dsh-k8s-input:disabled,.dsh-k8s-select:disabled{opacity:.6;cursor:not-allowed}
.dsh-k8s-input:hover:not(:disabled),.dsh-k8s-select:hover:not(:disabled){border-color:var(--dsw-alias-label-secondary)}
.dsh-k8s-kubeconfig-list{display:flex;flex-direction:column;gap:6px;max-height:220px;margin-top:4px;overflow-y:auto;padding-right:2px}
.dsh-k8s-kubeconfig-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-kubeconfig-item[data-current='true']{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1)}
.dsh-k8s-kubeconfig-item-main{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-k8s-kubeconfig-item-pick{flex:1 1 auto;align-items:stretch;padding:0;border:0;border-radius:6px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.dsh-k8s-kubeconfig-item-pick:hover:not(:disabled) .dsh-k8s-kubeconfig-item-name{color:var(--dsw-alias-brand-primary)}
.dsh-k8s-kubeconfig-item-pick:hover:not(:disabled) .dsh-k8s-kubeconfig-item-meta{color:var(--dsw-alias-label-primary)}
.dsh-k8s-kubeconfig-item-pick:disabled{cursor:not-allowed;opacity:.6}
.dsh-k8s-kubeconfig-item-title-row{display:flex;align-items:center;gap:7px;min-width:0;flex-wrap:wrap}
.dsh-k8s-kubeconfig-item-name{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:1.45;overflow-wrap:anywhere}
.dsh-k8s-kubeconfig-item-meta{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.45;overflow-wrap:anywhere}
.dsh-k8s-kubeconfig-item-actions{display:flex;align-items:center;gap:6px;flex:none}
.dsh-k8s-kubeconfig-item-tag{padding:1px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5;white-space:nowrap}
.dsh-k8s-kubeconfig-edit,.dsh-k8s-kubeconfig-delete{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:16px;line-height:1;cursor:pointer;transition:border-color .12s ease,color .12s ease,background-color .12s ease}
.dsh-k8s-kubeconfig-edit svg{display:block}
.dsh-k8s-kubeconfig-edit:hover:not(:disabled){border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-overlay)}
.dsh-k8s-kubeconfig-edit:hover:not(:disabled) svg{color:var(--dsw-alias-brand-primary)}
.dsh-k8s-kubeconfig-delete:hover:not(:disabled){border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-overlay)}
.dsh-k8s-kubeconfig-edit:disabled,.dsh-k8s-kubeconfig-delete:disabled{opacity:.45;cursor:not-allowed}
.dsh-k8s-file-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-k8s-file-row .dsh-k8s-input{flex:1 1 240px;min-width:0}
.dsh-k8s-path-btn{flex:none;height:38px;padding:0 13px;border-radius:9px;font-size:12.5px;line-height:1;background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-path-btn svg{display:block;color:var(--dsw-alias-label-secondary);transition:color .12s ease}
.dsh-k8s-path-btn:hover:not(:disabled) svg{color:var(--dsw-alias-label-primary)}
.dsh-k8s-path-note{grid-column:1/-1;display:flex;align-items:flex-start;gap:7px;margin:0;padding:9px 11px;border:1px dashed var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}
.dsh-k8s-path-note svg{display:block;flex:none;margin-top:2px}
.dsh-k8s-context-row{display:flex;align-items:center;gap:8px}
.dsh-k8s-context-row .dsh-k8s-select{min-width:0;flex:1}
.dsh-k8s-switch-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px}
.dsh-k8s-switch-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-switch-copy{min-width:0}
.dsh-k8s-switch-label{font-size:13px;font-weight:500;line-height:1.4}
.dsh-k8s-switch{position:relative;display:inline-flex;align-items:center;flex:none;width:38px;height:22px;padding:2px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-2);cursor:pointer;transition:background-color .12s ease,border-color .12s ease}
.dsh-k8s-switch[aria-checked='true']{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.dsh-k8s-switch:disabled{opacity:.55;cursor:not-allowed}
.dsh-k8s-switch-knob{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .12s ease,background-color .12s ease}
.dsh-k8s-switch[aria-checked='true'] .dsh-k8s-switch-knob{transform:translateX(16px);background:var(--dsw-alias-bg-base)}
.dsh-k8s-limits{border-top:1px solid var(--dsw-alias-border-l1);padding-top:16px}
.dsh-k8s-limits-title{margin:0 0 12px;font-size:13px;font-weight:600}
.dsh-k8s-form-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-top:16px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-k8s-save-status{margin-left:4px;min-width:0;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.dsh-k8s-save-status::before{content:'';display:inline-block;width:6px;height:6px;margin-right:6px;border-radius:50%;background:var(--dsw-alias-label-secondary);vertical-align:middle}
.dsh-k8s-save-status[data-tone='success']::before{background:var(--dsw-alias-state-success-primary)}
.dsh-k8s-save-status[data-tone='error']::before{background:var(--dsw-alias-state-error-primary)}
.dsh-k8s-save-status[data-tone='warn']::before{background:var(--dsw-alias-state-warn-primary)}
.dsh-k8s-save-status[data-tone='idle']::before{background:var(--dsw-alias-label-secondary)}
.dsh-k8s-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-toolbar-left{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.dsh-k8s-toolbar-right{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-left:auto}
.dsh-k8s-section-body{display:flex;flex-direction:column;gap:14px;min-width:0}
.dsh-k8s-count{display:inline-flex;align-items:center;height:20px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1;font-variant-numeric:tabular-nums}
.dsh-k8s-count:empty{display:none}
.dsh-k8s-filter{display:flex;align-items:center;gap:8px;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-filter .dsh-k8s-select{height:32px;min-width:170px;width:auto;padding:0 9px;font-size:12.5px}
.dsh-k8s-section-card{display:flex;flex-direction:column;gap:14px}
.dsh-k8s-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-table-wrap{width:100%;overflow-x:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base)}
.dsh-k8s-table-wrap:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-k8s-table{width:100%;border-collapse:collapse;font-size:13px;white-space:nowrap}
.dsh-k8s-table th{padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:500;text-align:left;background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-table td{padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:middle}
.dsh-k8s-table tr:last-child td{border-bottom:0}
.dsh-k8s-table tbody tr:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-name{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:12.5px;font-weight:500}
.dsh-k8s-muted{color:var(--dsw-alias-label-secondary)}
.dsh-k8s-empty{padding:24px 14px;border:1px dashed var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:13px;text-align:center}
.dsh-k8s-truncated{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-logs-panel{display:flex;flex-direction:column;gap:10px;margin-top:4px;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-logs-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-logs-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-k8s-logs-controls label{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-logs-controls .dsh-k8s-select{height:30px;width:auto;min-width:100px;padding:0 8px;font-size:12px}
.dsh-k8s-logs-pre{max-height:360px;margin:0;padding:12px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-k8s-logs-note{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-footer{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65;overflow-wrap:anywhere}
.dsh-k8s-btn-danger{background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base)}
.dsh-k8s-btn-danger:hover:not(:disabled){background:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary);opacity:.9}
.dsh-k8s-modal-backdrop{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 28%,transparent);backdrop-filter:blur(2px)}
.dsh-k8s-modal{width:min(460px,100%);padding:20px 22px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 24px 60px -24px var(--dsw-alias-label-primary)}
.dsh-k8s-modal-title{margin:0;font-size:16px;font-weight:600;line-height:1.4}
.dsh-k8s-modal-body{margin:10px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.55}
.dsh-k8s-modal-path{display:block;margin:12px 0;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.45;overflow-wrap:anywhere}
.dsh-k8s-modal-warning{margin:0;padding:9px 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.5}
.dsh-k8s-modal-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:18px}
.dsh-k8s-editor-backdrop{z-index:90}
.dsh-k8s-editor-modal{width:min(880px,100%);max-height:calc(100vh - 40px);overflow-y:auto;padding:22px 24px 20px}
.dsh-k8s-editor-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.dsh-k8s-editor-close{display:inline-flex;align-items:center;justify-content:center;flex:none;width:30px;height:30px;padding:0;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer;transition:background-color .12s ease,border-color .12s ease,color .12s ease}
.dsh-k8s-editor-close:hover:not(:disabled){background:var(--dsw-alias-bg-overlay);border-color:var(--dsw-alias-label-secondary);color:var(--dsw-alias-label-primary)}
.dsh-k8s-editor-close:disabled{opacity:.5;cursor:not-allowed}
.dsh-k8s-editor-close svg{display:block}
.dsh-k8s-editor-form{margin-top:16px}
.dsh-k8s-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@keyframes dsh-k8s-spin{to{transform:rotate(360deg)}}
.dsh-k8s-page :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-k8s-page .dsh-k8s-input:focus-visible,.dsh-k8s-page .dsh-k8s-select:focus-visible{outline-offset:1px}
@media (max-width:900px){.dsh-k8s-summary{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:700px){.dsh-k8s-brand{gap:10px}.dsh-k8s-brand-mark{width:42px;height:42px;border-radius:12px}.dsh-k8s-title{font-size:22px;line-height:28px}.dsh-k8s-grid{grid-template-columns:1fr}.dsh-k8s-field-wide{grid-column:auto}.dsh-k8s-current-grid{grid-template-columns:1fr}.dsh-k8s-current-wide{grid-column:auto}.dsh-k8s-context-row{flex-wrap:wrap}.dsh-k8s-switch-row{gap:12px}.dsh-k8s-editor-modal{padding:18px 16px}}
@media (max-width:480px){.dsh-k8s-shell{padding-top:22px;padding-bottom:36px}.dsh-k8s-summary{grid-template-columns:1fr}.dsh-k8s-summary-card{padding:15px 16px}.dsh-k8s-card{padding:16px}.dsh-k8s-switch-grid{gap:8px}.dsh-k8s-switch-row{gap:8px;padding:10px 10px}.dsh-k8s-switch-label{font-size:12px}.dsh-k8s-kubeconfig-item{gap:8px;padding:8px}.dsh-k8s-file-row .dsh-k8s-input{flex-basis:100%}.dsh-k8s-file-row .dsh-k8s-path-btn{flex:1 1 auto}}
@media (prefers-reduced-motion:reduce){.dsh-k8s-page *{transition:none !important}}
`

    const sidebarToggleCss = `
.dsh-k8s-sidebar-toggle-wrap{display:inline-flex;align-items:center;justify-content:flex-end;gap:8px;min-width:0;max-width:100%;flex-wrap:wrap}
.dsh-k8s-sidebar-toggle{display:inline-flex;align-items:center;gap:9px;flex:none;margin:0;padding:4px 4px 4px 10px;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;white-space:nowrap;transition:background-color .12s ease,color .12s ease}
.dsh-k8s-sidebar-toggle:hover:not(:disabled){background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary)}
.dsh-k8s-sidebar-toggle:disabled{cursor:default;opacity:.55}
.dsh-k8s-sidebar-toggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-k8s-sidebar-toggle-label{user-select:none}
.dsh-k8s-sidebar-toggle-track{display:inline-flex;align-items:center;flex:none;box-sizing:border-box;width:34px;height:19px;padding:2px;border-radius:999px;background:var(--dsw-alias-border-l2);transition:background-color .12s ease}
.dsh-k8s-sidebar-toggle[aria-checked='true'] .dsh-k8s-sidebar-toggle-track{background:var(--dsw-alias-brand-primary)}
.dsh-k8s-sidebar-toggle-knob{display:block;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground);transition:transform .12s ease}
.dsh-k8s-sidebar-toggle[aria-checked='true'] .dsh-k8s-sidebar-toggle-knob{transform:translateX(15px)}
.dsh-k8s-sidebar-toggle-error{max-width:240px;color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.4}
`

    function routeUrl(path, params) {
      const url = new URL(path, document.baseURI)
      if (params) {
        for (const [key, value] of Object.entries(params)) {
          if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
        }
      }
      return url
    }

    async function getJson(url, signal) {
      let response
      try {
        response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal })
      } catch (error) {
        if (error && error.name === 'AbortError') throw error
        const wrapped = new Error(error?.message ?? 'Network error')
        wrapped.cause = error
        throw wrapped
      }
      let payload
      try {
        payload = await response.json()
      } catch {
        const error = new Error(`HTTP ${response.status}`)
        error.status = response.status
        throw error
      }
      if (!response.ok || (payload && payload.ok === false)) {
        const error = new Error((payload && payload.error) || `HTTP ${response.status}`)
        error.status = response.status
        throw error
      }
      return payload
    }

    function errorMessage(error, t) {
      if (error && (error.status === 401 || error.status === 403)) return t('pageForbidden')
      return (error && error.message) || t('unknownError')
    }

    function formatClock(iso) {
      if (!iso) return ''
      const date = new Date(iso)
      if (Number.isNaN(date.getTime())) return ''
      try { return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) } catch { return iso }
    }

    function configFromValue(value) {
      const source = value && typeof value === 'object' ? value : {}
      return {
        connectionName: typeof source.connectionName === 'string' ? source.connectionName : '',
        kubeconfig: typeof source.kubeconfig === 'string' ? source.kubeconfig : '',
        context: typeof source.context === 'string' ? source.context : '',
        kubectlPath: typeof source.kubectlPath === 'string' ? source.kubectlPath : '',
        namespace: typeof source.namespace === 'string' ? source.namespace : '',
        allowMutations: source.allowMutations !== false,
        allowExec: source.allowExec === true,
        timeoutSeconds: typeof source.timeoutSeconds === 'number' ? source.timeoutSeconds : 30,
        maxOutputBytes: typeof source.maxOutputBytes === 'number' ? source.maxOutputBytes : 65536,
      }
    }

    function draftFromValue(value) {
      const config = configFromValue(value)
      return {
        ...config,
        timeoutSeconds: String(config.timeoutSeconds),
        maxOutputBytes: String(config.maxOutputBytes),
      }
    }

    function draftFromSnapshot(snapshot) {
      return draftFromValue(snapshot && snapshot.status === 'ready' ? snapshot.value : undefined)
    }

    const HISTORY_LIMIT = 20
    const SAVED_CLOSE_DELAY_MS = 3000

    function forwardSlashes(input) {
      return typeof input === 'string' ? input.trim().replace(/\\/g, '/') : ''
    }

    function hostFilePickerAvailable() {
      return typeof globalThis !== 'undefined' && typeof globalThis.__DSH_HOST_PATHS__?.pathFor === 'function'
    }

    function pathKey(input) {
      const value = forwardSlashes(input)
      if (!value) return ''
      if (/^[A-Za-z]:\//.test(value)) return value.replace(/\/+/g, '/').toLowerCase()
      if (value.startsWith('//')) return '//' + value.slice(2).replace(/\/+/g, '/').toLowerCase()
      return value
    }

    const MAX_CONNECTION_NAME_LENGTH = 64

    function connectionNameKey(name) {
      return typeof name === 'string' ? name.trim().toLowerCase() : ''
    }

    function connectionBaseName(kubeconfig) {
      const clean = forwardSlashes(kubeconfig).replace(/\/+$/, '')
      if (!clean) return ''
      const parts = clean.split('/')
      return parts[parts.length - 1] || ''
    }

    function uniqueConnectionName(desired, used) {
      const base = (typeof desired === 'string' ? desired.trim() : '') || 'Connection'
      let candidate = base
      let index = 2
      while (used.has(connectionNameKey(candidate))) {
        candidate = `${base} (${index})`
        index += 1
      }
      used.add(connectionNameKey(candidate))
      return candidate
    }

    function normalizeConnection(entry, fallbackKubectl) {
      const config = configFromValue(entry)
      config.connectionName = config.connectionName.trim()
      config.kubeconfig = forwardSlashes(config.kubeconfig)
      config.kubectlPath = forwardSlashes(config.kubectlPath)
      if (fallbackKubectl !== undefined && entry && typeof entry === 'object' && !Object.prototype.hasOwnProperty.call(entry, 'kubectlPath')) {
        config.kubectlPath = forwardSlashes(fallbackKubectl)
      }
      return config
    }

    function parseKubeconfigHistory(raw, fallbackKubectl = '') {
      if (typeof raw !== 'string' || raw.trim() === '') return []
      let list
      try { list = JSON.parse(raw) } catch { return [] }
      if (!Array.isArray(list)) return []
      const entries = []
      for (const item of list) {
        if (!item || typeof item !== 'object') continue
        const entry = normalizeConnection(item, fallbackKubectl)
        if (!entry.kubeconfig) continue
        entries.push(entry)
        if (entries.length >= HISTORY_LIMIT) break
      }
      return entries
    }

    function connectionStateFromSnapshot(snapshot) {
      const source = snapshot && snapshot.status === 'ready' ? snapshot.value : undefined
      const current = normalizeConnection(source)
      const entries = parseKubeconfigHistory(source && source.kubeconfigHistory, current.kubectlPath)
      let activeIndex = -1
      if (current.kubeconfig) {
        if (current.connectionName) {
          activeIndex = entries.findIndex(entry => connectionNameKey(entry.connectionName) === connectionNameKey(current.connectionName))
        }
        if (activeIndex < 0) activeIndex = entries.findIndex(entry => pathKey(entry.kubeconfig) === pathKey(current.kubeconfig))
        if (activeIndex >= 0) {
          entries[activeIndex] = { ...current, connectionName: current.connectionName || entries[activeIndex].connectionName }
        } else {
          entries.unshift({ ...current })
          activeIndex = 0
          if (entries.length > HISTORY_LIMIT) entries.pop()
        }
      }
      const used = new Set()
      let currentName = ''
      if (activeIndex >= 0) {
        const active = entries[activeIndex]
        const name = uniqueConnectionName(active.connectionName || connectionBaseName(active.kubeconfig), used)
        entries[activeIndex] = { ...active, connectionName: name }
        currentName = name
      }
      for (let index = 0; index < entries.length; index += 1) {
        if (index === activeIndex) continue
        const entry = entries[index]
        entries[index] = { ...entry, connectionName: uniqueConnectionName(entry.connectionName || connectionBaseName(entry.kubeconfig), used) }
      }
      return { connections: entries, currentName, current: activeIndex >= 0 ? entries[activeIndex] : null }
    }

    function historyFromSnapshot(snapshot) {
      return connectionStateFromSnapshot(snapshot).connections
    }

    function connectionFromValues(values) {
      const entry = normalizeConnection(values)
      return {
        connectionName: entry.connectionName.trim(),
        kubeconfig: entry.kubeconfig,
        context: entry.context.trim(),
        kubectlPath: entry.kubectlPath,
        namespace: entry.namespace.trim(),
        allowMutations: entry.allowMutations,
        allowExec: entry.allowExec,
        timeoutSeconds: entry.timeoutSeconds,
        maxOutputBytes: entry.maxOutputBytes,
      }
    }

    function rememberHistory(entries, values, originalName = '') {
      const next = connectionFromValues(values)
      const replaceKey = connectionNameKey(originalName || next.connectionName)
      return [next, ...entries.filter(entry => connectionNameKey(entry.connectionName) !== replaceKey)].slice(0, HISTORY_LIMIT)
    }

    function serializeHistory(entries) {
      return JSON.stringify(entries.map(entry => connectionFromValues(entry)))
    }

    function preferredNamespace(configured, items) {
      const names = Array.isArray(items) ? items.filter(name => typeof name === 'string' && name !== '') : []
      const wanted = typeof configured === 'string' ? configured.trim() : ''
      if (wanted && names.includes(wanted)) return wanted
      if (names.includes('default')) return 'default'
      return names[0] || ''
    }

    const CONFIG_KEYS = ['connectionName', 'kubeconfig', 'context', 'kubectlPath', 'namespace', 'allowMutations', 'allowExec', 'timeoutSeconds', 'maxOutputBytes']

    function sameConfigValues(left, right) {
      const a = configFromValue(left)
      const b = configFromValue(right)
      return CONFIG_KEYS.every(key => a[key] === b[key])
    }

    function sameDraft(left, right) {
      for (const key of CONFIG_KEYS) {
        if (typeof left[key] === 'string' && typeof right[key] === 'string') {
          if (left[key].trim() !== right[key].trim()) return false
        } else if (left[key] !== right[key]) return false
      }
      return true
    }

    function validateDraft(draft, t, options = {}) {
      const connectionName = String(draft.connectionName ?? '').trim()
      if (connectionName === '') return { error: t('validationConnectionNameRequired') }
      if (connectionName.length > MAX_CONNECTION_NAME_LENGTH || /[\u0000\r\n]/.test(connectionName)) return { error: t('validationConnectionNameInvalid') }
      const otherNames = Array.isArray(options.otherNames) ? options.otherNames : []
      if (otherNames.some(name => connectionNameKey(name) === connectionNameKey(connectionName))) return { error: t('validationConnectionNameDuplicate') }
      const timeout = Number(String(draft.timeoutSeconds).trim())
      if (!Number.isInteger(timeout) || timeout < 5 || timeout > 300) return { error: t('validationTimeout') }
      const maxOutputBytes = Number(String(draft.maxOutputBytes).trim())
      if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 4096 || maxOutputBytes > 262144) return { error: t('validationMaxOutput') }
      if (forwardSlashes(draft.kubeconfig) === '') return { error: t('validationKubeconfig') }
      if (forwardSlashes(draft.kubectlPath) === '') return { error: t('validationKubectl') }
      const namespace = draft.namespace.trim()
      if (namespace !== '' && (namespace.length > 63 || !/^[a-z0-9](?:[-a-z0-9]*[a-z0-9])?$/.test(namespace))) return { error: t('validationNamespace') }
      const context = draft.context.trim()
      if (context.length > 253 || /[\u0000\r\n]/.test(context)) return { error: t('validationContext') }
      return {
        values: {
          connectionName,
          kubeconfig: forwardSlashes(draft.kubeconfig),
          context,
          kubectlPath: forwardSlashes(draft.kubectlPath),
          namespace,
          allowMutations: !!draft.allowMutations,
          allowExec: !!draft.allowExec,
          timeoutSeconds: timeout,
          maxOutputBytes,
        },
      }
    }

    function buildOps(currentValue, values) {
      const current = configFromValue(currentValue)
      const ops = []
      for (const key of CONFIG_KEYS) {
        if (current[key] !== values[key]) ops.push({ op: 'set', path: [key], value: values[key] })
      }
      return ops
    }

    function phaseKey(phase) {
      switch (String(phase || '').toLowerCase()) {
        case 'running': return { key: 'phaseRunning', tone: 'success' }
        case 'pending': return { key: 'phasePending', tone: 'warn' }
        case 'failed': return { key: 'phaseFailed', tone: 'error' }
        case 'succeeded': return { key: 'phaseSucceeded', tone: 'idle' }
        default: return { key: 'phaseUnknown', tone: 'idle' }
      }
    }

    function deploymentKey(state) {
      switch (state) {
        case 'ready': return { key: 'stateReady', tone: 'success' }
        case 'degraded': return { key: 'stateDegraded', tone: 'warn' }
        case 'unavailable': return { key: 'stateUnavailable', tone: 'error' }
        case 'scaled-down': return { key: 'stateScaledDown', tone: 'idle' }
        default: return { key: 'phaseUnknown', tone: 'idle' }
      }
    }

    function InfoTip({ t, id, label, text }) {
      return h('span', { className: 'dsh-k8s-info' },
        h('button', {
          type: 'button', className: 'dsh-k8s-info-trigger', 'aria-label': t('fieldHelp', { field: label }), 'aria-describedby': id,
        },
        h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
          h('circle', { cx: 8, cy: 8, r: 6.5, stroke: 'currentColor', strokeWidth: 1.25 }),
          h('path', {
            d: 'M6.1 6.05a1.95 1.95 0 1 1 3.25 1.48c-.58.46-1.25.78-1.25 1.62',
            stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round',
          }),
          h('circle', { cx: 8, cy: 11.15, r: 0.85, fill: 'currentColor' }))),
        h('span', { id, className: 'dsh-k8s-tooltip', role: 'tooltip' }, text))
    }

    function Field(props) {
      const { t, id, label, help, error, wide, required, children, labelExtra } = props
      return h('div', { className: `dsh-k8s-field${wide ? ' dsh-k8s-field-wide' : ''}` },
        h('div', { className: 'dsh-k8s-label-row' },
          h('label', { className: 'dsh-k8s-label', htmlFor: id },
            label,
            required ? h('span', { className: 'dsh-k8s-required', 'aria-hidden': true, title: t('requiredField') }, ' *') : null),
          help ? h(InfoTip, { t, id: `${id}-help`, label, text: help }) : null,
          labelExtra ? h('span', { className: 'dsh-k8s-label-extra' }, labelExtra) : null),
        children,
        error ? h('p', { className: 'dsh-k8s-field-error', id: `${id}-error`, role: 'alert' }, error) : null)
    }

    function Switch(props) {
      const { t, id, checked, onChange, disabled, label, help } = props
      return h('div', { className: 'dsh-k8s-switch-row' },
        h('div', { className: 'dsh-k8s-switch-copy' },
          h('div', { className: 'dsh-k8s-label-row' },
            h('span', { className: 'dsh-k8s-switch-label', id: `${id}-label` }, label),
            help ? h(InfoTip, { t, id: `${id}-help`, label, text: help }) : null)),
        h('button', {
          id,
          type: 'button',
          role: 'switch',
          className: 'dsh-k8s-switch',
          'aria-checked': !!checked,
          'aria-labelledby': `${id}-label`,
          'aria-describedby': `${id}-help`,
          disabled: !!disabled,
          onClick: () => onChange(!checked),
        }, h('span', { className: 'dsh-k8s-switch-knob', 'aria-hidden': true })))
    }

    function showInSidebarFromSnapshot(snapshot) {
      return !(snapshot && snapshot.status === 'ready' && snapshot.value && snapshot.value.showInSidebar === false)
    }

    function SidebarVisibilityControl({ t, form }) {
      const [snapshot, setSnapshot] = useState(() => form.getSnapshot())
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      useEffect(() => {
        const unsubscribe = form.subscribe(() => {
          setSnapshot(form.getSnapshot())
          setError('')
        })
        setSnapshot(form.getSnapshot())
        return unsubscribe
      }, [form])

      const ready = Boolean(snapshot && snapshot.status === 'ready')
      const checked = showInSidebarFromSnapshot(snapshot)
      const disabled = busy || !ready || snapshot.writable === false
      const toggle = async () => {
        if (disabled) return
        const base = form.getSnapshot()
        if (!base || base.status !== 'ready' || base.writable === false) return
        setBusy(true)
        setError('')
        try {
          const accepted = await form.mutate([{ op: 'set', path: ['showInSidebar'], value: !showInSidebarFromSnapshot(base) }], base.revision)
          if (!accepted) setError(t('sidebarVisibilitySaveFailed'))
        } catch {
          setError(t('sidebarVisibilitySaveFailed'))
        } finally {
          setBusy(false)
        }
      }

      return h('span', { className: 'dsh-k8s-sidebar-toggle-wrap' },
        h('style', null, sidebarToggleCss),
        h('button', {
          type: 'button', role: 'switch', className: 'dsh-k8s-sidebar-toggle',
          'aria-checked': checked, 'aria-label': t('showInSidebar'), 'aria-busy': busy ? 'true' : undefined,
          title: t('showInSidebarHint'), disabled, onClick: () => { void toggle() },
        },
        h('span', { className: 'dsh-k8s-sidebar-toggle-label' }, t('showInSidebar')),
        h('span', { className: 'dsh-k8s-sidebar-toggle-track', 'aria-hidden': true },
          h('span', { className: 'dsh-k8s-sidebar-toggle-knob' }))),
        error ? h('span', { className: 'dsh-k8s-sidebar-toggle-error', role: 'alert' }, error) : null)
    }

    function FactValue({ value, mono }) {
      const text = value || '—'
      const nodeRef = useRef(null)
      const [truncated, setTruncated] = useState(false)

      useEffect(() => {
        const node = nodeRef.current
        if (!node) return undefined
        const measure = () => {
          const next = node.scrollWidth > node.clientWidth + 1
          setTruncated(previous => (previous === next ? previous : next))
        }
        measure()
        let observer = null
        const Observer = typeof globalThis !== 'undefined' ? globalThis.ResizeObserver : undefined
        if (typeof Observer === 'function') {
          observer = new Observer(measure)
          observer.observe(node)
        }
        window.addEventListener('resize', measure)
        return () => {
          if (observer) observer.disconnect()
          window.removeEventListener('resize', measure)
        }
      }, [text, mono])

      const className = value && value !== '—' ? (mono ? 'dsh-k8s-mono' : undefined) : 'dsh-k8s-muted'
      return h('dd', {
        ref: nodeRef,
        className,
        title: truncated ? text : undefined,
        'data-truncated': truncated ? 'true' : undefined,
      }, text)
    }

    function SummaryCard({ t, label, value, note }) {
      return h('div', { className: 'dsh-k8s-card dsh-k8s-summary-card' },
        h('div', { className: 'dsh-k8s-summary-label' }, label),
        h('div', { className: 'dsh-k8s-summary-value' }, value),
        h('div', { className: 'dsh-k8s-summary-note' }, note))
    }

    function LogsPanel({ t, target, onClose }) {
      const containers = Array.isArray(target.containerNames) && target.containerNames.length > 0 ? target.containerNames : ['']
      const [container, setContainer] = useState(containers[0])
      const [tail, setTail] = useState('200')
      const [state, setState] = useState({ loading: true, text: '', error: null, truncated: false })
      const controllerRef = useRef(null)
      const headingRef = useRef(null)

      const loadLogs = useCallback(async () => {
        if (controllerRef.current) controllerRef.current.abort()
        const controller = new AbortController()
        controllerRef.current = controller
        setState(previous => ({ ...previous, loading: true, error: null }))
        try {
          const payload = await getJson(routeUrl(ROUTES.logs, {
            namespace: target.namespace,
            pod: target.name,
            container: container || undefined,
            tailLines: tail,
          }), controller.signal)
          if (!controller.signal.aborted) {
            setState({ loading: false, text: payload.text ?? '', error: null, truncated: !!payload.truncated })
          }
        } catch (error) {
          if (error && error.name === 'AbortError') return
          if (!controller.signal.aborted) setState({ loading: false, text: '', error: errorMessage(error, t), truncated: false })
        }
      }, [target.namespace, target.name, container, tail, t])

      useEffect(() => {
        void loadLogs()
        return () => { if (controllerRef.current) controllerRef.current.abort() }
      }, [loadLogs])

      useEffect(() => {
        headingRef.current?.focus?.()
        headingRef.current?.scrollIntoView?.({ block: 'nearest' })
      }, [])

      const title = t('logsTitle', { namespace: target.namespace, pod: target.name })
      return h('div', { id: 'dsh-k8s-logs-panel', className: 'dsh-k8s-logs-panel', role: 'region', 'aria-label': title },
        h('div', { className: 'dsh-k8s-logs-head' },
          h('h3', { ref: headingRef, tabIndex: -1, className: 'dsh-k8s-section-title' }, title),
          h('button', { type: 'button', className: 'dsh-k8s-btn dsh-k8s-btn-sm', onClick: onClose }, t('close'))),
        h('div', { className: 'dsh-k8s-logs-controls' },
          containers.length > 1 ? h('label', null, t('logsContainer'),
            h('select', { className: 'dsh-k8s-select', value: container, onChange: event => setContainer(event.target.value), 'aria-label': t('logsContainer') },
              containers.map(name => h('option', { key: name, value: name }, name)))) : null,
          h('label', null, t('logsTail'),
            h('select', { className: 'dsh-k8s-select', value: tail, onChange: event => setTail(event.target.value), 'aria-label': t('logsTail') },
              ['100', '200', '500', '1000'].map(count => h('option', { key: count, value: count }, count)))),
          h('button', { type: 'button', className: 'dsh-k8s-btn dsh-k8s-btn-sm', disabled: state.loading, onClick: () => { void loadLogs() } }, t('logsReload'))),
        state.error ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'error', role: 'alert' }, t('logsError', { message: state.error })) : null,
        state.loading && !state.text ? h('p', { className: 'dsh-k8s-logs-note', role: 'status' }, t('logsLoading')) : null,
        !state.loading && !state.error && !state.text ? h('p', { className: 'dsh-k8s-empty' }, t('logsEmpty')) : null,
        state.text ? h('pre', { className: 'dsh-k8s-logs-pre', tabIndex: 0, 'aria-label': title }, state.text) : null,
        state.truncated ? h('p', { className: 'dsh-k8s-logs-note' }, t('logsTruncated')) : null)
    }

    function KubernetesPage({ t, form }) {
      const [snapshot, setSnapshot] = useState(() => form.getSnapshot())
      const [draft, setDraft] = useState(() => draftFromSnapshot(form.getSnapshot()))
      const [overview, setOverview] = useState(null)
      const [contexts, setContexts] = useState(null)
      const [contextsKey, setContextsKey] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [lastLoadedAt, setLastLoadedAt] = useState(null)
      const [selectedNamespace, setSelectedNamespace] = useState('')
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [detailsOpen, setDetailsOpen] = useState(false)
      const [openSections, setOpenSections] = useState({ nodes: false, deployments: false, pods: false })
      const [saving, setSaving] = useState(false)
      const [saveMessage, setSaveMessage] = useState(null)
      const [logTarget, setLogTarget] = useState(null)
      const [contextsLoading, setContextsLoading] = useState(false)
      const [showContextError, setShowContextError] = useState(false)
      const [editor, setEditor] = useState(null)
      const [connectionNotice, setConnectionNotice] = useState(null)
      const [historyBusy, setHistoryBusy] = useState(null)
      const [historyOpen, setHistoryOpen] = useState(false)
      const [pendingDeleteName, setPendingDeleteName] = useState(null)
      const overviewControllerRef = useRef(null)
      const contextsControllerRef = useRef(null)
      const logTriggerRef = useRef(null)
      const autoOpenedSettingsRef = useRef(false)
      const kubeconfigFileRef = useRef(null)
      const kubectlFileRef = useRef(null)
      const selectedNamespaceRef = useRef(selectedNamespace)
      const namespaceTouchedRef = useRef(false)
      selectedNamespaceRef.current = selectedNamespace

      const connectionState = useMemo(() => connectionStateFromSnapshot(snapshot), [snapshot])
      const history = connectionState.connections
      const currentConnection = connectionState.current
      const currentConnectionName = connectionState.currentName
      const activeKubeconfigKey = pathKey(currentConnection ? currentConnection.kubeconfig : '')
      const editorBaseDraft = editor
        ? (editor.mode === 'edit' ? draftFromValue(editor.original) : draftFromValue(undefined))
        : draftFromValue(snapshot.status === 'ready' ? snapshot.value : undefined)
      const dirty = Boolean(editor) && !sameDraft(draft, editorBaseDraft)
      const saveClosing = Boolean(saving && saveMessage && saveMessage.tone === 'success')
      const editorOtherNames = editor
        ? history
          .filter(entry => !(editor.mode === 'edit' && connectionNameKey(entry.connectionName) === connectionNameKey(editor.originalName)))
          .map(entry => entry.connectionName)
        : []

      useEffect(() => {
        const unsubscribe = form.subscribe(() => setSnapshot(form.getSnapshot()))
        setSnapshot(form.getSnapshot())
        return unsubscribe
      }, [form])

      useEffect(() => {
        if (snapshot.status !== 'ready') return
        if (!editor) setDraft(draftFromValue(snapshot.value))
      }, [snapshot, editor])

      useEffect(() => {
        if (pendingDeleteName === null && !historyOpen && !editor) return undefined
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          if (pendingDeleteName !== null) setPendingDeleteName(null)
          else if (editor && !saving) {
            setEditor(null)
            setSaveMessage(null)
            setShowContextError(false)
            setHistoryOpen(false)
          }
          else setHistoryOpen(false)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [pendingDeleteName, historyOpen, editor, saving])

      useEffect(() => {
        return () => {
          if (overviewControllerRef.current) overviewControllerRef.current.abort()
          if (contextsControllerRef.current) contextsControllerRef.current.abort()
        }
      }, [])

      const loadContexts = useCallback(async (target) => {
        if (contextsControllerRef.current) contextsControllerRef.current.abort()
        const controller = new AbortController()
        contextsControllerRef.current = controller
        setContextsLoading(true)
        const snapshotNow = form.getSnapshot()
        const requestedKey = target
          ? pathKey(typeof target.kubeconfig === 'string' ? target.kubeconfig : '')
          : pathKey(configFromValue(snapshotNow.status === 'ready' ? snapshotNow.value : undefined).kubeconfig)
        const params = target
          ? {
            kubeconfig: typeof target.kubeconfig === 'string' ? target.kubeconfig : '',
            kubectlPath: typeof target.kubectlPath === 'string' ? target.kubectlPath : '',
          }
          : undefined
        try {
          const payload = await getJson(routeUrl(ROUTES.contexts, params), controller.signal)
          if (!controller.signal.aborted) {
            setContexts(payload)
            setContextsKey(requestedKey)
          }
          return controller.signal.aborted ? null : payload
        } catch (error) {
          if (error && error.name === 'AbortError') return null
          const failure = { ok: false, items: [], error: errorMessage(error, t) }
          if (!controller.signal.aborted) {
            setContexts(failure)
            setContextsKey(requestedKey)
          }
          return controller.signal.aborted ? null : failure
        } finally {
          if (contextsControllerRef.current === controller) {
            contextsControllerRef.current = null
            setContextsLoading(false)
          }
        }
      }, [t, form])

      const loadOverview = useCallback(async (namespace) => {
        if (overviewControllerRef.current) overviewControllerRef.current.abort()
        const controller = new AbortController()
        overviewControllerRef.current = controller
        setLoading(true)
        try {
          const payload = await getJson(routeUrl(ROUTES.overview, { namespace: namespace || undefined }), controller.signal)
          if (!controller.signal.aborted) {
            setOverview(payload)
            setLoadError(null)
            setLastLoadedAt(new Date().toISOString())
          }
          return payload
        } catch (error) {
          if (error && error.name === 'AbortError') return null
          if (!controller.signal.aborted) setLoadError(errorMessage(error, t))
          return null
        } finally {
          if (overviewControllerRef.current === controller) {
            overviewControllerRef.current = null
            setLoading(false)
          }
        }
      }, [t])

      const refreshAll = useCallback(async (namespace = selectedNamespace) => {
        const [nextOverview, nextContexts] = await Promise.all([loadOverview(namespace), loadContexts()])
        return { overview: nextOverview, contexts: nextContexts }
      }, [loadOverview, loadContexts, selectedNamespace])

      const reloadContexts = useCallback(async () => {
        const result = await loadContexts({ kubeconfig: draft.kubeconfig, kubectlPath: draft.kubectlPath })
        setShowContextError(Boolean(result && result.ok === false))
      }, [loadContexts, draft.kubeconfig, draft.kubectlPath])

      const refreshContextsForDraft = async (nextDraft) => {
        if (forwardSlashes(nextDraft.kubectlPath) === '') return
        const result = await loadContexts({ kubeconfig: nextDraft.kubeconfig, kubectlPath: nextDraft.kubectlPath })
        setShowContextError(Boolean(result && result.ok === false))
      }

      useEffect(() => {
        void refreshAll('')
        // The mount refresh is deliberately once; subsequent refreshes use the buttons and save action.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      useEffect(() => {
        if (!overview || autoOpenedSettingsRef.current) return
        autoOpenedSettingsRef.current = true
        if (overview.connection && !overview.connection.ok) setSettingsOpen(true)
      }, [overview])

      useEffect(() => {
        if (!overview || saving) return
        const names = overview.namespaces && Array.isArray(overview.namespaces.items) ? overview.namespaces.items : []
        const current = selectedNamespaceRef.current
        if (namespaceTouchedRef.current && (current === '' || names.includes(current))) return
        const configured = configFromValue(snapshot.status === 'ready' ? snapshot.value : undefined).namespace
        const preferred = preferredNamespace(configured, names)
        if (preferred === current) return
        namespaceTouchedRef.current = false
        setSelectedNamespace(preferred)
        selectedNamespaceRef.current = preferred
        void loadOverview(preferred)
      }, [overview, snapshot, saving, loadOverview])

      const onFilterNamespace = (value) => {
        if (saving) return
        namespaceTouchedRef.current = true
        setSelectedNamespace(value)
        setLogTarget(null)
        void loadOverview(value)
      }

      const onRefresh = async () => {
        if (saving) return
        setConnectionNotice(null)
        const result = await refreshAll(selectedNamespaceRef.current)
        setShowContextError(Boolean(result.contexts && result.contexts.ok === false))
      }

      const closeEditor = () => {
        if (saving) return
        const wasEditing = editor && editor.mode === 'edit'
        setEditor(null)
        setSaveMessage(null)
        setShowContextError(false)
        setHistoryOpen(false)
        if (wasEditing) void loadContexts()
      }

      const openNewConnection = () => {
        if (!configReady || saving || historyBusy !== null || editor) return
        setHistoryOpen(false)
        setPendingDeleteName(null)
        setConnectionNotice(null)
        setSaveMessage(null)
        setShowContextError(false)
        setDraft(draftFromValue(undefined))
        setEditor({ mode: 'new', originalName: null, original: null })
        setSettingsOpen(true)
      }

      const openEditConnection = (entry) => {
        if (!configReady || saving || historyBusy !== null || editor || !entry) return
        setHistoryOpen(false)
        setPendingDeleteName(null)
        setConnectionNotice(null)
        setSaveMessage(null)
        setShowContextError(false)
        setDraft(draftFromValue(entry))
        setEditor({ mode: 'edit', originalName: entry.connectionName, original: { ...entry } })
        setSettingsOpen(true)
        if (forwardSlashes(entry.kubectlPath) !== '') void refreshContextsForDraft(entry)
      }

      const onReset = () => {
        if (!editor) return
        const nextDraft = editor.mode === 'edit' ? draftFromValue(editor.original) : draftFromValue(undefined)
        setDraft(nextDraft)
        setShowContextError(false)
        setSaveMessage(null)
        if (forwardSlashes(nextDraft.kubectlPath) !== '' && forwardSlashes(nextDraft.kubeconfig) !== '') {
          void refreshContextsForDraft(nextDraft)
        }
      }

      const editField = (key, value) => {
        setDraft(previous => ({ ...previous, [key]: value }))
        setShowContextError(false)
        setSaveMessage(null)
      }

      const pickKubeconfigFile = () => {
        if (!hostFilePickerAvailable()) {
          setSaveMessage({ tone: 'error', text: t('filePickerUnavailable') })
          return
        }
        const input = kubeconfigFileRef.current
        if (input) {
          try { input.value = '' } catch {}
          input.click?.()
        }
      }

      const pickKubectlFile = () => {
        if (!hostFilePickerAvailable()) {
          setSaveMessage({ tone: 'error', text: t('filePickerUnavailable') })
          return
        }
        const input = kubectlFileRef.current
        if (input) {
          try { input.value = '' } catch {}
          input.click?.()
        }
      }

      const selectedHostPath = (event, bridge) => {
        const file = event && event.target && event.target.files ? event.target.files[0] : undefined
        if (event && event.target) {
          try { event.target.value = '' } catch {}
        }
        if (!file) return ''
        try { return forwardSlashes(bridge.pathFor(file)) } catch { return '' }
      }

      const onKubeconfigFileChange = (event) => {
        if (!hostFilePickerAvailable()) {
          setSaveMessage({ tone: 'error', text: t('filePickerUnavailable') })
          return
        }
        const path = selectedHostPath(event, globalThis.__DSH_HOST_PATHS__)
        if (!path) {
          if (event && event.target && event.target.files && event.target.files.length > 0) {
            setSaveMessage({ tone: 'error', text: t('filePickerUnavailable') })
          }
          return
        }
        setSaveMessage(null)
        setShowContextError(false)
        if (pathKey(draft.kubeconfig) === pathKey(path)) return
        const nextDraft = { ...draft, kubeconfig: path, context: '' }
        setDraft(nextDraft)
        void refreshContextsForDraft(nextDraft)
      }

      const onKubectlFileChange = (event) => {
        if (!hostFilePickerAvailable()) {
          setSaveMessage({ tone: 'error', text: t('filePickerUnavailable') })
          return
        }
        const path = selectedHostPath(event, globalThis.__DSH_HOST_PATHS__)
        if (!path) {
          if (event && event.target && event.target.files && event.target.files.length > 0) {
            setSaveMessage({ tone: 'error', text: t('filePickerUnavailable') })
          }
          return
        }
        editField('kubectlPath', path)
      }

      const onLoadHistoryEntry = async (entry) => {
        if (!entry || saving || historyBusy !== null) return
        const name = entry.connectionName
        const nameKey = connectionNameKey(name)
        setHistoryOpen(false)
        setPendingDeleteName(null)
        setConnectionNotice(null)
        const baseSnapshot = form.getSnapshot()
        if (baseSnapshot.status !== 'ready' || baseSnapshot.writable === false) return
        const baseState = connectionStateFromSnapshot(baseSnapshot)
        if (connectionNameKey(baseState.currentName) === nameKey) {
          return
        }
        setHistoryBusy(nameKey)
        try {
          const values = connectionFromValues(entry)
          const nextConnections = [
            values,
            ...baseState.connections.filter(item => connectionNameKey(item.connectionName) !== nameKey),
          ].slice(0, HISTORY_LIMIT)
          const ops = buildOps(baseSnapshot.value, values)
          ops.push({ op: 'set', path: ['kubeconfigHistory'], value: serializeHistory(nextConnections) })
          let accepted = false
          try {
            accepted = await form.mutate(ops, baseSnapshot.revision)
          } catch (error) {
            setConnectionNotice({ tone: 'error', text: t('saveFailed', { message: errorMessage(error, t) }) })
            return
          }
          if (!accepted) {
            const latest = form.getSnapshot()
            if (latest.status === 'ready') setSnapshot(latest)
            setConnectionNotice({ tone: 'error', text: t('saveConflict') })
            return
          }
          namespaceTouchedRef.current = false
          setSelectedNamespace('')
          selectedNamespaceRef.current = ''
          setLogTarget(null)
          const refreshResult = await refreshAll('')
          setShowContextError(Boolean(refreshResult.contexts && refreshResult.contexts.ok === false))
          setSettingsOpen(true)
        } finally {
          setHistoryBusy(null)
        }
      }

      const onDeleteHistory = async (entry) => {
        if (saving || historyBusy !== null || !entry) return
        const name = entry.connectionName
        const nameKey = connectionNameKey(name)
        if (!nameKey) return
        const currentSnapshot = form.getSnapshot()
        if (currentSnapshot.status !== 'ready' || currentSnapshot.writable === false) return
        const currentState = connectionStateFromSnapshot(currentSnapshot)
        const deletingActive = nameKey === connectionNameKey(currentState.currentName)
        const remainingHistory = currentState.connections.filter(item => connectionNameKey(item.connectionName) !== nameKey)
        const defaults = configFromValue(undefined)
        const current = configFromValue(currentSnapshot.value)
        const ops = [{ op: 'set', path: ['kubeconfigHistory'], value: serializeHistory(remainingHistory) }]
        if (deletingActive) {
          for (const field of CONFIG_KEYS) {
            if (current[field] !== defaults[field]) ops.push({ op: 'set', path: [field], value: defaults[field] })
          }
        }
        setShowContextError(false)
        setHistoryBusy(nameKey)
        setConnectionNotice({ tone: 'idle', text: t('historyDeleting') })
        try {
          let accepted = false
          try {
            accepted = await form.mutate(ops, currentSnapshot.revision)
          } catch (error) {
            setConnectionNotice({ tone: 'error', text: t('historyDeleteFailed', { message: errorMessage(error, t) }) })
            return
          }
          if (!accepted) {
            const latest = form.getSnapshot()
            if (latest.status === 'ready') setSnapshot(latest)
            setConnectionNotice({ tone: 'error', text: t('historyDeleteConflict') })
            return
          }
          const next = form.getSnapshot()
          if (next.status === 'ready') setSnapshot(next)
          if (deletingActive) {
            if (overviewControllerRef.current) overviewControllerRef.current.abort()
            if (contextsControllerRef.current) contextsControllerRef.current.abort()
            overviewControllerRef.current = null
            contextsControllerRef.current = null
            setOverview(null)
            setContexts(null)
            setContextsKey(null)
            setLoadError(null)
            setLoading(false)
            setContextsLoading(false)
            setLastLoadedAt(null)
            namespaceTouchedRef.current = false
            setSelectedNamespace('')
            selectedNamespaceRef.current = ''
            setLogTarget(null)
            setShowContextError(false)
          }
          if (remainingHistory.length === 0) setHistoryOpen(false)
          setConnectionNotice({ tone: 'success', text: t(deletingActive ? 'historyDeletedActive' : 'historyDeleted', { name }) })
        } finally {
          setHistoryBusy(null)
        }
      }

      const confirmDeleteHistory = () => {
        const name = pendingDeleteName
        setPendingDeleteName(null)
        if (name === null) return
        const entry = history.find(item => connectionNameKey(item.connectionName) === connectionNameKey(name))
        if (entry) void onDeleteHistory(entry)
      }

      const onSubmit = async (event) => {
        if (event) event.preventDefault()
        if (saving || !editor) return
        const editorMode = editor.mode
        const editOriginalKey = editorMode === 'edit' ? connectionNameKey(editor.originalName) : ''
        setShowContextError(false)
        const baseSnapshot = form.getSnapshot()
        if (baseSnapshot.status !== 'ready' || baseSnapshot.writable === false) {
          setSaveMessage({ tone: 'error', text: t('settingsUnavailable') })
          return
        }
        const baseState = connectionStateFromSnapshot(baseSnapshot)
        const otherNames = baseState.connections
          .filter(entry => !(editorMode === 'edit' && connectionNameKey(entry.connectionName) === editOriginalKey))
          .map(entry => entry.connectionName)
        const checked = validateDraft(draft, t, { otherNames })
        if (checked.error) {
          setSaveMessage({ tone: 'error', text: checked.error })
          return
        }
        if (draft.connectionName !== checked.values.connectionName || draft.kubeconfig !== checked.values.kubeconfig || draft.kubectlPath !== checked.values.kubectlPath) {
          setDraft(previous => ({
            ...previous,
            connectionName: checked.values.connectionName,
            kubeconfig: checked.values.kubeconfig,
            kubectlPath: checked.values.kubectlPath,
          }))
        }
        setSaving(true)
        setSaveMessage({ tone: 'idle', text: t('testingConnection') })
        try {
          // Do not persist a kubeconfig/kubectl pair whose context list cannot be read.
          const contextProbe = await loadContexts({ kubeconfig: checked.values.kubeconfig, kubectlPath: checked.values.kubectlPath })
          if (!contextProbe || contextProbe.ok !== true) {
            setShowContextError(true)
            setSaveMessage({ tone: 'error', text: t('saveBlockedContexts') })
            return
          }
          setSaveMessage({ tone: 'idle', text: t('saving') })
          const editingCurrent = editorMode === 'edit' && editOriginalKey === connectionNameKey(baseState.currentName)
          const isNew = editorMode === 'new'
          let nextConnections = rememberHistory(baseState.connections, checked.values, editorMode === 'edit' ? editor.originalName : '')
          if (!isNew && !editingCurrent && baseState.current) {
            const activeKey = connectionNameKey(baseState.current.connectionName)
            if (!nextConnections.some(entry => connectionNameKey(entry.connectionName) === activeKey)) {
              nextConnections = [...nextConnections, connectionFromValues(baseState.current)].slice(0, HISTORY_LIMIT)
            }
          }
          const historyValue = serializeHistory(nextConnections)
          let ops
          if (editorMode === 'edit' && !editingCurrent) {
            ops = [{ op: 'set', path: ['kubeconfigHistory'], value: historyValue }]
          } else {
            ops = buildOps(baseSnapshot.value, checked.values)
            ops.push({ op: 'set', path: ['kubeconfigHistory'], value: historyValue })
          }
          let accepted = false
          try {
            accepted = await form.mutate(ops, baseSnapshot.revision)
          } catch (error) {
            setSaveMessage({ tone: 'error', text: t('saveFailed', { message: errorMessage(error, t) }) })
            return
          }
          if (!accepted) {
            const latest = form.getSnapshot()
            if (latest.status === 'ready') setSnapshot(latest)
            setSaveMessage({ tone: 'error', text: t('saveConflict') })
            return
          }
          const savedAt = Date.now()
          const nextSnapshot = form.getSnapshot()
          if (nextSnapshot.status === 'ready') setSnapshot(nextSnapshot)
          setShowContextError(false)
          setHistoryOpen(false)
          setSaveMessage({ tone: 'success', text: t('savedClosing') })
          if (editorMode === 'edit' && !editingCurrent) {
            await new Promise(resolve => setTimeout(resolve, SAVED_CLOSE_DELAY_MS))
            setEditor(null)
            setSaveMessage(null)
            setSettingsOpen(true)
            void loadContexts()
            return
          }
          const previousConfig = configFromValue(baseSnapshot.value)
          const targetChanged = pathKey(previousConfig.kubeconfig) !== pathKey(checked.values.kubeconfig)
            || previousConfig.context.trim() !== checked.values.context
          const defaultNamespaceChanged = previousConfig.namespace.trim() !== checked.values.namespace.trim()
          let nextNamespace = selectedNamespaceRef.current
          if (isNew || targetChanged || defaultNamespaceChanged) {
            nextNamespace = ''
            namespaceTouchedRef.current = false
            setSelectedNamespace('')
            selectedNamespaceRef.current = ''
            setLogTarget(null)
          }
          setSettingsOpen(true)
          const refreshResult = await refreshAll(nextNamespace)
          setShowContextError(Boolean(refreshResult.contexts && refreshResult.contexts.ok === false))
          const remainingCloseDelay = SAVED_CLOSE_DELAY_MS - (Date.now() - savedAt)
          if (remainingCloseDelay > 0) await new Promise(resolve => setTimeout(resolve, remainingCloseDelay))
          setEditor(null)
          setSaveMessage(null)
        } finally {
          setSaving(false)
        }
      }

      const configReady = snapshot.status === 'ready' && snapshot.writable !== false
      const inputsDisabled = !configReady || saving || historyBusy !== null
      const historyActionsDisabled = !configReady || saving || historyBusy !== null || Boolean(editor)
      const resetAvailable = Boolean(editor) && !sameDraft(draft, editorBaseDraft)
      const connection = overview ? overview.connection : null
      const connected = Boolean(connection && connection.ok)
      const connectionTone = connection ? (connection.ok ? 'success' : 'error') : (loading ? 'idle' : 'error')
      const connectionLabel = !overview ? (loadError ? t('statusUnavailable') : loading ? t('statusChecking') : t('statusDisconnected')) : connection.ok ? t('statusConnected') : t('statusDisconnected')
      const nodeData = connection ? connection.nodes : null
      const hasNodeData = connected && nodeData && !nodeData.error && typeof nodeData.total === 'number'
      const hasPods = connected && overview && !overview.pods.error
      const hasDeployments = connected && overview && !overview.deployments.error
      const hasNamespaces = connected && overview && !overview.namespaces.error
      const namespaceItems = overview && Array.isArray(overview.namespaces.items) ? overview.namespaces.items : []
      const draftKubeconfigKey = pathKey(draft.kubeconfig.trim())
      const contextListMatchesDraft = contextsKey !== null && contextsKey === draftKubeconfigKey
      const contextListMatchesActive = contextsKey !== null && contextsKey === activeKubeconfigKey
      const contextItems = contextListMatchesDraft && contexts && contexts.ok && Array.isArray(contexts.items) ? contexts.items : []
      const contextNames = contextItems.map(item => item.name)
      const effectiveContext = contextListMatchesDraft && contexts && contexts.ok && typeof contexts.effective === 'string' ? contexts.effective : ''
      const effectiveActiveContext = contextListMatchesActive && contexts && contexts.ok && typeof contexts.effective === 'string' ? contexts.effective : ''
      const contextDefault = effectiveContext
      const contextOptions = contextNames.map(name => ({ value: name, label: name }))
      if (draft.context && !contextOptions.some(option => option.value === draft.context)) contextOptions.push({ value: draft.context, label: draft.context })
      if (contextDefault && !contextOptions.some(option => option.value === contextDefault)) contextOptions.push({ value: contextDefault, label: contextDefault })
      const contextSelectValue = draft.context || contextDefault
      const contextError = showContextError && contextListMatchesDraft && contexts && contexts.ok === false ? t('contextsError') : null
      const namespaceOptions = namespaceItems.map(name => ({ value: name, label: name }))
      if (selectedNamespace && !namespaceItems.includes(selectedNamespace)) namespaceOptions.push({ value: selectedNamespace, label: selectedNamespace })
      namespaceOptions.push({ value: '', label: t('allNamespaces') })
      const namespaceFilterControl = (key) => {
        const id = `dsh-k8s-namespace-filter-${key}`
        return h('div', { className: 'dsh-k8s-filter' },
          h('label', { htmlFor: id }, t('namespaceFilter')),
          h('select', {
            id, className: 'dsh-k8s-select', value: selectedNamespace, disabled: !overview || !connected || loading || saving,
            onChange: event => onFilterNamespace(event.target.value),
          }, namespaceOptions.map(option => h('option', { key: option.value || '__all', value: option.value }, option.label))))
      }
      const sectionToggleButton = (key, labelKey) => {
        const open = Boolean(openSections[key])
        const label = t(open ? 'collapseSection' : 'expandSection', { section: t(labelKey) })
        return h('button', {
          type: 'button', className: 'dsh-k8s-section-toggle',
          'aria-expanded': open ? 'true' : 'false', 'aria-controls': `dsh-k8s-${key}-body`,
          'aria-label': label, title: label,
          onClick: () => setOpenSections(previous => ({ ...previous, [key]: !previous[key] })),
        },
        h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('path', { d: 'm6 9 6 6 6-6' })))
      }
      const filePickerAvailable = hostFilePickerAvailable()
      const pathPickerButton = (labelKey, onClick) => filePickerAvailable ? h('button', {
        type: 'button', className: 'dsh-k8s-btn dsh-k8s-path-btn',
        disabled: inputsDisabled, title: t(labelKey), 'aria-label': t(labelKey), onClick,
      },
      h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' })),
      h('span', null, t('pickFile'))) : null
      const pathPickerNote = !filePickerAvailable ? h('p', { id: 'dsh-k8s-path-picker-note', className: 'dsh-k8s-path-note', role: 'note' },
        h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
          h('circle', { cx: 8, cy: 8, r: 6.5, stroke: 'currentColor', strokeWidth: 1.25 }),
          h('path', { d: 'M8 7.2v3.4', stroke: 'currentColor', strokeWidth: 1.35, strokeLinecap: 'round' }),
          h('circle', { cx: 8, cy: 5.2, r: 0.8, fill: 'currentColor' })),
        h('span', null, t('pathPickerNote'))) : null
      const pendingDeleteIsActive = pendingDeleteName !== null && connectionNameKey(pendingDeleteName) === connectionNameKey(currentConnectionName)
      const contextRefreshButton = h('button', {
        type: 'button', className: 'dsh-k8s-refresh-btn',
        title: t('contextRefresh'), 'aria-label': t('contextRefresh'),
        disabled: contextsLoading || inputsDisabled,
        'data-loading': contextsLoading ? 'true' : undefined,
        onClick: () => { void reloadContexts() },
      },
      h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M21 12a9 9 0 0 1-15.5 6.3L3 16' }),
        h('path', { d: 'M3 12a9 9 0 0 1 15.5-6.3L21 8' }),
        h('path', { d: 'M21 3v5h-5' }),
        h('path', { d: 'M3 21v-5h5' })))
      const kubeconfigHistoryAction = h('span', { className: 'dsh-k8s-history-menu' },
        historyOpen ? h('div', { className: 'dsh-k8s-history-backdrop', onMouseDown: () => setHistoryOpen(false) }) : null,
        h('button', {
          type: 'button', className: 'dsh-k8s-label-btn dsh-k8s-history-trigger',
          disabled: historyActionsDisabled,
          'aria-expanded': historyOpen ? 'true' : 'false', 'aria-controls': 'dsh-k8s-history-popover', 'aria-haspopup': 'dialog',
          onClick: () => setHistoryOpen(value => !value),
        },
        h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('path', { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' }),
          h('path', { d: 'M3 3v5h5' }),
          h('path', { d: 'M12 7v5l4 2' })),
        h('span', null, t('historyEntry'))),
        historyOpen ? h('div', {
          id: 'dsh-k8s-history-popover', className: 'dsh-k8s-history-popover', role: 'dialog', 'aria-label': t('historyListLabel'),
        },
        history.length > 0 ? h('p', { className: 'dsh-k8s-history-popover-note' }, t('historyPopoverHint')) : null,
        history.length > 0 ? h('div', { className: 'dsh-k8s-kubeconfig-list', role: 'list' },
          history.map(entry => {
            const entryKey = connectionNameKey(entry.connectionName)
            const inUse = entryKey !== '' && entryKey === connectionNameKey(currentConnectionName)
            const entryContext = entry.context || (inUse ? effectiveActiveContext : '') || t('contextUnset')
            return h('div', {
              key: entryKey, role: 'listitem', className: 'dsh-k8s-kubeconfig-item',
              'data-current': inUse ? 'true' : undefined,
            },
            h('button', {
              type: 'button', className: 'dsh-k8s-kubeconfig-item-main dsh-k8s-kubeconfig-item-pick',
              disabled: inputsDisabled, title: t('historyLoadHint'), 'aria-label': t('historyLoadLabel', { name: entry.connectionName }),
              onClick: () => { void onLoadHistoryEntry(entry) },
            },
              h('div', { className: 'dsh-k8s-kubeconfig-item-title-row' },
                h('span', { className: 'dsh-k8s-kubeconfig-item-name' }, entry.connectionName),
                inUse ? h('span', { className: 'dsh-k8s-kubeconfig-item-tag' }, t('historyCurrent')) : null),
              h('div', { className: 'dsh-k8s-kubeconfig-item-meta' },
                `${t('historyContext')}: ${entryContext} · ${t('historyNamespace')}: ${entry.namespace || t('namespacePlaceholder')}`)),
            h('div', { className: 'dsh-k8s-kubeconfig-item-actions' },
              h('button', {
                type: 'button', className: 'dsh-k8s-kubeconfig-edit',
                disabled: inputsDisabled,
                title: t('historyEditHint'),
                'aria-label': t('historyEditLabel', { name: entry.connectionName }),
                onClick: () => openEditConnection(entry),
              }, h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                h('path', { d: 'M12 20h9' }),
                h('path', { d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z' }))),
              h('button', {
                type: 'button', className: 'dsh-k8s-kubeconfig-delete',
                disabled: inputsDisabled,
                title: t('historyHint'),
                'aria-label': t('historyDeleteLabel', { name: entry.connectionName }),
                onClick: () => setPendingDeleteName(entry.connectionName),
              }, historyBusy === entryKey ? '…' : '×')))
          })) : h('p', { className: 'dsh-k8s-empty dsh-k8s-history-empty' }, t('historyEmpty'))) : null)
      const addConnectionButton = h('button', {
        type: 'button', className: 'dsh-k8s-label-btn dsh-k8s-add-connection',
        disabled: historyActionsDisabled,
        title: t('newConnection'), 'aria-label': t('newConnection'),
        onClick: openNewConnection,
      },
      h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M12 5v14' }),
        h('path', { d: 'M5 12h14' })),
      h('span', null, t('newConnection')))
      const currentContextDisplay = currentConnection
        ? (currentConnection.context || effectiveActiveContext || t('contextAutoValue'))
        : ''
      const timeText = lastLoadedAt ? formatClock(lastLoadedAt) : ''
      const checking = loading && !overview

      const fact = (label, value) => h('div', { className: 'dsh-k8s-fact' },
        h('dt', null, label),
        h(FactValue, {
          value,
          mono: Boolean(value && value !== '—' && [t('context'), t('apiServer'), t('kubectlLabel'), t('kubeconfigLabel')].includes(label)),
        }))
      const summaryFact = (label, value, options = {}) => h('div', { className: `dsh-k8s-current-item${options.wide ? ' dsh-k8s-current-wide' : ''}` },
        h('dt', null, label),
        h('dd', { className: options.mono ? 'dsh-k8s-mono' : undefined }, value || '—'))

      const nodes = nodeData && Array.isArray(nodeData.items) ? nodeData.items : []
      const deployments = overview && Array.isArray(overview.deployments.items) ? overview.deployments.items : []
      const pods = overview && Array.isArray(overview.pods.items) ? overview.pods.items : []
      const currentInfoCard = currentConnection
        ? h('div', { className: 'dsh-k8s-current-card' },
          h('div', { className: 'dsh-k8s-current-head' },
            h('span', { className: 'dsh-k8s-current-kicker' }, t('currentConnection')),
            h('strong', { className: 'dsh-k8s-current-name' }, currentConnection.connectionName)),
          h('dl', { className: 'dsh-k8s-current-grid' },
            summaryFact(t('kubeconfigLabel'), currentConnection.kubeconfig, { wide: true, mono: true }),
            summaryFact(t('kubectlLabel'), currentConnection.kubectlPath, { wide: true, mono: true }),
            summaryFact(t('contextLabel'), currentContextDisplay, { mono: Boolean(currentConnection.context || effectiveActiveContext) }),
            summaryFact(t('namespaceLabel'), currentConnection.namespace || t('namespacePlaceholder')),
            summaryFact(t('allowMutations'), t(currentConnection.allowMutations ? 'valueOn' : 'valueOff')),
            summaryFact(t('allowExec'), t(currentConnection.allowExec ? 'valueOn' : 'valueOff')),
            summaryFact(t('timeoutLabel'), String(currentConnection.timeoutSeconds)),
            summaryFact(t('maxOutputLabel'), String(currentConnection.maxOutputBytes))))
        : h('div', { className: 'dsh-k8s-empty' }, t('currentConnectionEmpty'))
      const settingsContent = h('div', { className: 'dsh-k8s-settings-content' },
        !snapshot.writable ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'info' }, t('settingsReadOnly')) : null,
        connectionNotice ? h('p', { className: 'dsh-k8s-save-status dsh-k8s-settings-notice', 'data-tone': connectionNotice.tone, role: 'status', 'aria-live': 'polite' }, connectionNotice.text) : null,
        currentInfoCard)
      const settingsBody = settingsOpen
        ? snapshot.status === 'unavailable' ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'warn', role: 'alert' }, t('settingsUnavailable'))
          : snapshot.status !== 'ready' ? h('p', { className: 'dsh-k8s-section-subtitle', role: 'status' }, t('loadingSettings'))
            : settingsContent
        : null

      const connectionEditor = editor ? h('div', {
        className: 'dsh-k8s-modal-backdrop dsh-k8s-editor-backdrop',
        onMouseDown: event => { if (event.target === event.currentTarget && !saving) closeEditor() },
      },
      h('div', {
        className: 'dsh-k8s-modal dsh-k8s-editor-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dsh-k8s-editor-title',
      },
      h('div', { className: 'dsh-k8s-editor-head' },
        h('div', null,
          h('h3', { id: 'dsh-k8s-editor-title', className: 'dsh-k8s-modal-title' }, t(editor.mode === 'new' ? 'newConnection' : 'editConnection')),
          h('p', { className: 'dsh-k8s-section-subtitle' }, t(editor.mode === 'new' ? 'newConnectionSubtitle' : 'editConnectionSubtitle'))),
        h('button', {
          type: 'button', className: 'dsh-k8s-editor-close', disabled: saving,
          title: t('closeEditor'), 'aria-label': t('closeEditor'), onClick: closeEditor,
        }, h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
          h('path', { d: 'M18 6 6 18' }), h('path', { d: 'm6 6 12 12' })))),
      h('form', { className: 'dsh-k8s-form dsh-k8s-editor-form', onSubmit, noValidate: true },
        h('div', { className: 'dsh-k8s-grid' },
          h(Field, { t, id: 'dsh-k8s-connection-name', label: t('connectionNameLabel'), help: t('connectionNameHelp'), wide: true, required: true },
            h('input', {
              id: 'dsh-k8s-connection-name', className: 'dsh-k8s-input', type: 'text', value: draft.connectionName,
              placeholder: t('connectionNamePlaceholder'), spellCheck: false, autoComplete: 'off', disabled: inputsDisabled,
              'aria-describedby': 'dsh-k8s-connection-name-help', 'aria-required': 'true', autoFocus: true,
              onChange: event => editField('connectionName', event.target.value),
            })),
          h(Field, {
            t, id: 'dsh-k8s-kubectl', label: t('kubectlLabel'), required: true, wide: true,
            help: h('span', null, t('kubectlHelp'), ' ', t('kubectlDownloadPrefix'),
              h('a', { href: KUBECTL_DOWNLOAD_URL, target: '_blank', rel: 'noopener noreferrer' }, KUBECTL_DOWNLOAD_URL)),
          },
            h('div', { className: 'dsh-k8s-file-row' },
              h('input', {
                id: 'dsh-k8s-kubectl', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text', value: draft.kubectlPath,
                placeholder: t('kubectlPlaceholder'), spellCheck: false, autoComplete: 'off', disabled: inputsDisabled,
                'aria-describedby': filePickerAvailable ? 'dsh-k8s-kubectl-help' : 'dsh-k8s-kubectl-help dsh-k8s-path-picker-note',
                'aria-required': 'true',
                onChange: event => editField('kubectlPath', event.target.value),
              }),
              pathPickerButton('pickKubectlFile', pickKubectlFile),
              h('input', {
                id: 'dsh-k8s-kubectl-file', ref: kubectlFileRef, type: 'file',
                className: 'dsh-k8s-sr-only', tabIndex: -1, 'aria-hidden': true, onChange: onKubectlFileChange,
              }))),
          h(Field, { t, id: 'dsh-k8s-kubeconfig', label: t('kubeconfigLabel'), help: t('kubeconfigHelp'), wide: true, required: true },
            h('div', { className: 'dsh-k8s-file-row' },
              h('input', {
                id: 'dsh-k8s-kubeconfig', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text', value: draft.kubeconfig,
                placeholder: t('kubeconfigPlaceholder'), spellCheck: false, autoComplete: 'off', disabled: inputsDisabled,
                'aria-describedby': filePickerAvailable ? 'dsh-k8s-kubeconfig-help' : 'dsh-k8s-kubeconfig-help dsh-k8s-path-picker-note',
                'aria-required': 'true',
                onChange: event => editField('kubeconfig', event.target.value),
              }),
              pathPickerButton('pickKubeconfigFile', pickKubeconfigFile),
              h('input', {
                id: 'dsh-k8s-kubeconfig-file', ref: kubeconfigFileRef, type: 'file',
                className: 'dsh-k8s-sr-only', tabIndex: -1, 'aria-hidden': true, onChange: onKubeconfigFileChange,
              }))),
          pathPickerNote,
          h(Field, { t, id: 'dsh-k8s-context', label: t('contextLabel'), help: t('contextHelp'), labelExtra: contextRefreshButton, error: contextError || undefined },
            h('div', { className: 'dsh-k8s-context-row' },
              h('select', {
                id: 'dsh-k8s-context', className: 'dsh-k8s-select', value: contextSelectValue, disabled: inputsDisabled,
                'data-muted': contextSelectValue === '' ? 'true' : undefined,
                'aria-describedby': contextError ? 'dsh-k8s-context-help dsh-k8s-context-error' : 'dsh-k8s-context-help',
                onChange: event => editField('context', event.target.value),
              },
              contextSelectValue === '' ? h('option', { value: '', disabled: true, style: { color: 'var(--dsw-alias-label-secondary)' } }, t('contextSelectPlaceholder')) : null,
              contextOptions.map(option => h('option', { key: option.value, value: option.value }, option.label))))),
          h(Field, { t, id: 'dsh-k8s-namespace', label: t('namespaceLabel'), help: t('namespaceHelp') },
            h('input', {
              id: 'dsh-k8s-namespace', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text', value: draft.namespace,
              placeholder: t('namespacePlaceholder'), spellCheck: false, autoComplete: 'off', disabled: inputsDisabled,
              'aria-describedby': 'dsh-k8s-namespace-help',
              onChange: event => editField('namespace', event.target.value),
            }))),
        h('div', { className: 'dsh-k8s-switch-grid' },
          h(Switch, {
            t, id: 'dsh-k8s-allow-mutations', checked: !!draft.allowMutations, disabled: inputsDisabled, label: t('allowMutations'), help: t('allowMutationsHelp'),
            onChange: value => {
              setDraft(previous => ({ ...previous, allowMutations: value, allowExec: value ? previous.allowExec : false }))
              setShowContextError(false)
              setSaveMessage(null)
            },
          }),
          h(Switch, {
            t, id: 'dsh-k8s-allow-exec', checked: !!draft.allowExec, disabled: inputsDisabled || !draft.allowMutations, label: t('allowExec'), help: t('allowExecHelp'),
            onChange: value => editField('allowExec', value),
          })),
        h('div', { className: 'dsh-k8s-limits' },
          h('h3', { className: 'dsh-k8s-limits-title' }, t('limits')),
          h('div', { className: 'dsh-k8s-grid' },
            h(Field, { t, id: 'dsh-k8s-timeout', label: t('timeoutLabel'), help: t('timeoutHelp') },
              h('input', {
                id: 'dsh-k8s-timeout', className: 'dsh-k8s-input', type: 'number', min: 5, max: 300, step: 1, value: draft.timeoutSeconds,
                disabled: inputsDisabled, 'aria-describedby': 'dsh-k8s-timeout-help',
                onChange: event => editField('timeoutSeconds', event.target.value),
              })),
            h(Field, { t, id: 'dsh-k8s-max-output', label: t('maxOutputLabel'), help: t('maxOutputHelp') },
              h('input', {
                id: 'dsh-k8s-max-output', className: 'dsh-k8s-input', type: 'number', min: 4096, max: 262144, step: 1, value: draft.maxOutputBytes,
                disabled: inputsDisabled, 'aria-describedby': 'dsh-k8s-max-output-help',
                onChange: event => editField('maxOutputBytes', event.target.value),
              })))),
        h('div', { className: 'dsh-k8s-form-foot dsh-k8s-editor-foot' },
          h('button', { type: 'submit', className: 'dsh-k8s-btn dsh-k8s-btn-primary', disabled: inputsDisabled || saving, 'aria-busy': saving ? 'true' : 'false' },
            saving ? (saveClosing ? t('saved') : t('testingConnection')) : dirty ? t('saveAndTest') : t('testConnection')),
          h('button', { type: 'button', className: 'dsh-k8s-btn', onClick: onReset, disabled: inputsDisabled || !resetAvailable }, t('reset')),
          h('button', { type: 'button', className: 'dsh-k8s-btn', onClick: closeEditor, disabled: saving }, t('cancel')),
          dirty && !saving ? h('span', { className: 'dsh-k8s-save-status', 'data-tone': 'idle', role: 'status' }, t('unsaved')) : null,
          saveMessage ? h('span', { className: 'dsh-k8s-save-status', 'data-tone': saveMessage.tone, role: 'status', 'aria-live': 'polite' }, saveMessage.text) : null)))) : null

      return h('div', { className: 'dsh-k8s-page' },
        h('style', null, css),
        h('div', { className: 'dsh-k8s-shell' },
          h('header', { className: 'dsh-k8s-header' },
            h('div', { className: 'dsh-k8s-brand' },
              h('div', { className: 'dsh-k8s-brand-mark', 'aria-hidden': true }, h(SidebarIcon, { size: 26 })),
              h('div', { className: 'dsh-k8s-brand-copy' },
                h('div', { className: 'dsh-k8s-eyebrow' }, t('eyebrow')),
                h('h1', { className: 'dsh-k8s-title' }, t('title')),
                h('p', { className: 'dsh-k8s-subtitle' }, t('subtitle')))),
            h('div', { className: 'dsh-k8s-header-tools' },
              h(SidebarVisibilityControl, { t, form }))),

          h('section', { id: 'dsh-k8s-settings', className: 'dsh-k8s-card dsh-k8s-settings-card', 'data-open': settingsOpen ? 'true' : 'false' },
            h('div', { className: 'dsh-k8s-settings-head dsh-k8s-history-anchor' },
              h('div', { className: 'dsh-k8s-label-row' },
                h('h2', { className: 'dsh-k8s-section-title' }, t('connectionSettings')),
                h(InfoTip, { t, id: 'dsh-k8s-settings-help', label: t('connectionSettings'), text: t('connectionSettingsHint') }),
                kubeconfigHistoryAction,
                addConnectionButton),
              h('button', {
                type: 'button', className: 'dsh-k8s-settings-toggle',
                'aria-expanded': settingsOpen ? 'true' : 'false', 'aria-controls': 'dsh-k8s-settings-body',
                'aria-label': t(settingsOpen ? 'collapseSettings' : 'expandSettings'),
                title: t(settingsOpen ? 'collapseSettings' : 'expandSettings'),
                onClick: () => setSettingsOpen(value => !value),
              },
              h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                h('path', { d: 'm6 9 6 6 6-6' })))),
            h('div', { id: 'dsh-k8s-settings-body', className: 'dsh-k8s-settings-body', hidden: settingsOpen ? undefined : true },
              settingsBody)),
          h('section', { className: 'dsh-k8s-card dsh-k8s-status-card', 'data-tone': connectionTone, 'aria-busy': checking ? 'true' : 'false' },
            h('div', { className: 'dsh-k8s-status-head' },
              h('div', { className: 'dsh-k8s-status-label' },
                currentConnectionName
                  ? h('span', { className: 'dsh-k8s-status-title' }, currentConnectionName) : null,
                h('span', { className: 'dsh-k8s-pill', 'data-tone': connectionTone },
                  h('span', { className: 'dsh-k8s-dot', 'aria-hidden': true }), connectionLabel),
                h('button', {
                  type: 'button', className: 'dsh-k8s-btn dsh-k8s-btn-sm dsh-k8s-status-refresh',
                  onClick: onRefresh, disabled: loading || saving, 'aria-busy': loading ? 'true' : 'false',
                }, loading ? t('refreshing') : t('refresh'))),
              h('div', { className: 'dsh-k8s-status-side' },
                h('span', { className: 'dsh-k8s-status-time' }, timeText ? t('updatedAt', { time: timeText }) : ''),
                h('button', {
                  type: 'button', className: 'dsh-k8s-status-toggle',
                  'aria-expanded': detailsOpen ? 'true' : 'false', 'aria-controls': 'dsh-k8s-status-details',
                  'aria-label': t(detailsOpen ? 'collapseDetails' : 'expandDetails'),
                  title: t(detailsOpen ? 'collapseDetails' : 'expandDetails'),
                  onClick: () => setDetailsOpen(value => !value),
                },
                h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
                  h('path', { d: 'm6 9 6 6 6-6' }))))),
            h('div', { id: 'dsh-k8s-status-details', className: 'dsh-k8s-status-details', hidden: detailsOpen ? undefined : true },
              detailsOpen ? (connection ? h('dl', { className: 'dsh-k8s-facts' },
                fact(t('context'), connection.context && connection.context.effective ? connection.context.effective : '—'),
                fact(t('cluster'), connection.cluster && connection.cluster.name ? connection.cluster.name : '—'),
                fact(t('apiServer'), connection.cluster && connection.cluster.server ? connection.cluster.server : '—'),
                fact(t('nodesFact'), hasNodeData ? `${nodeData.ready} / ${nodeData.total}` : '—'),
                fact(t('kubectlLabel'), connection.kubectl && connection.kubectl.ok ? connection.kubectl.path : '—'),
                fact(t('kubeconfigLabel'), connection.kubeconfig && connection.kubeconfig.ok ? (connection.kubeconfig.source === 'configured' ? connection.kubeconfig.path : connection.kubeconfig.path || t('kubeconfigPlaceholder')) : '—'),
                fact(t('serverVersion'), connection.cluster && connection.cluster.serverVersion ? connection.cluster.serverVersion : '—'))
                : checking ? h('p', { className: 'dsh-k8s-section-subtitle', role: 'status' }, t('statusChecking')) : null) : null),
            connection && !connection.ok ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'error', role: 'alert' },
              h('div', { className: 'dsh-k8s-alert-title' }, t('statusDisconnected')),
              connection.error ? h('div', null, connection.error) : null,
              connection.hint ? h('div', { className: 'dsh-k8s-muted' }, connection.hint) : null,
              h('div', { className: 'dsh-k8s-muted' }, connection.kubectl && !connection.kubectl.ok ? t('fixKubectlHint') : t('noConnectionHint'))) : null,
            loadError ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'error', role: 'alert' },
              h('div', { className: 'dsh-k8s-alert-title' }, t('refreshFailed', { message: loadError }))) : null),

          h('div', { className: 'dsh-k8s-summary' },
            h(SummaryCard, { t, label: t('nodesReady'), value: hasNodeData ? `${nodeData.ready} / ${nodeData.total}` : '—', note: t('nodesReadyHint') }),
            h(SummaryCard, { t, label: t('podsRunning'), value: hasPods ? `${overview.pods.ready} / ${overview.pods.total}` : '—', note: t('podsRunningHint') }),
            h(SummaryCard, { t, label: t('deploymentsReady'), value: hasDeployments ? `${overview.deployments.ready} / ${overview.deployments.total}` : '—', note: t('deploymentsReadyHint') }),
            h(SummaryCard, { t, label: t('namespaces'), value: hasNamespaces ? String(overview.namespaces.total) : '—', note: t('namespacesHint') })),

          h('section', { className: 'dsh-k8s-card dsh-k8s-section-card' },
            h('div', { className: 'dsh-k8s-toolbar' },
              h('div', { className: 'dsh-k8s-toolbar-left' },
                h('h2', { className: 'dsh-k8s-section-title' }, t('nodes')),
                h('span', { className: 'dsh-k8s-count' }, hasNodeData ? `${nodeData.ready} / ${nodeData.total}` : '')),
              h('div', { className: 'dsh-k8s-toolbar-right' }, sectionToggleButton('nodes', 'nodes'))),
            h('div', { id: 'dsh-k8s-nodes-body', className: 'dsh-k8s-section-body', hidden: !openSections.nodes },
              nodeData && nodeData.error ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'error', role: 'alert' },
                t('sectionError', { section: t('nodes'), message: nodeData.error }),
                nodeData.hint ? h('div', { className: 'dsh-k8s-muted' }, nodeData.hint) : null)
                : checking ? h('div', { className: 'dsh-k8s-empty' }, t('reading'))
                  : !connected ? h('div', { className: 'dsh-k8s-empty' }, t('viewNeedsConnection'))
                    : nodes.length === 0 ? h('div', { className: 'dsh-k8s-empty' }, t('noNodes'))
                  : h('div', { className: 'dsh-k8s-table-wrap', tabIndex: 0, role: 'region', 'aria-label': t('nodes') },
                    h('table', { className: 'dsh-k8s-table' },
                      h('thead', null, h('tr', null,
                        h('th', { scope: 'col' }, t('colNode')), h('th', { scope: 'col' }, t('colStatus')), h('th', { scope: 'col' }, t('colRoles')),
                        h('th', { scope: 'col' }, t('colVersion')), h('th', { scope: 'col' }, t('colIP')))),
                      h('tbody', null, nodes.map(node => h('tr', { key: node.name },
                        h('td', { className: 'dsh-k8s-name' }, node.name),
                        h('td', null, h('span', { className: 'dsh-k8s-pill', 'data-tone': node.ready ? 'success' : 'error' },
                          h('span', { className: 'dsh-k8s-dot', 'aria-hidden': true }), node.ready ? t('nodeReady') : t('nodeNotReady'))),
                        h('td', null, Array.isArray(node.roles) ? node.roles.join(', ') : ''),
                        h('td', null, node.version || '—'),
                        h('td', { className: 'dsh-k8s-mono' }, node.internalIP || '—')))))),
              nodeData && !nodeData.error && nodeData.truncated ? h('p', { className: 'dsh-k8s-truncated' }, t('rowsTruncated')) : null)),

          h('section', { className: 'dsh-k8s-card dsh-k8s-section-card' },
            h('div', { className: 'dsh-k8s-toolbar' },
              h('div', { className: 'dsh-k8s-toolbar-left' },
                h('h2', { className: 'dsh-k8s-section-title' }, t('deployments')),
                h('span', { className: 'dsh-k8s-count' }, hasDeployments ? `${overview.deployments.ready} / ${overview.deployments.total}` : '')),
              h('div', { className: 'dsh-k8s-toolbar-right' },
                namespaceFilterControl('deployments'),
                sectionToggleButton('deployments', 'deployments'))),
            h('div', { id: 'dsh-k8s-deployments-body', className: 'dsh-k8s-section-body', hidden: !openSections.deployments },
              overview && overview.deployments.error ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'error', role: 'alert' },
                t('sectionError', { section: t('deployments'), message: overview.deployments.error }))
                : checking ? h('div', { className: 'dsh-k8s-empty' }, t('reading'))
                  : !connected ? h('div', { className: 'dsh-k8s-empty' }, t('viewNeedsConnection'))
                    : deployments.length === 0 ? h('div', { className: 'dsh-k8s-empty' }, t('noDeployments'))
                  : h('div', { className: 'dsh-k8s-table-wrap', tabIndex: 0, role: 'region', 'aria-label': t('deployments') },
                    h('table', { className: 'dsh-k8s-table' },
                      h('thead', null, h('tr', null,
                        h('th', { scope: 'col' }, t('colDeployment')), h('th', { scope: 'col' }, t('colNamespace')), h('th', { scope: 'col' }, t('colReady')), h('th', { scope: 'col' }, t('colState')))),
                      h('tbody', null, deployments.map(item => {
                        const badge = deploymentKey(item.state)
                        return h('tr', { key: `${item.namespace}/${item.name}` },
                          h('td', { className: 'dsh-k8s-name' }, item.name),
                          h('td', null, item.namespace),
                          h('td', null, `${item.ready} / ${item.desired}`),
                          h('td', null, h('span', { className: 'dsh-k8s-pill', 'data-tone': badge.tone },
                            h('span', { className: 'dsh-k8s-dot', 'aria-hidden': true }), t(badge.key))))
                      })))),
              overview && overview.deployments.truncated ? h('p', { className: 'dsh-k8s-truncated' }, t('rowsTruncated')) : null)),

          h('section', { className: 'dsh-k8s-card dsh-k8s-section-card' },
            h('div', { className: 'dsh-k8s-toolbar' },
              h('div', { className: 'dsh-k8s-toolbar-left' },
                h('h2', { className: 'dsh-k8s-section-title' }, t('pods')),
                h('span', { className: 'dsh-k8s-count' }, hasPods ? `${overview.pods.running} / ${overview.pods.total}` : '')),
              h('div', { className: 'dsh-k8s-toolbar-right' },
                namespaceFilterControl('pods'),
                sectionToggleButton('pods', 'pods'))),
            h('div', { id: 'dsh-k8s-pods-body', className: 'dsh-k8s-section-body', hidden: !openSections.pods },
              overview && overview.pods.error ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'error', role: 'alert' },
                t('sectionError', { section: t('pods'), message: overview.pods.error }))
                : checking ? h('div', { className: 'dsh-k8s-empty' }, t('reading'))
                  : !connected ? h('div', { className: 'dsh-k8s-empty' }, t('viewNeedsConnection'))
                    : pods.length === 0 ? h('div', { className: 'dsh-k8s-empty' }, t('noPods'))
                  : h('div', { className: 'dsh-k8s-table-wrap', tabIndex: 0, role: 'region', 'aria-label': t('pods') },
                    h('table', { className: 'dsh-k8s-table' },
                      h('thead', null, h('tr', null,
                        h('th', { scope: 'col' }, t('colPod')), h('th', { scope: 'col' }, t('colNamespace')), h('th', { scope: 'col' }, t('colStatus')),
                        h('th', { scope: 'col' }, t('colReady')), h('th', { scope: 'col' }, t('colRestarts')), h('th', { scope: 'col' }, t('colNode')), h('th', { scope: 'col' }, t('colLogs')))),
                      h('tbody', null, pods.map(pod => {
                        const phase = phaseKey(pod.phase)
                        const tone = phase.tone === 'success' && pod.ready < pod.containers ? 'warn' : phase.tone
                        const key = `${pod.namespace}/${pod.name}`
                        const logsOpen = Boolean(logTarget && logTarget.rowKey === key)
                        return h('tr', { key },
                          h('td', { className: 'dsh-k8s-name' }, pod.name),
                          h('td', null, pod.namespace),
                          h('td', null, h('span', { className: 'dsh-k8s-pill', 'data-tone': tone },
                            h('span', { className: 'dsh-k8s-dot', 'aria-hidden': true }), t(phase.key))),
                          h('td', null, `${pod.ready} / ${pod.containers}`),
                          h('td', null, String(pod.restarts ?? 0)),
                          h('td', null, pod.node || '—'),
                          h('td', null, h('button', {
                            type: 'button', className: 'dsh-k8s-link-btn', 'aria-label': `${t('logs')}: ${pod.namespace}/${pod.name}`,
                            'aria-expanded': logsOpen ? 'true' : 'false', 'aria-controls': logsOpen ? 'dsh-k8s-logs-panel' : undefined,
                            onClick: event => {
                              logTriggerRef.current = event.currentTarget
                              setLogTarget({ rowKey: key, namespace: pod.namespace, name: pod.name, containerNames: pod.containerNames || [] })
                            },
                          }, t('logs'))))
                      })))),
              overview && overview.pods.truncated ? h('p', { className: 'dsh-k8s-truncated' }, t('rowsTruncated')) : null,
              logTarget ? h(LogsPanel, {
                key: `${logTarget.namespace}/${logTarget.name}`, t, target: logTarget,
                onClose: () => {
                  const trigger = logTriggerRef.current
                  setLogTarget(null)
                  window.setTimeout(() => trigger?.focus?.(), 0)
                },
              }) : null)),

          h('p', { className: 'dsh-k8s-footer' }, t('footer'))),

          connectionEditor,

          pendingDeleteName !== null ? h('div', {
            className: 'dsh-k8s-modal-backdrop',
            onMouseDown: event => { if (event.target === event.currentTarget) setPendingDeleteName(null) },
          },
          h('div', {
            className: 'dsh-k8s-modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dsh-k8s-delete-title',
          },
          h('h3', { id: 'dsh-k8s-delete-title', className: 'dsh-k8s-modal-title' }, t('historyDeleteConfirmTitle')),
          h('p', { className: 'dsh-k8s-modal-body' }, t('historyDeleteConfirmBody')),
          h('code', { className: 'dsh-k8s-modal-path' }, pendingDeleteName),
          pendingDeleteIsActive ? h('p', { className: 'dsh-k8s-modal-warning' }, t('historyDeleteActiveWarning')) : null,
          h('div', { className: 'dsh-k8s-modal-actions' },
            h('button', { type: 'button', className: 'dsh-k8s-btn', autoFocus: true, onClick: () => setPendingDeleteName(null) }, t('cancel')),
            h('button', { type: 'button', className: 'dsh-k8s-btn dsh-k8s-btn-danger', onClick: confirmDeleteHistory }, t('historyDelete'))))) : null)
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        ctx.effect(() => {
          const disposeEn = ctx.locale.register(NS, 'en', en)
          const disposeZh = ctx.locale.register(NS, 'zh', zh)
          return () => {
            disposeEn()
            disposeZh()
          }
        }, 'k8s-manager: dictionaries')

        const t = ctx.locale.bind(NS)
        const configForms = ctx.configForms ?? (ctx.get ? ctx.get('configForms') : undefined)
        if (!configForms || typeof configForms.get !== 'function') return
        const form = configForms.get(CONFIG_NAMESPACE)

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS,
        }, props => h(KubernetesPage, { ...props, form })))

        ctx.slots.inject('plugins.detail.actions', () => ctx.slots.register({
          name: 'plugins.detail.actions', id: `${CONFIG_NAMESPACE}-sidebar-visibility`, order: 20, locale: NS,
        }, props => {
          const subject = props.subject
          if (!subject || subject.kind !== 'bundle' || !subject.pkg || subject.pkg.name !== CONFIG_NAMESPACE) return null
          return h(SidebarVisibilityControl, { t: props.t || t, form })
        }))

        let disposeSidebar = null
        let sidebarShown = false
        const syncSidebarEntry = () => {
          const visible = showInSidebarFromSnapshot(form.getSnapshot())
          if (visible === sidebarShown) return
          sidebarShown = visible
          if (visible) {
            disposeSidebar = ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
              name: 'sidebar.panellist', id: PANEL_ID, order: 20, locale: NS,
              label: () => t('panel'),
            }, SidebarIcon))
          } else {
            if (typeof disposeSidebar === 'function') disposeSidebar()
            disposeSidebar = null
          }
        }
        ctx.effect(() => {
          syncSidebarEntry()
          const unsubscribe = form.subscribe(syncSidebarEntry)
          return () => {
            if (typeof unsubscribe === 'function') unsubscribe()
            if (typeof disposeSidebar === 'function') disposeSidebar()
            disposeSidebar = null
            sidebarShown = false
          }
        }, 'k8s-manager: sidebar visibility')
      },
    }
  },
})
