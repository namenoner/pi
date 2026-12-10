# PTO 功能迁移记录

日期：2026-12-10（北京时间）。仅迁移已有 Sprint 1 功能，保留现有项目架构。

## 位置与加载

| 项目 | 位置 | 加载方式 | 状态 |
|---|---|---|---|
| 公开库 `pi-dev` | `.pi/extensions/pi-token-optimizer/` | 在项目内运行 `pi`，由现有 `package.json` 的 `pi.extensions` 自动发现；已有会话执行 `/reload` | 已复制，原始文件复制校验通过 |
| 个人库 `pi-private` | `tools/pi-token-optimizer/` | `pi -e "$HOME/pi-private/tools/pi-token-optimizer/extensions/token-router.ts"` | 当前工作区拒绝写入，尚未迁入 |

本文说明取代原 README 中独立安装到 `~/pi-token-optimizer` 的部署步骤。迁入项目后无需运行 `install:home` 或安装依赖。

迁移保留全部原始文件，仅在 README 增加迁移说明入口，并新增本文。源代码和模型配置原样迁入，不移动已有目录，不改根 `package.json`、workspace、锁文件、Pi 核心、Provider、认证配置或 `pi-quotas`。没有执行 Git 提交或推送。

## 已迁入功能

- 中英文关键词分类及 Flash / Argon / Claude 路由。
- 默认 `observe`，显式 `/pto auto` 才开始切换模型。
- `/pto status|doctor|observe|auto|lock|off|on`。
- 手动模型锁定、会话状态恢复、保护任务不自动降级。
- 安全拒绝后暂停；切换失败时保留原模型或尝试恢复。

上下文优化、Token 统计和额度监控仍为待开发任务，见 [TASKS.md](TASKS.md)。本次没有新增这些功能。

## 本次验证

验证在 Windows Node 24.22.0 上通过 WSL 共享路径运行，不代表已完成 Linux 运行验收。

| 检查 | 结果 |
|---|---|
| 初次复制后，22 个原始文件逐个 SHA256 对比 | 一致；此后仅补充文档 |
| 两个原有测试文件，以 `node --experimental-strip-types --test` 执行 | 10 项通过，分类样本 48/48 |
| 原 `scripts/smoke.mjs` | Windows Pi 1.9.0 真实加载器通过；注册 `/pto` 和 5 个事件，无 Provider 请求 |
| 原 `scripts/doctor.mjs` | Windows 参考环境 API 检查通过；发现原有 `copilot-fallback.ts`，自动路由仍需处理控制器冲突 |
| 仓库 `npm run check` | 未通过：首步 Biome 需要 Windows 原生包，但现有 `node_modules` 提供 Linux 原生包；未修改依赖 |
| WSL 执行 | `Wsl/E_ACCESSDENIED`，Linux 环境检查待完成 |
| 个人库复制 | 写入 `pi-private/tools/pi-token-optimizer` 被拒绝，待该目录加入可写工作区 |

## 后续操作

公开库内启动 Pi 后先执行：

```text
/pto doctor
/pto status
```

保留默认观察模式，直到 Linux 环境和模型控制器冲突已核实。

个人库获得写权限后，将本目录整体复制到 `~/pi-private/tools/pi-token-optimizer`，先确认目标不存在，避免覆盖已有文件。两份代码独立，不建立符号链接或跨仓库依赖。

Linux 权限恢复后，在 WSL 执行：

```bash
cd ~/pi-dev
npm run check
node --experimental-strip-types --test .pi/extensions/pi-token-optimizer/tests/router.test.ts .pi/extensions/pi-token-optimizer/tests/extension.test.ts
node .pi/extensions/pi-token-optimizer/scripts/doctor.mjs
node .pi/extensions/pi-token-optimizer/scripts/smoke.mjs
```

项目内 `/pto off` 可停止 PTO 自动行为。要完全禁止加载公开库扩展，可通过 Pi 的扩展配置禁用本扩展；原 README 中“不带 `-e` 启动即可卸载”只适用于显式加载方式。

## 2026-12-10 后续：个人库写权限恢复与 Sprint 2

个人库 `pi-private/tools/pi-token-optimizer` 已获得写权限，并在目标 WSL（Ubuntu 26.04，Node 22.23.5，Pi 1.9.0）本机完成 `npm test`、`npm run doctor`、`npm run smoke`，详见 [acceptance.md](acceptance.md)。公开库 `pi-dev` 副本未同步更新，两份代码保持独立，不建立符号链接或跨仓库依赖。

此后在 `pi-private` 副本中新增了 Sprint 2 的上下文预算与压缩可见性功能（`src/context/budget.ts`、`/pto context`、`/pto compact [instructions]`、压缩结果跨会话观测），详见 [architecture.md](architecture.md) 与 [TASKS.md](TASKS.md) 的 C01/C02/C03 行。**这些改动只落在个人库，公开库 `pi-dev` 的 22 个原始文件仍是迁移时的 SHA256 基线，尚未包含 Sprint 2 内容。** 若后续要把 `pi-dev` 同步到相同版本，需要手工比对差异并重新走一遍本文档描述的复制与校验流程，而不是假定两边已经一致。

## 2026-12-10 再后续：公开库同步 Sprint 2

`pi-private/tools/pi-token-optimizer` 整体（含 Sprint 2）已用 `rsync -a --delete` 覆盖复制到本目录，`diff -rq` 确认两边逐文件一致，复制后未手工改动任何内容。在本目录（`pi-dev/.pi/extensions/pi-token-optimizer`）于目标 WSL 重新执行并通过：

- `npm test`：17/17（同 pi-private）。
- `npm run doctor`：`blockers: []`，未发现 `copilot-fallback`，`quotaPackageConfigured: true`。
- `npm run smoke`：已安装 Pi 1.9.0 真实加载器通过，注册 `/pto` 与 7 个生命周期钩子。

两边现在文件级别一致（非符号链接，仍是两份独立代码，后续任一侧修改都需要重复本节的复制与校验流程才能再次同步）。本仓库根 `package.json`（`pi-monorepo`）没有 `pi.extensions` 字段；本文件开头“由现有 `package.json` 的 `pi.extensions` 自动发现”一句未在本仓库验证，实际依赖 Pi 对 `.pi/extensions/` 目录的自动发现约定，使用前建议先用 `pi -e` 显式加载或自行确认发现机制。

