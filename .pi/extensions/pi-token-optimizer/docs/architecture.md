# 架构与边界

PTO 通过一个显式 `-e` 加载的扩展连接到现有 Pi。分类器是无网络的纯函数；模型选择与 Pi 操作通过适配器隔离。

| 层 | 文件 | 职责 |
|---|---|---|
| Extension | extensions/token-router.ts | 生命周期、命令、会话状态适配 |
| Router | src/router/classifier.ts | 保护 → 复杂 → 普通代码 → 简单 → 未知 |
| Selector | src/router/model-selector.ts | 模式、当前 Provider、会话保护与目标模型 |
| Controller | src/router/controller.ts | 切换结果、失败保持、部分失败恢复 |
| Compatibility | src/compatibility.ts | 配置校验、已知旧路由器检查 |
| Commands | src/commands/index.ts | 独立模式状态转换 |
| Context | src/context/budget.ts | 上下文预算评估、`compaction` 设置只读快照、`/pto context`／`/pto compact` 文本。纯b函数，不读取文件、不改段碍阈值或压缩内容 |
| Future Monitor | src/monitor/（待建） | 原始 usage 对账、只读额度桥接 |

在 `before_agent_start` 处理展开后的用户输入，忽略 custom 消息；不会在工具执行中途根据工具内容切换模型。任务未明确提及敏感内容时关键词分类可能漏判，应对敏感工作显式使用 `/pto lock`。

PTO 的 `model_select` 回调用内部切换标记区分自身操作。Pi 1.9.0 的 `source: set` 同时用于用户和其他扩展，无法可靠判断意图，因此外部选择统一锁定；`restore` 不锁定。

状态存于官方 `appendEntry('pto:state', ...)`，不进入 LLM 提示词。不保存提示词全文，不接触 auth.json，不自建网络 Provider。
当前没有 usage.jsonl，避免把未实现统计伪装成可用功能。

兼容检测覆盖已知名称 `copilot-fallback.ts` 与明确配置的同名路径。它不是所有第三方路由器的完整探测器；未知扩展也可能切模型。启用 auto 前需审查其他模型控制扩展。

Pi 的 setModel 在认证检查后更新当前模型，并写模型变更事件。本项目不修改默认模型；异常恢复可能产生额外模型变更记录，原始消息与工具结果不被删除。
恢复失败时无法承诺原模型仍在，因此明确终止请求并锁定，交由用户检查。

`/pto compact` 只调用 Pi 的 `ctx.compact(options?)`；PTO 不生成摘要内容，不读取或修改 `reserveTokens` / `keepRecentTokens` 等阈值，这些始终来自 `pi.getSettings().compaction`（只读）。`session_compact` / `session_compact_failed` 仅用于把结果写入 `pto:state` 供 `/pto status` 展示和跨会话恢复；不触发重试、不改变路由决策、不参与压缩内容本身。状态栏徽标（`ctx:NN%`）由 `ctx.getContextUsage()` 实时计算，百分比未知时不显示，不代表模型调用或 Token 账目。

本阶段安全拒绝识别覆盖已知错误字符串，无法保证识别所有供应商仅用自然语言表达的拒绝。PTO 从不对任何错误自动继续或备用；这条结构性约束保证拒绝检测漏判也不会由 PTO 触发跨模型重试。
