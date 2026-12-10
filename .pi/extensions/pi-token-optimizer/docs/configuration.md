# 配置与接入

## 模型

编辑项目内 `config/models.json` 的三个**精确模型 ID**。启动时加载；修改后 `/reload`。三个 ID 必须互不相同。

当前配置：`github-copilot/claude-sonnet-5.5`、`github-copilot/gemini-4-argon`、`github-copilot/gemini-3.8-flash`。
不会把不存在的 5.5 自动替换为 5，不修改 Provider 注册表。目标缺失或当前 `--models` 作用域排除它时，保持当前模型。

Windows 参考环境默认使用 sonnet-5，目录里同时存在 sonnet-5.5。WSL 必须自行核查，不能沿用 Windows 结论。

## 现有 fallback

若 WSL 也装有 `copilot-fallback.ts`，先保持 PTO observe。旧控制器可能在请求结束后绕过 PTO 的锁定再次切换模型。
PTO 不会改写、删除、重命名旧扩展。

在命令行 `pi config` 中仅禁用该路由扩展，保留其他扩展，尤其 `pi-quotas`。
若手动编辑设置，先备份原 settings.json，再向已有 `extensions` 数组添加该文件的**绝对路径精确排除项**，例如：

```json
{
  "extensions": ["-/home/YOUR_USER/.pi/agent/extensions/copilot-fallback.ts"]
}
```

这只是要合并的字段示例，**不要用它覆盖整个现有设置文件**。重启或 `/reload` 后执行 `/pto doctor`；检测到已知旧路由器时 `/pto auto` 会拒绝启用。
检测不识别任意 glob 排除的所有组合，优先使用可核对的绝对精确排除。

现阶段普通服务错误由 Pi 自身重试，PTO 不提供自动备用。若必须保留旧自动备用行为，继续使用旧扩展，PTO 保持 observe，等待后续统一保护接口。

## 关闭和恢复

`/pto off` 停止 PTO；`/pto on` 恢复关闭前模式；不会清除安全拒绝或敏感会话标记。
需要完全不加载 PTO 时，退出后使用原来的普通 `pi` 启动命令。若曾手动禁用旧 fallback，恢复它需要撤回对应精确排除项后重启；`/pto on/off` 不管理其他扩展。

## pi-quotas

本版本只通过 `/pto doctor` 列出已注册的额度相关命令，不读取或写入 pi-quotas 私有文件，不替代 footer，不调用 Copilot 私有额度端点。
实际额度仍用你现有 pi-quotas 命令查看。Sprint 4 确认已安装版本和公开接口后再接入；没有稳定公开接口则保留独立命令入口。

## 上下文预算（Sprint 2）

`/pto context` 和状态栏徽标的预警/严重阈值是常量，在 `src/context/budget.ts` 的 `DEFAULT_THRESHOLDS`（默认 70% / 90%），目前不读取配置文件，需要调整请直接修改该常量并重新运行 `npm test`。

PTO 从不读取或覆盖 Pi 自己的 `compaction.enabled` / `reserveTokens` / `keepRecentTokens` 设置；`/pto context` 仅展示 `pi.getSettings().compaction` 的快照供参考。自动压缩阈值仍由 Pi 本身的现有设置控制，本扩展不改变它们。

`/pto compact [instructions]` 转发至 `ctx.compact(options?)`，不添加默认说明文字、不对工具配对或用户约束做任何过滤。压缩成功或失败后的观测结果会写入 `pto:state`，因此在会话重载/恢复/分支导航后仍可通过 `/pto status` 查看最近一次结果。
