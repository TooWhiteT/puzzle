# 前端工程架构

M2实际新增packages/game-engine（Phaser4.2.1）、game-worker（Worker/Canvas图集）和game-bridge（Zustand5.1.0 vanilla低频摘要）；web/src/game提供本地演示，`?poc=1`保留M0检查页。以下目录是完整V1.0目标，未按后续阶段提前创建空模块。M2边界和验收见ADR-006 / M2-VALIDATION。

## 模块与依赖

```text
frontend/
  apps/web, apps/admin
  packages/puzzle-core, game-engine, game-bridge
  packages/game-worker, game-storage, image-core
  packages/image-processing, image-storage, api-client
  packages/shared-ui, shared-utils, typescript-config, eslint-config
  tools/definition-builder
  pnpm-workspace.yaml, pnpm-lock.yaml
```

首版按里程碑逐步创建模块。推荐 Vite、pnpm、TanStack Router/Query、Zustand、shadcn/ui、Tailwind、Dexie、React Hook Form、Zod、i18next、openapi-typescript/openapi-fetch、Vitest、fast-check、Playwright、MSW、ESLint、Prettier；M0 验证版本兼容。无需 Nx/Turborepo。

| 模块         | 依赖约束                                                       |
| ------------ | -------------------------------------------------------------- |
| puzzle-core  | 纯 TS；不依赖 DOM、React、Phaser、Worker API、网络或 IndexedDB |
| game-engine  | Phaser 渲染、输入、Camera；不直接访问 Ktor                     |
| game-bridge  | Command/StatePatch/Event，将低频摘要传给 UI                    |
| game-worker  | 几何、图片裁剪、图集生成适配器；任务可取消                     |
| game-storage | Dexie 与存档 repository；不依赖 Scene 或 React 页面            |
| api-client   | API 契约、认证刷新、同步；不依赖 UI                            |
| shared-ui    | 基础组件与主题；不依赖具体玩家/管理业务                        |
| apps         | 独立构建、认证实例与部署；不可相互依赖                         |

## 状态职责

React 管理页面/组件状态；Zustand 管理 UI 与认证摘要；TanStack Query 管理远程查询；Puzzle Core 管理权威游戏；Phaser 管理拖拽瞬时状态；IndexedDB 管理持久化及正式命令队列。禁止将每帧全量拼块状态放入 React。

Feature-based：`app/router/providers/layouts`；`features/home/gallery/puzzle-create/puzzle-game/game-result/my-puzzles/favorites/leaderboard/challenges/auth/profile/settings`。管理端 features 包含 users/roles/images/assets/ranked-puzzles/challenges/scores/points/leaderboards/jobs/audit-logs。简单 Feature 不强制建空分层目录。

## GameBridge 与 API Client

GameBridge 只提交权威命令及转发变化；Phaser 接收 StatePatch，React 接收进度/撤销/结算摘要。Revision 不连续则重新拉取核心快照。认证只在网络边界处理，401 不全局销毁游戏。
API Client 分 generated/player/admin/core/auth/sync；RefreshCoordinator single-flight、多标签页协调；OperationSyncManager 读取 IndexedDB 可靠队列，禁止将正式日志当作普通查询缓存。玩家和管理端使用独立 TokenProvider。
