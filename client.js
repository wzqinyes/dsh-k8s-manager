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
      panel: 'Kubernetes',
      title: 'Kubernetes',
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
      hideSettings: 'Hide settings',
      connectionSettingsHint: 'Settings are saved in this DSH profile and apply to the next tool call. Each remembered kubeconfig path keeps its own context, kubectl path, namespace, switches, and limits; the last saved configuration is loaded on startup. The kubeconfig file stays on the DSH host; the plugin never opens or uploads it and shows only connection metadata (context, cluster, API server).',
      loadingSettings: 'Loading settings…',
      settingsUnavailable: 'The configuration form is not available in this window. Make sure the plugin is enabled, then reopen the Kubernetes page.',
      settingsReadOnly: 'Settings are read-only in this window.',
      kubeconfigLabel: 'Kubeconfig path',
      kubeconfigHelp: 'Pick a remembered path to load its saved context, kubectl path, namespace, switches, and limits. Choose “Enter a new kubeconfig path…” to start from defaults; Save & test applies the selection. Leave the default option empty to use KUBECONFIG or ~/.kube/config on the DSH host; relative paths resolve from the host home directory.',
      kubeconfigDefaultOption: 'Use KUBECONFIG / ~/.kube/config (empty path)',
      kubeconfigNewOption: 'Enter a new kubeconfig path…',
      kubeconfigNewLabel: 'New kubeconfig path',
      kubeconfigPlaceholder: 'e.g. ~/.kube/config or a full path to a kubeconfig file',
      contextLabel: 'Context',
      contextHelp: 'Leave empty to use the kubeconfig current-context. Contexts are read from the saved kubeconfig; save a new path first, then reload the list.',
      contextUseCurrent: 'Use kubeconfig current context',
      contextReload: 'Reload contexts',
      current: 'current',
      contextsError: 'Could not list contexts: {message}',
      kubectlLabel: 'kubectl executable',
      kubectlHelp: 'A full path is safest. On Windows choose kubectl.exe (batch .cmd wrappers are not executed). Leave empty to auto-detect kubectl from PATH.',
      kubectlDownloadPrefix: 'Official kubectl download and install: ',
      kubectlPlaceholder: 'kubectl (auto-detect from PATH)',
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
      saveAndTest: 'Save & test',
      testConnection: 'Test connection',
      saving: 'Saving…',
      reset: 'Reset',
      unsaved: 'Unsaved changes',
      savedConnected: 'Saved. The cluster is connected.',
      savedNotConnected: 'Saved. The connection is not available yet — review the connection error below.',
      checkedConnection: 'Connection checked.',
      saveConflict: 'Settings changed elsewhere or the write was refused. The latest values were loaded; review the draft and try again.',
      settingsChangedNotice: 'Settings changed elsewhere. Reset to load the latest values before saving.',
      saveFailed: 'Could not save settings: {message}',
      refreshFailed: 'Could not load cluster state: {message}',
      pageForbidden: 'This page is available only to the owner of this DSH session. Shared viewers cannot read cluster data through it.',
      validationTimeout: 'Timeout must be a whole number from 5 to 300 seconds.',
      validationMaxOutput: 'Max output must be a whole number from 4096 to 262144 bytes.',
      validationNamespace: 'Default namespace must be a lowercase Kubernetes namespace name (at most 63 characters), or empty.',
      validationContext: 'Context must not contain newlines and must be at most 253 characters.',
      validationKubeconfig: 'Enter a kubeconfig path, or choose the default KUBECONFIG option.',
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
      noConnectionHint: 'Set a kubeconfig path above and save. If DSH already has KUBECONFIG or ~/.kube/config, leave the path empty.',
      fixKubectlHint: 'Install kubectl or set the kubectl executable path above, then save and test.',
      viewNeedsConnection: 'Connect to the cluster to view this data.',
    }

    const zh = {
      panel: 'Kubernetes',
      title: 'Kubernetes',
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
      hideSettings: '收起设置',
      connectionSettingsHint: '设置保存在当前 DSH 配置中，在下一次工具调用时生效。每个历史 kubeconfig 路径都会记住各自的上下文、kubectl 路径、命名空间、开关和限制；启动时默认使用最后一次保存的配置。kubeconfig 文件始终留在 DSH 宿主机上；插件不会打开或上传该文件，只展示连接元数据（上下文、集群、API 服务器）。',
      loadingSettings: '正在加载设置…',
      settingsUnavailable: '当前窗口无法使用配置表单。请确认插件已启用，然后重新打开 Kubernetes 页面。',
      settingsReadOnly: '当前窗口的设置是只读的。',
      kubeconfigLabel: 'Kubeconfig 路径',
      kubeconfigHelp: '选择历史路径会带出该路径上次保存的上下文、kubectl 路径、命名空间、开关与限制；选择“输入新的 kubeconfig 路径…”会使用默认值，点击“保存并测试”后生效。选择默认选项（留空）则使用 DSH 宿主机上的 KUBECONFIG 或 ~/.kube/config，相对路径按宿主机用户主目录解析。',
      kubeconfigDefaultOption: '使用 KUBECONFIG / ~/.kube/config（留空）',
      kubeconfigNewOption: '输入新的 kubeconfig 路径…',
      kubeconfigNewLabel: '新的 kubeconfig 路径',
      kubeconfigPlaceholder: '例如 ~/.kube/config 或 kubeconfig 的完整路径',
      contextLabel: '上下文（Context）',
      contextHelp: '留空则使用 kubeconfig 的 current-context。上下文列表来自已保存的 kubeconfig；修改路径后请先保存，再重新加载列表。',
      contextUseCurrent: '使用 kubeconfig 当前上下文',
      contextReload: '重新加载上下文',
      current: '当前',
      contextsError: '无法读取上下文列表：{message}',
      kubectlLabel: 'kubectl 可执行文件',
      kubectlHelp: '建议填写完整路径。Windows 请选择 kubectl.exe（不会执行 .cmd 批处理包装器）。留空则从 PATH 自动查找 kubectl。',
      kubectlDownloadPrefix: 'kubectl 官方下载与安装：',
      kubectlPlaceholder: 'kubectl（从 PATH 自动查找）',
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
      saveAndTest: '保存并测试',
      testConnection: '测试连接',
      saving: '正在保存…',
      reset: '重置',
      unsaved: '有未保存的更改',
      savedConnected: '已保存，集群连接正常。',
      savedNotConnected: '已保存，但连接仍不可用——请查看下方的连接错误信息。',
      checkedConnection: '连接检查完成。',
      saveConflict: '设置已在其他地方被修改，或本次写入被拒绝；已加载最新值，请检查草稿后重试。',
      settingsChangedNotice: '设置已在其他地方被修改。请点击“重置”加载最新值后再保存。',
      saveFailed: '保存设置失败：{message}',
      refreshFailed: '无法加载集群状态：{message}',
      pageForbidden: '此页面仅对当前 DSH 会话的所有者开放；共享查看者无法通过它读取集群数据。',
      validationTimeout: '超时必须是 5 到 300 之间的整数秒。',
      validationMaxOutput: '最大输出必须是 4096 到 262144 之间的整数（字节）。',
      validationNamespace: '默认命名空间必须是合法的小写 Kubernetes 命名空间（最多 63 个字符），或留空。',
      validationContext: '上下文不能包含换行，且最多 253 个字符。',
      validationKubeconfig: '请输入 kubeconfig 路径，或选择默认的 KUBECONFIG 选项。',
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
      noConnectionHint: '请在上方填写 kubeconfig 路径并保存。如果 DSH 宿主机已经有 KUBECONFIG 或 ~/.kube/config，可以把路径留空。',
      fixKubectlHint: '请安装 kubectl，或在上方填写 kubectl 可执行文件路径，然后保存并测试。',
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
.dsh-k8s-page{height:100%;overflow-y:auto;box-sizing:border-box;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.55}
.dsh-k8s-page *{box-sizing:border-box}
.dsh-k8s-shell{display:flex;flex-direction:column;gap:16px;max-width:1140px;min-height:100%;margin:0 auto;padding:28px clamp(20px,4vw,48px) 48px}
html[data-platform='darwin'] .dsh-k8s-shell{padding-top:calc(28px + var(--dsh-frame-top-clearance,0px))}
.dsh-k8s-header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;flex-wrap:wrap}
.dsh-k8s-title{margin:0;font-size:20px;line-height:28px;font-weight:500;letter-spacing:-.01em}
.dsh-k8s-subtitle{max-width:760px;margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:1.5}
.dsh-k8s-header-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-k8s-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:500;line-height:1;cursor:pointer;transition:background-color .12s ease,opacity .12s ease}
.dsh-k8s-btn:hover:not(:disabled){background:var(--dsw-alias-bg-overlay)}
.dsh-k8s-btn:disabled{opacity:.55;cursor:default}
.dsh-k8s-btn-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.dsh-k8s-btn-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);opacity:.9}
.dsh-k8s-btn-sm{height:28px;padding:0 10px;font-size:12px}
.dsh-k8s-link-btn{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 4px;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.dsh-k8s-link-btn:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:18px 20px}
.dsh-k8s-status-card{border-left:3px solid var(--dsw-alias-border-l2)}
.dsh-k8s-status-card[data-tone='success']{border-left-color:var(--dsw-alias-state-success-primary)}
.dsh-k8s-status-card[data-tone='error']{border-left-color:var(--dsw-alias-state-error-primary)}
.dsh-k8s-status-card[data-tone='warn']{border-left-color:var(--dsw-alias-state-warn-primary)}
.dsh-k8s-status-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-status-label{display:flex;align-items:center;gap:10px;min-width:0}
.dsh-k8s-status-title{min-width:0;overflow-wrap:anywhere;font-size:16px;font-weight:600;line-height:1.3}
.dsh-k8s-status-time{margin-left:auto;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.dsh-k8s-pill{display:inline-flex;align-items:center;gap:6px;padding:2px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500;line-height:1.6;white-space:nowrap}
.dsh-k8s-pill[data-tone='success'] .dsh-k8s-dot{background:var(--dsw-alias-state-success-primary)}
.dsh-k8s-pill[data-tone='warn'] .dsh-k8s-dot{background:var(--dsw-alias-state-warn-primary)}
.dsh-k8s-pill[data-tone='error'] .dsh-k8s-dot{background:var(--dsw-alias-state-error-primary)}
.dsh-k8s-pill[data-tone='idle'] .dsh-k8s-dot{background:var(--dsw-alias-state-idle-primary)}
.dsh-k8s-dot{display:inline-block;flex:none;width:6px;height:6px;border-radius:50%;background:currentColor}
.dsh-k8s-facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 20px;margin:14px 0 0}
.dsh-k8s-fact{min-width:0}
.dsh-k8s-fact dt{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4}
.dsh-k8s-fact dd{margin:2px 0 0;overflow-wrap:anywhere;font-size:13px;line-height:1.45}
.dsh-k8s-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:12.5px}
.dsh-k8s-alert{margin-top:12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.dsh-k8s-alert[data-tone='error']{border-left:3px solid var(--dsw-alias-state-error-primary)}
.dsh-k8s-alert[data-tone='warn']{border-left:3px solid var(--dsw-alias-state-warn-primary)}
.dsh-k8s-alert[data-tone='info']{border-left:3px solid var(--dsw-alias-border-l2)}
.dsh-k8s-alert-title{font-weight:600}
.dsh-k8s-alert + .dsh-k8s-alert{margin-top:8px}
.dsh-k8s-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.dsh-k8s-summary-card{min-width:0;padding:16px 18px}
.dsh-k8s-summary-label{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4}
.dsh-k8s-summary-value{margin-top:4px;font-size:26px;font-weight:600;line-height:1.2;letter-spacing:-.02em}
.dsh-k8s-summary-note{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4}
.dsh-k8s-settings-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-section-title{margin:0;font-size:15px;font-weight:600;line-height:1.4}
.dsh-k8s-section-subtitle{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}
.dsh-k8s-form{display:flex;flex-direction:column;gap:16px;margin-top:16px}
.dsh-k8s-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px}
.dsh-k8s-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.dsh-k8s-field-wide{grid-column:1/-1}
.dsh-k8s-label{font-size:13px;font-weight:500}
.dsh-k8s-input,.dsh-k8s-select{width:100%;height:36px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.2}
.dsh-k8s-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.8}
.dsh-k8s-input:disabled,.dsh-k8s-select:disabled{opacity:.6;cursor:not-allowed}
.dsh-k8s-input:hover:not(:disabled),.dsh-k8s-select:hover:not(:disabled){border-color:var(--dsw-alias-label-secondary)}
.dsh-k8s-help{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.45}
.dsh-k8s-help a{color:var(--dsw-alias-brand-primary);text-underline-offset:2px;overflow-wrap:anywhere}
.dsh-k8s-help a:hover{text-decoration-thickness:2px}
.dsh-k8s-help-error{color:var(--dsw-alias-state-error-primary)}
.dsh-k8s-kubeconfig-new{margin-top:8px}
.dsh-k8s-context-row{display:flex;align-items:center;gap:8px}
.dsh-k8s-context-row .dsh-k8s-select{min-width:0;flex:1}
.dsh-k8s-inline-btn{flex:none;height:36px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}
.dsh-k8s-inline-btn:hover:not(:disabled){background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary)}
.dsh-k8s-inline-btn:disabled{opacity:.55;cursor:default}
.dsh-k8s-switch-list{display:flex;flex-direction:column;gap:0;border-top:1px solid var(--dsw-alias-border-l1);margin-top:2px;padding-top:2px}
.dsh-k8s-switch-row{display:flex;align-items:flex-start;justify-content:space-between;gap:20px;padding:12px 0}
.dsh-k8s-switch-row + .dsh-k8s-switch-row{border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-k8s-switch-copy{min-width:0}
.dsh-k8s-switch-label{font-size:13px;font-weight:500;line-height:1.4}
.dsh-k8s-switch-help{margin:2px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.45}
.dsh-k8s-switch{position:relative;display:inline-flex;align-items:center;flex:none;width:38px;height:22px;padding:2px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-2);cursor:pointer;transition:background-color .12s ease,border-color .12s ease}
.dsh-k8s-switch[aria-checked='true']{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
.dsh-k8s-switch:disabled{opacity:.55;cursor:not-allowed}
.dsh-k8s-switch-knob{display:block;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .12s ease,background-color .12s ease}
.dsh-k8s-switch[aria-checked='true'] .dsh-k8s-switch-knob{transform:translateX(16px);background:var(--dsw-alias-bg-base)}
.dsh-k8s-limits{border-top:1px solid var(--dsw-alias-border-l1);padding-top:16px}
.dsh-k8s-limits-title{margin:0 0 10px;font-size:13px;font-weight:500}
.dsh-k8s-form-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.dsh-k8s-save-status{margin-left:4px;min-width:0;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.5;overflow-wrap:anywhere}
.dsh-k8s-save-status::before{content:'';display:inline-block;width:6px;height:6px;margin-right:6px;border-radius:50%;background:var(--dsw-alias-label-secondary);vertical-align:middle}
.dsh-k8s-save-status[data-tone='success']::before{background:var(--dsw-alias-state-success-primary)}
.dsh-k8s-save-status[data-tone='error']::before{background:var(--dsw-alias-state-error-primary)}
.dsh-k8s-save-status[data-tone='warn']::before{background:var(--dsw-alias-state-warn-primary)}
.dsh-k8s-save-status[data-tone='idle']::before{background:var(--dsw-alias-label-secondary)}
.dsh-k8s-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-toolbar-left{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.dsh-k8s-count{color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-filter{display:flex;align-items:center;gap:8px;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-filter .dsh-k8s-select{height:30px;min-width:160px;width:auto;padding:0 8px}
.dsh-k8s-section-card{display:flex;flex-direction:column;gap:12px}
.dsh-k8s-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-table-wrap{width:100%;overflow-x:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base)}
.dsh-k8s-table-wrap:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-k8s-table{width:100%;border-collapse:collapse;font-size:13px;white-space:nowrap}
.dsh-k8s-table th{padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;text-align:left;background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-table td{padding:8px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);vertical-align:middle}
.dsh-k8s-table tr:last-child td{border-bottom:0}
.dsh-k8s-table tbody tr:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-k8s-name{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:12.5px;font-weight:500}
.dsh-k8s-muted{color:var(--dsw-alias-label-secondary)}
.dsh-k8s-empty{padding:18px 12px;color:var(--dsw-alias-label-secondary);font-size:13px;text-align:center}
.dsh-k8s-truncated{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-logs-panel{display:flex;flex-direction:column;gap:10px;margin-top:4px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-k8s-logs-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.dsh-k8s-logs-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-k8s-logs-controls label{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-logs-controls .dsh-k8s-select{height:30px;width:auto;min-width:100px;padding:0 8px;font-size:12px}
.dsh-k8s-logs-pre{max-height:360px;margin:0;padding:12px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-k8s-logs-note{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-k8s-footer{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65;overflow-wrap:anywhere}
.dsh-k8s-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.dsh-k8s-page :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-k8s-page .dsh-k8s-input:focus-visible,.dsh-k8s-page .dsh-k8s-select:focus-visible{outline-offset:1px}
@media (max-width:900px){.dsh-k8s-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.dsh-k8s-facts{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:700px){.dsh-k8s-grid{grid-template-columns:1fr}.dsh-k8s-field-wide{grid-column:auto}.dsh-k8s-header-actions{width:100%}.dsh-k8s-header-actions > .dsh-k8s-btn{flex:1}.dsh-k8s-context-row{flex-wrap:wrap}.dsh-k8s-inline-btn{height:32px}.dsh-k8s-switch-row{gap:12px}}
@media (max-width:480px){.dsh-k8s-summary{grid-template-columns:1fr}.dsh-k8s-summary-card{padding:14px 16px}.dsh-k8s-card{padding:16px}}
@media (prefers-reduced-motion:reduce){.dsh-k8s-page *{transition:none !important}}
`

    function routeUrl(path, params) {
      const url = new URL(path, document.baseURI)
      if (params) {
        for (const [key, value] of Object.entries(params)) {
          if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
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

    function parseKubeconfigHistory(raw) {
      if (typeof raw !== 'string' || raw.trim() === '') return []
      let list
      try { list = JSON.parse(raw) } catch { return [] }
      if (!Array.isArray(list)) return []
      const entries = []
      const seen = new Set()
      for (const item of list) {
        if (!item || typeof item !== 'object') continue
        const config = configFromValue(item)
        const kubeconfig = config.kubeconfig.trim()
        if (!kubeconfig || seen.has(kubeconfig)) continue
        seen.add(kubeconfig)
        entries.push({ ...config, kubeconfig })
        if (entries.length >= HISTORY_LIMIT) break
      }
      return entries
    }

    function historyFromSnapshot(snapshot) {
      const source = snapshot && snapshot.status === 'ready' ? snapshot.value : undefined
      const entries = parseKubeconfigHistory(source && source.kubeconfigHistory)
      const current = configFromValue(source)
      current.kubeconfig = current.kubeconfig.trim()
      if (current.kubeconfig && !entries.some(entry => entry.kubeconfig === current.kubeconfig)) {
        entries.unshift(current)
        if (entries.length > HISTORY_LIMIT) entries.pop()
      }
      return entries
    }

    function rememberHistory(entries, values) {
      const kubeconfig = typeof values.kubeconfig === 'string' ? values.kubeconfig.trim() : ''
      if (!kubeconfig) return entries
      const nextEntry = { ...configFromValue(values), kubeconfig }
      return [nextEntry, ...entries.filter(entry => entry.kubeconfig !== kubeconfig)].slice(0, HISTORY_LIMIT)
    }

    function serializeHistory(entries) {
      return JSON.stringify(entries.map(entry => configFromValue(entry)))
    }

    function draftForKubeconfig(kubeconfig) {
      return { ...draftFromValue(undefined), kubeconfig }
    }

    const CONFIG_KEYS = ['kubeconfig', 'context', 'kubectlPath', 'namespace', 'allowMutations', 'allowExec', 'timeoutSeconds', 'maxOutputBytes']

    function sameDraft(left, right) {
      for (const key of CONFIG_KEYS) {
        if (typeof left[key] === 'string' && typeof right[key] === 'string') {
          if (left[key].trim() !== right[key].trim()) return false
        } else if (left[key] !== right[key]) return false
      }
      return true
    }

    function validateDraft(draft, t) {
      const timeout = Number(String(draft.timeoutSeconds).trim())
      if (!Number.isInteger(timeout) || timeout < 5 || timeout > 300) return { error: t('validationTimeout') }
      const maxOutputBytes = Number(String(draft.maxOutputBytes).trim())
      if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 4096 || maxOutputBytes > 262144) return { error: t('validationMaxOutput') }
      const namespace = draft.namespace.trim()
      if (namespace !== '' && (namespace.length > 63 || !/^[a-z0-9](?:[-a-z0-9]*[a-z0-9])?$/.test(namespace))) return { error: t('validationNamespace') }
      const context = draft.context.trim()
      if (context.length > 253 || /[\u0000\r\n]/.test(context)) return { error: t('validationContext') }
      return {
        values: {
          kubeconfig: draft.kubeconfig.trim(),
          context,
          kubectlPath: draft.kubectlPath.trim(),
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

    function Field(props) {
      const { id, label, help, wide, children, helpClassName } = props
      return h('div', { className: `dsh-k8s-field${wide ? ' dsh-k8s-field-wide' : ''}` },
        h('label', { className: 'dsh-k8s-label', htmlFor: id }, label),
        children,
        help ? h('p', { className: `dsh-k8s-help${helpClassName ? ` ${helpClassName}` : ''}`, id: `${id}-help` }, help) : null)
    }

    function Switch(props) {
      const { id, checked, onChange, disabled, label, help } = props
      return h('div', { className: 'dsh-k8s-switch-row' },
        h('div', { className: 'dsh-k8s-switch-copy' },
          h('span', { className: 'dsh-k8s-switch-label', id: `${id}-label` }, label),
          h('p', { className: 'dsh-k8s-switch-help', id: `${id}-help` }, help)),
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
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [lastLoadedAt, setLastLoadedAt] = useState(null)
      const [selectedNamespace, setSelectedNamespace] = useState('')
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [newKubeconfigMode, setNewKubeconfigMode] = useState(false)
      const [saving, setSaving] = useState(false)
      const [saveMessage, setSaveMessage] = useState(null)
      const [logTarget, setLogTarget] = useState(null)
      const [contextsLoading, setContextsLoading] = useState(false)
      const [externalChange, setExternalChange] = useState(false)
      const overviewControllerRef = useRef(null)
      const contextsControllerRef = useRef(null)
      const logTriggerRef = useRef(null)
      const draftBaseRef = useRef(null)
      const autoOpenedSettingsRef = useRef(false)
      const kubeconfigCustomRef = useRef(null)
      const selectedNamespaceRef = useRef(selectedNamespace)
      selectedNamespaceRef.current = selectedNamespace

      const baseDraft = useMemo(() => draftFromValue(snapshot.status === 'ready' ? snapshot.value : undefined), [snapshot])
      const history = useMemo(() => historyFromSnapshot(snapshot), [snapshot])
      const dirty = !sameDraft(draft, baseDraft)
      const dirtyRef = useRef(dirty)
      const initializedDraftRef = useRef(false)
      dirtyRef.current = dirty
      useEffect(() => {
        if (snapshot.status !== 'ready') return
        if (!initializedDraftRef.current) {
          setDraft(draftFromValue(snapshot.value))
          setNewKubeconfigMode(false)
          draftBaseRef.current = { revision: snapshot.revision, value: snapshot.value }
          initializedDraftRef.current = true
          return
        }
        if (!dirtyRef.current) {
          setDraft(draftFromValue(snapshot.value))
          setNewKubeconfigMode(false)
          draftBaseRef.current = { revision: snapshot.revision, value: snapshot.value }
          setExternalChange(false)
          return
        }
        if (draftBaseRef.current && snapshot.revision !== draftBaseRef.current.revision) setExternalChange(true)
      }, [snapshot])

      useEffect(() => {
        const unsubscribe = form.subscribe(() => setSnapshot(form.getSnapshot()))
        setSnapshot(form.getSnapshot())
        return unsubscribe
      }, [form])

      useEffect(() => {
        if (newKubeconfigMode) kubeconfigCustomRef.current?.focus?.()
      }, [newKubeconfigMode])

      useEffect(() => {
        return () => {
          if (overviewControllerRef.current) overviewControllerRef.current.abort()
          if (contextsControllerRef.current) contextsControllerRef.current.abort()
        }
      }, [])

      const loadContexts = useCallback(async () => {
        if (contextsControllerRef.current) contextsControllerRef.current.abort()
        const controller = new AbortController()
        contextsControllerRef.current = controller
        setContextsLoading(true)
        try {
          const payload = await getJson(routeUrl(ROUTES.contexts), controller.signal)
          if (!controller.signal.aborted) setContexts(payload)
        } catch (error) {
          if (error && error.name === 'AbortError') return
          if (!controller.signal.aborted) setContexts({ ok: false, items: [], error: errorMessage(error, t) })
        } finally {
          if (contextsControllerRef.current === controller) {
            contextsControllerRef.current = null
            setContextsLoading(false)
          }
        }
      }, [t])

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
        const [next] = await Promise.all([loadOverview(namespace), loadContexts()])
        return next
      }, [loadOverview, loadContexts, selectedNamespace])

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

      const onFilterNamespace = (value) => {
        if (saving) return
        setSelectedNamespace(value)
        setLogTarget(null)
        void loadOverview(value)
      }

      const onRefresh = () => {
        if (saving) return
        setSaveMessage(null)
        void refreshAll(selectedNamespaceRef.current)
      }

      const onReset = () => {
        setDraft(draftFromValue(snapshot.status === 'ready' ? snapshot.value : undefined))
        if (snapshot.status === 'ready') draftBaseRef.current = { revision: snapshot.revision, value: snapshot.value }
        setNewKubeconfigMode(false)
        setExternalChange(false)
        setSaveMessage(null)
      }

      const editField = (key, value) => {
        setDraft(previous => ({ ...previous, [key]: value }))
        setSaveMessage(null)
      }

      const onKubeconfigSelect = (value) => {
        setSaveMessage(null)
        if (value === '__new__') {
          setNewKubeconfigMode(true)
          setDraft(draftForKubeconfig(''))
          return
        }
        setNewKubeconfigMode(false)
        if (value === '__default__') {
          setDraft(draftForKubeconfig(''))
          return
        }
        if (value.startsWith('history:')) {
          const path = value.slice('history:'.length)
          const entry = history.find(item => item.kubeconfig === path)
          if (entry) setDraft(draftFromValue(entry))
        }
      }

      const onKubeconfigCustomChange = (value) => {
        const entry = value.trim() ? history.find(item => item.kubeconfig === value.trim()) : null
        if (entry) {
          setNewKubeconfigMode(false)
          setDraft(draftFromValue(entry))
          setSaveMessage(null)
          return
        }
        editField('kubeconfig', value)
      }

      const onSubmit = async (event) => {
        if (event) event.preventDefault()
        if (saving) return
        setSettingsOpen(true)
        const checked = validateDraft(draft, t)
        if (checked.error) {
          setSaveMessage({ tone: 'error', text: checked.error })
          return
        }
        if (newKubeconfigMode && checked.values.kubeconfig === '') {
          setSaveMessage({ tone: 'error', text: t('validationKubeconfig') })
          return
        }
        const base = draftBaseRef.current
        if (base === null) {
          setSaveMessage({ tone: 'error', text: t('settingsUnavailable') })
          return
        }
        if (externalChange) {
          setSaveMessage({ tone: 'error', text: t('settingsChangedNotice') })
          return
        }
        const ops = buildOps(base.value, checked.values)
        if (ops.length > 0) {
          const nextHistory = rememberHistory(historyFromSnapshot(form.getSnapshot()), checked.values)
          ops.push({ op: 'set', path: ['kubeconfigHistory'], value: serializeHistory(nextHistory) })
        }
        setSaving(true)
        setSaveMessage({ tone: 'idle', text: t('saving') })
        try {
          if (ops.length > 0) {
            let accepted = false
            try {
              accepted = await form.mutate(ops, base.revision)
            } catch (error) {
              setSaveMessage({ tone: 'error', text: t('saveFailed', { message: errorMessage(error, t) }) })
              return
            }
            if (!accepted) {
              const latest = form.getSnapshot()
              if (latest.status === 'ready') {
                setDraft(draftFromValue(latest.value))
                setNewKubeconfigMode(false)
                draftBaseRef.current = { revision: latest.revision, value: latest.value }
                setExternalChange(false)
              }
              setSaveMessage({ tone: 'error', text: t('saveConflict') })
              return
            }
            const nextSnapshot = form.getSnapshot()
            if (nextSnapshot.status === 'ready') {
              setDraft(draftFromValue(nextSnapshot.value))
              setNewKubeconfigMode(false)
              draftBaseRef.current = { revision: nextSnapshot.revision, value: nextSnapshot.value }
              setExternalChange(false)
            }
          }
          const previousConfig = configFromValue(base.value)
          const targetChanged = previousConfig.kubeconfig.trim() !== checked.values.kubeconfig
            || previousConfig.context.trim() !== checked.values.context
          let nextNamespace = selectedNamespaceRef.current
          if (targetChanged) {
            nextNamespace = ''
            setSelectedNamespace('')
            selectedNamespaceRef.current = ''
            setLogTarget(null)
          }
          const nextOverview = await refreshAll(nextNamespace)
          if (ops.length === 0) {
            setSaveMessage({ tone: nextOverview && nextOverview.connection && nextOverview.connection.ok ? 'success' : 'warn', text: t('checkedConnection') })
          } else if (nextOverview && nextOverview.connection && nextOverview.connection.ok) {
            setSaveMessage({ tone: 'success', text: t('savedConnected') })
          } else {
            setSaveMessage({ tone: 'warn', text: t('savedNotConnected') })
          }
        } finally {
          setSaving(false)
        }
      }

      const configReady = snapshot.status === 'ready' && snapshot.writable !== false
      const inputsDisabled = !configReady || saving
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
      const contextItems = contexts && contexts.ok && Array.isArray(contexts.items) ? contexts.items : []
      const contextNames = contextItems.map(item => item.name)
      const contextCurrentLabel = draft.context ? t('contextUseCurrent') : contexts && contexts.effective ? `${t('contextUseCurrent')} — ${contexts.effective}` : t('contextUseCurrent')
      const contextOptions = [{ value: '', label: contextCurrentLabel }]
      for (const name of contextNames) contextOptions.push({ value: name, label: name === (contexts && contexts.effective) ? `${name} (${t('current')})` : name })
      if (draft.context && !contextNames.includes(draft.context)) contextOptions.push({ value: draft.context, label: draft.context })
      const contextError = contexts && contexts.ok === false ? contexts.error : null
      const namespaceOptions = [{ value: '', label: t('allNamespaces') }]
      for (const name of namespaceItems) namespaceOptions.push({ value: name, label: name })
      if (selectedNamespace && !namespaceItems.includes(selectedNamespace)) namespaceOptions.push({ value: selectedNamespace, label: selectedNamespace })
      const kubeconfigPath = draft.kubeconfig.trim()
      const kubeconfigKnown = kubeconfigPath === '' || history.some(entry => entry.kubeconfig === kubeconfigPath)
      const showNewKubeconfig = newKubeconfigMode || !kubeconfigKnown
      const kubeconfigSelectValue = showNewKubeconfig ? '__new__' : kubeconfigPath === '' ? '__default__' : `history:${kubeconfigPath}`
      const timeText = lastLoadedAt ? formatClock(lastLoadedAt) : ''
      const checking = loading && !overview

      const fact = (label, value) => h('div', { className: 'dsh-k8s-fact' },
        h('dt', null, label),
        h('dd', { className: value && value !== '—' ? ([t('context'), t('apiServer'), t('kubectlLabel'), t('kubeconfigLabel')].includes(label) ? 'dsh-k8s-mono' : undefined) : 'dsh-k8s-muted' }, value || '—'))

      const nodes = nodeData && Array.isArray(nodeData.items) ? nodeData.items : []
      const deployments = overview && Array.isArray(overview.deployments.items) ? overview.deployments.items : []
      const pods = overview && Array.isArray(overview.pods.items) ? overview.pods.items : []

      return h('div', { className: 'dsh-k8s-page' },
        h('style', null, css),
        h('div', { className: 'dsh-k8s-shell' },
          h('header', { className: 'dsh-k8s-header' },
            h('div', null,
              h('h1', { className: 'dsh-k8s-title' }, t('title')),
              h('p', { className: 'dsh-k8s-subtitle' }, t('subtitle'))),
            h('div', { className: 'dsh-k8s-header-actions' },
              h('button', { type: 'button', className: 'dsh-k8s-btn', onClick: onRefresh, disabled: loading || saving, 'aria-busy': loading ? 'true' : 'false' }, loading ? t('refreshing') : t('refresh')),
              h('button', {
                type: 'button', className: 'dsh-k8s-btn', 'aria-expanded': settingsOpen ? 'true' : 'false', 'aria-controls': 'dsh-k8s-settings',
                onClick: () => setSettingsOpen(value => !value),
              }, settingsOpen ? t('hideSettings') : t('connectionSettings')))),

          settingsOpen ? h('section', { id: 'dsh-k8s-settings', className: 'dsh-k8s-card' },
            h('div', { className: 'dsh-k8s-settings-head' },
              h('div', null,
                h('h2', { className: 'dsh-k8s-section-title' }, t('connectionSettings')),
                h('p', { className: 'dsh-k8s-section-subtitle' }, t('connectionSettingsHint')))),
            snapshot.status === 'unavailable' ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'warn', role: 'alert' }, t('settingsUnavailable'))
              : snapshot.status !== 'ready' ? h('p', { className: 'dsh-k8s-section-subtitle', role: 'status' }, t('loadingSettings'))
                : h('form', { className: 'dsh-k8s-form', onSubmit, noValidate: true },
                  !snapshot.writable ? h('div', { className: 'dsh-k8s-alert', 'data-tone': 'info' }, t('settingsReadOnly')) : null,
                  h('div', { className: 'dsh-k8s-grid' },
                    h(Field, { id: 'dsh-k8s-kubeconfig', label: t('kubeconfigLabel'), help: t('kubeconfigHelp'), wide: true },
                      h('select', {
                        id: 'dsh-k8s-kubeconfig', className: 'dsh-k8s-select dsh-k8s-mono', value: kubeconfigSelectValue, disabled: inputsDisabled,
                        'aria-describedby': 'dsh-k8s-kubeconfig-help',
                        onChange: event => onKubeconfigSelect(event.target.value),
                      },
                      h('option', { value: '__default__' }, t('kubeconfigDefaultOption')),
                      history.map(entry => h('option', { key: entry.kubeconfig, value: `history:${entry.kubeconfig}` }, entry.kubeconfig)),
                      h('option', { value: '__new__' }, t('kubeconfigNewOption'))),
                      showNewKubeconfig ? h('input', {
                        id: 'dsh-k8s-kubeconfig-custom', ref: kubeconfigCustomRef,
                        className: 'dsh-k8s-input dsh-k8s-mono dsh-k8s-kubeconfig-new', type: 'text', value: draft.kubeconfig,
                        placeholder: t('kubeconfigPlaceholder'), spellCheck: false, autoComplete: 'off', disabled: inputsDisabled,
                        'aria-label': t('kubeconfigNewLabel'), 'aria-describedby': 'dsh-k8s-kubeconfig-help',
                        onChange: event => onKubeconfigCustomChange(event.target.value),
                      }) : null),
                    h(Field, { id: 'dsh-k8s-context', label: t('contextLabel'), help: contextError ? t('contextsError', { message: contextError }) : t('contextHelp'), helpClassName: contextError ? 'dsh-k8s-help-error' : undefined },
                      h('div', { className: 'dsh-k8s-context-row' },
                        h('select', {
                          id: 'dsh-k8s-context', className: 'dsh-k8s-select', value: draft.context, disabled: inputsDisabled,
                          'aria-describedby': 'dsh-k8s-context-help',
                          onChange: event => editField('context', event.target.value),
                        }, contextOptions.map(option => h('option', { key: option.value || '__current', value: option.value }, option.label))),
                        h('button', { type: 'button', className: 'dsh-k8s-inline-btn', onClick: () => { void loadContexts() }, disabled: contextsLoading || inputsDisabled }, contextsLoading ? t('refreshing') : t('contextReload')))),
                    h(Field, { id: 'dsh-k8s-namespace', label: t('namespaceLabel'), help: t('namespaceHelp') },
                      h('input', {
                        id: 'dsh-k8s-namespace', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text', value: draft.namespace,
                        placeholder: t('namespacePlaceholder'), spellCheck: false, autoComplete: 'off', disabled: inputsDisabled,
                        'aria-describedby': 'dsh-k8s-namespace-help',
                        onChange: event => editField('namespace', event.target.value),
                      })),
                    h(Field, {
                      id: 'dsh-k8s-kubectl', label: t('kubectlLabel'),
                      help: h('span', null, t('kubectlHelp'), ' ', t('kubectlDownloadPrefix'),
                        h('a', { href: KUBECTL_DOWNLOAD_URL, target: '_blank', rel: 'noopener noreferrer' }, KUBECTL_DOWNLOAD_URL)),
                    },
                      h('input', {
                        id: 'dsh-k8s-kubectl', className: 'dsh-k8s-input dsh-k8s-mono', type: 'text', value: draft.kubectlPath,
                        placeholder: t('kubectlPlaceholder'), spellCheck: false, autoComplete: 'off', disabled: inputsDisabled,
                        'aria-describedby': 'dsh-k8s-kubectl-help',
                        onChange: event => editField('kubectlPath', event.target.value),
                      }))),
                  h('div', { className: 'dsh-k8s-switch-list' },
                    h(Switch, {
                      id: 'dsh-k8s-allow-mutations', checked: !!draft.allowMutations, disabled: inputsDisabled, label: t('allowMutations'), help: t('allowMutationsHelp'),
                      onChange: value => {
                        setDraft(previous => ({ ...previous, allowMutations: value, allowExec: value ? previous.allowExec : false }))
                        setSaveMessage(null)
                      },
                    }),
                    h(Switch, {
                      id: 'dsh-k8s-allow-exec', checked: !!draft.allowExec, disabled: inputsDisabled || !draft.allowMutations, label: t('allowExec'), help: t('allowExecHelp'),
                      onChange: value => editField('allowExec', value),
                    })),
                  h('div', { className: 'dsh-k8s-limits' },
                    h('h3', { className: 'dsh-k8s-limits-title' }, t('limits')),
                    h('div', { className: 'dsh-k8s-grid' },
                      h(Field, { id: 'dsh-k8s-timeout', label: t('timeoutLabel'), help: t('timeoutHelp') },
                        h('input', {
                          id: 'dsh-k8s-timeout', className: 'dsh-k8s-input', type: 'number', min: 5, max: 300, step: 1, value: draft.timeoutSeconds,
                          disabled: inputsDisabled, 'aria-describedby': 'dsh-k8s-timeout-help',
                          onChange: event => editField('timeoutSeconds', event.target.value),
                        })),
                      h(Field, { id: 'dsh-k8s-max-output', label: t('maxOutputLabel'), help: t('maxOutputHelp') },
                        h('input', {
                          id: 'dsh-k8s-max-output', className: 'dsh-k8s-input', type: 'number', min: 4096, max: 262144, step: 1, value: draft.maxOutputBytes,
                          disabled: inputsDisabled, 'aria-describedby': 'dsh-k8s-max-output-help',
                          onChange: event => editField('maxOutputBytes', event.target.value),
                        })))),
                  h('div', { className: 'dsh-k8s-form-foot' },
                    h('button', { type: 'submit', className: 'dsh-k8s-btn dsh-k8s-btn-primary', disabled: inputsDisabled || saving, 'aria-busy': saving ? 'true' : 'false' },
                      saving ? t('saving') : dirty ? t('saveAndTest') : t('testConnection')),
                    h('button', { type: 'button', className: 'dsh-k8s-btn', onClick: onReset, disabled: inputsDisabled || !dirty }, t('reset')),
                    externalChange
                      ? h('span', { className: 'dsh-k8s-save-status', 'data-tone': 'warn', role: 'status' }, t('settingsChangedNotice'))
                      : dirty ? h('span', { className: 'dsh-k8s-save-status', 'data-tone': 'idle', role: 'status' }, t('unsaved')) : null,
                    saveMessage ? h('span', { className: 'dsh-k8s-save-status', 'data-tone': saveMessage.tone, role: 'status', 'aria-live': 'polite' }, saveMessage.text) : null))) : null,

          h('section', { className: 'dsh-k8s-card dsh-k8s-status-card', 'data-tone': connectionTone, 'aria-busy': checking ? 'true' : 'false' },
            h('div', { className: 'dsh-k8s-status-head' },
              h('div', { className: 'dsh-k8s-status-label' },
                h('span', { className: 'dsh-k8s-pill', 'data-tone': connectionTone },
                  h('span', { className: 'dsh-k8s-dot', 'aria-hidden': true }), connectionLabel),
                connection && connection.ok && connection.context && connection.context.effective
                  ? h('span', { className: 'dsh-k8s-status-title dsh-k8s-mono' }, connection.context.effective) : null),
              h('span', { className: 'dsh-k8s-status-time' }, timeText ? t('updatedAt', { time: timeText }) : '')),
            connection ? h('dl', { className: 'dsh-k8s-facts' },
              fact(t('context'), connection.context && connection.context.effective ? connection.context.effective : '—'),
              fact(t('cluster'), connection.cluster && connection.cluster.name ? connection.cluster.name : '—'),
              fact(t('apiServer'), connection.cluster && connection.cluster.server ? connection.cluster.server : '—'),
              fact(t('serverVersion'), connection.cluster && connection.cluster.serverVersion ? connection.cluster.serverVersion : '—'),
              fact(t('nodesFact'), hasNodeData ? `${nodeData.ready} / ${nodeData.total}` : '—'),
              fact(t('kubectlLabel'), connection.kubectl && connection.kubectl.ok ? connection.kubectl.path : '—'),
              fact(t('kubeconfigLabel'), connection.kubeconfig && connection.kubeconfig.ok ? (connection.kubeconfig.source === 'configured' ? connection.kubeconfig.path : connection.kubeconfig.path || t('kubeconfigPlaceholder')) : '—'))
              : checking ? h('p', { className: 'dsh-k8s-section-subtitle', role: 'status' }, t('statusChecking')) : null,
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
              h('div', { className: 'dsh-k8s-filter' },
                h('label', { htmlFor: 'dsh-k8s-namespace-filter' }, t('namespaceFilter')),
                h('select', {
                  id: 'dsh-k8s-namespace-filter', className: 'dsh-k8s-select', value: selectedNamespace, disabled: !overview || !connected || loading || saving,
                  onChange: event => onFilterNamespace(event.target.value),
                }, namespaceOptions.map(option => h('option', { key: option.value || '__all', value: option.value }, option.label))))),
            nodeData && !nodeData.error && nodeData.truncated ? h('p', { className: 'dsh-k8s-truncated' }, t('rowsTruncated')) : null,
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
                      h('td', { className: 'dsh-k8s-mono' }, node.internalIP || '—'))))))),

          h('section', { className: 'dsh-k8s-card dsh-k8s-section-card' },
            h('div', { className: 'dsh-k8s-toolbar' },
              h('div', { className: 'dsh-k8s-toolbar-left' },
                h('h2', { className: 'dsh-k8s-section-title' }, t('deployments')),
                h('span', { className: 'dsh-k8s-count' }, hasDeployments ? `${overview.deployments.ready} / ${overview.deployments.total}` : ''))),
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
            overview && overview.deployments.truncated ? h('p', { className: 'dsh-k8s-truncated' }, t('rowsTruncated')) : null),

          h('section', { className: 'dsh-k8s-card dsh-k8s-section-card' },
            h('div', { className: 'dsh-k8s-toolbar' },
              h('div', { className: 'dsh-k8s-toolbar-left' },
                h('h2', { className: 'dsh-k8s-section-title' }, t('pods')),
                h('span', { className: 'dsh-k8s-count' }, hasPods ? `${overview.pods.running} / ${overview.pods.total}` : ''))),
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
            }) : null),

          h('p', { className: 'dsh-k8s-footer' }, t('footer'))))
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

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 20, locale: NS,
          label: () => t('panel'),
        }, SidebarIcon))
      },
    }
  },
})
