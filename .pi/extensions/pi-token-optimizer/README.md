# Pi Token Optimizer（PTO）

本副本已迁入 `pi-dev/.pi/extensions/pi-token-optimizer`。安装、加载和停用方式以 [迁移说明](docs/migration.md) 为准；下文的独立目录安装步骤保留为原始参考。

独立、轻量、默认观察模式的 Pi Extension 项目。目标目录为 **WSL 的 `~/pi-token-optimizer`**。
不修改 Pi 核心，不注册或替换 Provider，不替换 `pi-quotas`，不改代理或认证。

当前版本 **0.1.0：Sprint 1 路由实现已在目标 WSL 环境通过 doctor / test / smoke；Sprint 2 上下文预算与显式压缩已实现并离线测试，尚待同一 WSL 环境下的真实交互任务验收**。Token 统计和额度联动仍列入后续 Sprint，尚未实现。

## 当前交付

- 关键词路由：复杂任务 → `claude-sonnet-5.5`；普通代码与测试 → `gemini-4-argon`；摘要与日志 → `gemini-3.8-flash`。
- 未识别任务、图片任务、其他 Provider、超出当前模型作用域的目标保持原模型。
- PowerShell / SSH / 安全敏感任务在当前会话保留保护标记，后续短指令不会解除保护。
- 保护期间只允许从配置中的 Flash / Argon 升到 Claude；对其他当前模型保守保持，不猜测能力排名。
- 手动模型选择或其他扩展的模型选择会锁定 PTO；`/pto auto` 可恢复路由，但不会清除安全保护。
- 模型缺失、无认证或切换异常时保留原模型；若其他钩子导致部分切换，尝试恢复；恢复失败则终止当前请求并提示核查。
- 安全拒绝后暂停 PTO 路由，不重试、不切换、不重放工具。Pi 自身拥有网络错误重试；PTO 本版本不实现服务错误自动备用。
- `pto:state` 作为非提示词自定义会话记录保存，可在重载、恢复、树导航时还原。关闭 PTO 不删除历史会话。
- **（Sprint 2）** `/pto context`：只读展示当前上下文用量（百分比、估算 Token、上下文窗口）与现有 `compaction` 设置快照，不读取或修改压缩阈值本身。
- **（Sprint 2）** `/pto compact [instructions]`：显式调用 Pi 原生 `ctx.compact()`，可附带自定义说明；PTO 不生成摘要内容、不决定压缩时机，只转发调用。
- **（Sprint 2）** 压缩结果观测：监听 `session_compact` / `session_compact_failed`，记录最近一次压缩的触发原因与结果到 `pto:state`，跨重载 / 恢复 / 分支可见；PTO 不据此自动重试或改变路由。
- **（Sprint 2）** 状态栏在 `PTO <mode>` 后追加 `ctx:NN%`／`ctx:NN% warn`／`ctx:NN% critical` 徽标（阈值常量在 `src/context/budget.ts`，默认 70% / 90%），仅展示，不触发任何动作。

## 在 WSL 中检查与安装

将项目压缩包解压到临时目录后，在**目标 WSL 发行版**中运行：

```bash
cd /path/to/extracted/pi-token-optimizer
node scripts/doctor.mjs
npm test
npm run smoke
npm run install:home
```

不需要 `npm install`。运行时依赖由已有 Pi 提供；离线测试使用 Node 原生测试器。
需要 Node >=22.19.0 和 Pi 1.9.x。Doctor 退出码 2 表示存在门槛项，查看输出内容；发现旧 fallback 不阻止安装观察模式，但会阻止启用自动路由。
若包定位失败，将 `PTO_PI_PACKAGE_DIR` 指向实际 `@earendil-works/pi-coding-agent` 包目录后重试。

安装脚本只创建独立项目目录，已有同名目录会拒绝覆盖；不改 `.pi` 设置。若解压位置已经是目标目录，则无须复制。

## 接入现有 Pi

从你原来的工作项目目录启动，保留正常 Pi 配置与扩展：

```bash
pi -e "$HOME/pi-token-optimizer/extensions/token-router.ts"
```

依次在 Pi 中执行：

```text
/pto doctor
/pto status
```

核对三个模型目录和模型作用域，检查已有 `quotas` 命令。仅当模型确实可用、没有其他模型路由器冲突时执行 `/pto auto`。
目录中有模型不代表订阅具备实时调用权限，需用一个无副作用的小任务完成实际验证。
旧 `copilot-fallback` 的处理见 [配置说明](docs/configuration.md)，不能把两个控制器直接叠加后宣称安全锁有效。

## 控制命令

| 命令 | 效果 |
|---|---|
| `/pto status` | 当前模式、保护、暂停状态、最近一次压缩结果 |
| `/pto doctor` | 当前注册表、模型作用域、已发现冲突、额度命令 |
| `/pto context` | 只读：上下文用量百分比 / 估算 Token / 上下文窗口、现有压缩设置快照；不触发压缩 |
| `/pto compact [instructions]` | 显式调用 Pi 原生压缩，可选自定义说明；PTO 不改写压缩内容或阈值 |
| `/pto observe` | 只分类与保留安全状态，不切模型 |
| `/pto auto` | 显式启用自动路由；有已知冲突则拒绝 |
| `/pto lock` | 锁定当前模型 |
| `/pto off` | 立即停止 PTO 自动处理 |
| `/pto on` | 恢复关闭前模式；原有保护仍保留 |

保护和安全暂停仅随新会话重置。启动普通 `pi` 而不加 `-e` 即可完整卸载本次加载；原 Provider 和 `pi-quotas` 继续按已有设置工作。

实施任务见 [TASKS.md](docs/TASKS.md)，验收证据与限制见 [acceptance.md](docs/acceptance.md)。
