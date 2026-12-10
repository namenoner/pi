# PTO 项目实施任务

基线日期：2026-12-10（北京时间）。目标：WSL `~/pi-token-optimizer`，以功能扩展融入现有 Pi。

状态含义：已实现不等于已在 WSL 接入验收；WSL 检查是发布自动路由的门槛。

| 编号 | 阶段 / 优先级 | 具体任务 | 验收与依赖 | 状态 |
|---|---|---|---|---|
| E01 | Sprint 0 / P0 | 读取版本、Node、API 类型和扩展说明 | 不读取密钥、不更新 Pi | Windows 参考环境已检查；目标 WSL（Ubuntu 26.04，node22.23.5，Pi 1.9.0）doctor 通过，0 blockers |
| E02 | Sprint 0 / P0 | 核实目标模型与模型作用域 | 三个精确 ID 可查；实际可用性另测 | 目标 WSL doctor 确认 claude-sonnet-5.5 / gemini-4-argon / gemini-3.8-flash 三个 ID 均在本地 models-store；订阅实时调用权限未测 |
| E03 | Sprint 0 / P0 | 核查原 fallback 和 pi-quotas | 只有一个模型控制器；保留 quotas | 目标 WSL 未发现 copilot-fallback，pi-quotas 已配置；Windows 参考环境发现过 fallback，两边结论不通用 |
| R01 | Sprint 1 / P0 | 有优先级的中英文关键词分类 | 固定测试集准确率 ≥90%；保护样本全通过 | 已实现，48/48 固定样本通过 |
| R02 | Sprint 1 / P0 | 精确模型选择、失败保持、异常恢复 | 缺模型、认证失败、异常、恢复失败均可控 | 已实现，离线测试通过 |
| R03 | Sprint 1 / P0 | observe / auto / lock / off / on | 默认不切换；可一键关闭、恢复 | 已实现，离线测试通过 |
| R04 | Sprint 1 / P0 | 敏感任务会话保护、安全拒绝暂停 | 后续摘要和“继续”不触发降级；不跨模型重试拒绝 | 已实现，离线测试通过 |
| R05 | Sprint 1 / P0 | 会话恢复、分支恢复、模型作用域 | 还原独立状态，不改消息正文 | 已实现，适配器测试通过 |
| R06 | Sprint 1 / P0 | WSL 真机加载与无副作用试跑 | E01–E03 完成；smoke、/pto doctor、实际任务 | 目标 WSL 上 `npm test`（17/17）、`npm run doctor`（0 blockers）、`npm run smoke`（安装加载器通过）均已完成；**真实交互会话中的无副作用任务试跑（`/pto auto` + 真实提示）尚未执行，需用户在交互 Pi 会话中自行验证 |
| C01 | Sprint 2 / P0 | 读取现有 compaction 设置与阈值 | 不覆盖现有自动压缩策略 | 已实现（`src/context/budget.ts` 读 `pi.getSettings().compaction`，仅展示不改写），离线测试通过；目标 WSL doctor/smoke 已过，实际交互任务验证待用户执行 |
| C02 | Sprint 2 / P0 | 上下文预算提示与显式压缩命令 | 使用 ctx.getContextUsage / ctx.compact；保留用户约束和工具配对 | 已实现（`/pto context`、`/pto compact [instructions]`、状态栏 `ctx:NN%` 徽标），离线测试通过；实际交互任务验证待用户执行 |
| C03 | Sprint 2 / P0 | 会话管理、恢复与手动交接 | 使用官方会话 API；不重写原始 JSONL | 部分实现：压缩结果（原因/成败）观测并跨重载/恢复/分支持久化，离线测试通过；未实现主动“手动交接”（新建会话/摘要移交）命令，留待后续 |
| P01 | Sprint 2 / P1 | 项目指令与重复提示审计 | 建议式优化；不自动删除 AGENTS.md / 安全指令 | 未开始 |
| T01 | Sprint 3 / P1 | 解析 Pi 原始 usage | 输入、输出、缓存读写分列；不把估算当原始值 | 未开始 |
| T02 | Sprint 3 / P1 | JSONL 统计存储和去重 | sessionId + entryId；重载/恢复/分叉/多进程不重复计费 | 未开始 |
| T03 | Sprint 3 / P1 | 与原会话逐项核对 | 成功、失败、重试、压缩、cache_warm 均可解释 | 未开始 |
| Q01 | Sprint 4 / P1 | 检查 WSL 已装 pi-quotas 的版本和公开接口 | 优先现有命令或公开事件；不依赖私有缓存结构 | 待目标环境，未开始开发 |
| Q02 | Sprint 4 / P1 | 只读快照和预警 | 无公开接口则显示 unavailable；不得用 Token 推算 Copilot 剩余额度 | 未开始 |
| V01 | Sprint 5 / P0 | 端到端与故障验证 | 模型不可用、恢复、拒绝、会话切换、关闭恢复 | 部分离线覆盖；真机待执行 |
| D01 | 后续 / P2 | Routing Dashboard | 基于已核对数据，保留原 footer / quota 展示 | 未开始，依赖 T03、Q02 |

执行顺序：完成 WSL 检查和 Sprint 1 验收后，再开发 Sprint 2；每阶段保留可关闭版本。不会为了进入下一阶段自动升级 Pi、替换认证或迁移现有项目。

服务错误自动备用单独作为后续兼容事项：必须与“安全拒绝暂停”和“敏感任务不降级”共用同一状态机；不得同时保留不受控的旧 fallback。
