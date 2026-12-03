# AGENTS.md — Puzzle Platform

## 项目目标与当前状态
本仓库目标是 V1.0 网页拼图游戏平台。M0 / M1 / M2 / M3 已通过功能 G0 / G1 / G2；M4–M11未开始，1000块候选性能目标尚未认证。先读 `docs/DECISIONS.md`，再读 `docs/product/PRD.md`、`docs/product/GAME_RULES.md`、`docs/milestones/ROADMAP.md`、`docs/milestones/TASKS.md`、`docs/milestones/PROGRESS.md` 与当前里程碑文件。先检查真实代码和验收记录，不重复创建；证据见各阶段 VALIDATION。

M1参数已由用户确认，实施前必读 `protocol/specifications/game-core-v1.md`。切割以完整覆盖原图为硬要求，数量允许近似；不得恢复已取消的数量误差门槛或数量偏差二次确认。M1 已有真实 Core / 最小 Kotlin 兼容模块，不重复创建；最终验收状态与限制见 M1-VALIDATION / PROGRESS。

M2 P1–P3亦已确认：必读 `protocol/specifications/game-core-v2.md` 和 `docs/milestones/M2-PARAMETER-PROPOSAL.md`。v2原子托盘事务显式启用，默认v1及其Schema/Golden保留；definition保持v1，禁止静默迁移或修改摘要含义。渲染固定标准预算；M3参数确认见下段。

M3 P1–P6已由用户全部确认，实施前必读 `protocol/specifications/game-core-v3.md`，确认来源为 `docs/milestones/M3-PARAMETER-PROPOSAL.md`。切割/摆放/三操作/辅助矩阵/本地计时评分和v3兼容策略按该基线执行，不重复把已确认值当候选。M3已实现并通过本机及真实CI四作业验收，v3代码/Schema/独立Golden已交付，8几何/785快照/80评分三方一致，M3-01–20=DONE；性能差距见M3-VALIDATION；不提前实现M4存档或M7/M8正式业务。

## 不可违反的约束
- 玩家端 React + TypeScript + Phaser 4；管理端独立 React+TS；服务端统一 Kotlin+Ktor、Gradle 多模块模块化单体。PostgreSQL、Exposed、Redis、云厂商 OSS、JWT+Refresh、RBAC、Docker Compose。不得擅自更换或增设独立 Node.js 后端。
- Puzzle Core 纯 TS，不依赖 UI、DOM、Phaser、IndexedDB、网络；Kotlin Verifier Core 不依赖 Ktor、Exposed、Redis。GameBridge 传命令和补丁，Phaser 不修改权威规则；React 不保存每帧全量拼块状态。
- 本地优先；本地上传图片及衍生资源禁止通过任何网络路径上传。V1.0 不云同步未完成游戏。
- 四种切割、三种操作、四种规则；无旋转；50步撤销，Redo仅预留；拖拽+吸附原子；挑战持续倒计时、超时只重试/退出；完成后冻结。
- 正式成绩仅服务端权威定义、重放、时间和评分；合法辅助/撤销不扣分、不做排名次级条件。用户/图/预设难度首次积分仅一次；PG 原子结算、流水和幂等约束；Redis 可重建，禁止直接修改排名。不要宣称反作弊无漏洞。
- 图片内容版本不可变，普通下架保护历史；无推荐难度；版权撤销单独处理。权限服务端默认拒绝，敏感操作审计，密钥不入 Git/前端/日志。
- 协议、规则、生成器、评分、哈希版本化；修改核心规则同步两端及 Golden Fixtures，A=B=Expected。禁止直接依赖默认浮点取整/Map 遍历/系统随机数。生产 DDL 由 Flyway 管理，不自动改表。

## 工作流程
1. 读取当前 milestone 与相关详细设计，核实前置依赖及 DECISIONS；未锁定高影响参数需先记录建议与影响，不静默把候选视为已确认。遇架构冲突登记 ADR，不能任意替换。
2. 按任务编号实施，优先最小可运行闭环；不提前生成无用模块或后续版本功能。保留现有无关改动。
3. 增加单元/集成/契约/跨语言/E2E 测试，执行真实命令，修复失败，不伪造测试/性能/部署结果。
4. 更新 API/Schema/迁移/设计文档、TASKS 状态及 PROGRESS，报告改动、实际测试、遗留问题。未验收不得 DONE。

## 实际命令与当前范围
- frontend：`pnpm install --frozen-lockfile`（首次生成 lock 后），`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`，`pnpm --filter @puzzle/web dev`，admin 同理。
- backend：`./gradlew check test assemble --dependency-verification strict`、`./gradlew :app:server-bootstrap:run`；Windows 用 gradlew.bat。migration-bootstrap、Flyway 与 DB/Redis 应用适配器在 M5 创建，M0 不做 DDL。
- Compose：`docker compose -f deploy/compose.yaml -f deploy/compose.dev.yaml up -d postgres redis mailpit`；实际环境用 config 校验。
- 共享协议：frontend 下 `pnpm protocol:check`；含 bootstrap 与 Game Core v1/v2/v3及通用几何v2 Schema / TS Golden；根目录 `bash scripts/check-core-fixtures.sh` 执行三个版本 TS=Kotlin=独立预期。核心改动执行两端 Fixtures；Kotlin M1–M3 不等于 M7 完整重放。
- `pnpm test:e2e`覆盖M0 POC（?poc=1）和M2真实交互；`pnpm benchmark:game`执行真实1000块场景采样。POC与正式渲染模块独立。工具链及Phaser适配器声明检查例外见ADR-005/006。

## Definition of Done
满足当前任务验收；正确架构与范围；真实构建与相关测试成功；异常/边界、安全、数据一致性；无敏感泄漏；契约/文档/进度同步。任何 P0 阻断不得发布。详细门禁见 `docs/engineering/TESTING_STRATEGY.md` 与 `docs/milestones/ACCEPTANCE_CRITERIA.md`。
