# 验收记录

检查日期：2026-12-10（北京时间）。此日期不代表 WSL 已部署。

## 已核实的 Windows 参考环境

| 检查项 | 结果 |
|---|---|
| Pi / Node | Pi 1.9.0 / Node 24.22.0 |
| 当前 Provider / 模型 | github-copilot / claude-sonnet-5 |
| 模型目录 | sonnet-5.5、gemini-4-argon、gemini-3.8-flash 三个精确 ID 均存在于本地 models-store |
| 原有路由 | 全局 extensions/copilot-fallback.ts 存在 |
| quotas | Windows settings.packages 未发现 pi-quotas 配置；不代表 WSL 未安装 |
| API | 本地 1.9.0 types.d.ts、extensions.md 与 setModel 运行实现已检查 |
| 修改基础环境 | 未改 Pi 核心、设置、认证、Provider、旧扩展或 quotas |

初次普通 CLI 帮助触发 Pi 的 trust.json.lock 写入，被本会话目录权限阻止；随后使用独立临时 agent 目录进行检查。WSL 命令返回 `Wsl/E_ACCESSDENIED`，因此未读取或改动 WSL 环境。

## 本地验证

- `npm test`：10 个测试通过；涵盖路由、锁定、未知任务、图片、作用域、拒绝暂停、分支恢复、旧扩展冲突、失败恢复。
- 固定分类集 v1：48/48；其中 16 个保护样本全部通过。样本与实现一同编写，属于回归结果，不是独立盲测或真实任务准确率承诺。
- `npm run smoke`：用已安装 Pi 1.9.0 的真实加载器加载扩展，验证 `/pto` 与生命周期注册。无 Provider 请求。
- `npm run doctor`：API 静态检查通过；因发现旧 fallback，预期退出码 2。
- 未执行 TypeScript 静态类型编译；真实加载器检查与 Node 原生测试不能替代完整类型检查。

## WSL 必须完成的验收

- [ ] 运行 doctor，确认实际 Pi、Node、API、目标模型以及 pi-quotas。
- [x] `npm test` 和 `npm run smoke` 在 WSL 本机通过。pi-private 副本已于 2026-12-10 在目标 WSL（Ubuntu 26.04，Node 22.23.5，Pi 1.9.0，经 `PTO_PI_PACKAGE_DIR` 指向 Windows 安装目录）运行：doctor 返回 `blockers: []`、未发现 `copilot-fallback`、`quotaPackageConfigured: true`；`npm test` 17/17（含 Sprint 2 新增 7 项）；`npm run smoke` 真实加载器通过，注册 `/pto` 与 7 个生命周期钩子（新增 `session_compact`、`session_compact_failed`）。
- [ ] 以 `pi -e` 附加加载；原 quotas 命令、原 Provider 和工作目录功能正常。
- [ ] 审查所有模型控制扩展；有旧 fallback 时仅将 PTO 保持 observe，或显式禁用旧控制器。
- [ ] 开新会话，auto 模式执行无副作用摘要、代码分析、复杂任务，模型符合分类。
- [ ] 先执行 PowerShell / SSH 相关任务，再发摘要或“继续”，确认不自动降级。
- [ ] 缺失模型、作用域限制、无认证的实际错误保持原会话；不可用账户请用隔离测试配置验证，勿破坏正式认证。
- [ ] 手动选模型后锁定；/pto off 后不切换，/pto on 恢复；重载、会话恢复保留保护。
- [ ] 用模拟错误验证安全拒绝不重试，不为触发拒绝专门请求危险内容。
- [ ] Sprint 2：在真实交互会话中试用 `/pto context` 与 `/pto compact [instructions]`，确认提示文字与实际压缩结果一致，且不影响路由决策。

Token 精确对账、自动压缩、额度预警和 Dashboard 尚未开发，不能标记总项目验收完成。真实交互任务（实际 `/pto auto` 路由效果、真实账户下的模型切换、Sprint 2 命令的真实会话表现）仍需用户在交互式 Pi 会话中手动验证；本次检查未代用户发起任何对真实模型的请求。
