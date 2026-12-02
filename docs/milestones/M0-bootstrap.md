# M0 · 项目初始化与基础工程

## Objective
Git 仓库及前后端骨架、开发环境、CI、共享协议；Phaser 兼容性 POC。

## Dependencies
无。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
工程规范、部署、DECISIONS；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 当前状态 |
|---|---|---|
| M0-01 | 初始化 Git 仓库及 Monorepo | DONE |
| M0-02 | 初始化 pnpm Workspace | DONE |
| M0-03 | 创建 React + TypeScript + Vite 玩家端 | DONE |
| M0-04 | 创建独立 React 管理端 | DONE |
| M0-05 | 创建 Kotlin + Ktor 基础工程 | DONE |
| M0-06 | 配置 Gradle 多模块及 Convention Plugin | DONE |
| M0-07 | 建立 Version Catalog 与依赖锁定机制 | DONE |
| M0-08 | 配置 ESLint、Prettier、ktlint、Detekt | DONE |
| M0-09 | 创建 OpenAPI、JSON Schema、Fixtures 目录 | DONE |
| M0-10 | 配置 Docker Compose 开发环境 | DONE |
| M0-11 | 建立基础 CI 流水线 | DONE |
| M0-12 | 编写 README、AGENTS.md、架构 ADR | DONE |
| M0-13 | Phaser 4、Worker、动态纹理兼容性 POC | DONE |

## Deliverables
Git 仓库及前后端骨架、开发环境、CI、共享协议；Phaser 兼容性 POC。

## Acceptance Criteria
双端独立启动构建；Ktor 健康检查；PG/Redis Compose；目标浏览器基础纹理与输入；锁定依赖；CI 真实通过。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：DONE；13/13 任务已验收，本机与远程 CI 的构建、测试、HTTP 烟测、Compose 与浏览器 POC 均通过。
- 验收门禁：G0 通过；[真实 CI 46895189932](https://github.com/TooWhiteT/puzzle/actions/runs/46895189932)，实现提交 `b8cdac5d0eb0796ae0d78478e9f7bf2c938a0d1e`。建议版本 milestone/M0 尚未创建为发布标签。
- 逐项交付、实际命令、环境、32 项浏览器通过/3 项受控跳过及限制见 [M0-VALIDATION](M0-VALIDATION.md)。
- 技术架构及游戏规则未变更；只落地 ADR-005 工程选择。M1–M11 未开始。
