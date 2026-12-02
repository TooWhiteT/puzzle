# M8 · 正式游戏会话、评分与累计积分

## Objective
正式会话、日志上传、异步验证及原子结算。

## Dependencies
M4、M5、M6、M7。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
PUZZLE_VERIFIER、API_DESIGN、DATABASE_DESIGN、GAME_RULES；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M8-01 | 正式难度预设管理 | TODO |
| M8-02 | 游戏规则及评分策略版本 | TODO |
| M8-03 | 官方竞技配置管理 | TODO |
| M8-04 | REWARD 游戏会话 | TODO |
| M8-05 | RANKED 游戏会话 | TODO |
| M8-06 | CHALLENGE 游戏会话 | TODO |
| M8-07 | 开始、暂停、恢复及退出 | TODO |
| M8-08 | 服务端权威计时 | TODO |
| M8-09 | 挑战截止时间验证 | TODO |
| M8-10 | Heartbeat 会话检查 | TODO |
| M8-11 | IndexedDB 完整操作日志 | TODO |
| M8-12 | OperationSyncManager | TODO |
| M8-13 | 分批日志上传及幂等确认 | TODO |
| M8-14 | 正式成绩提交及冻结会话 | TODO |
| M8-15 | PostgreSQL Verification Jobs | TODO |
| M8-16 | 独立 Kotlin Verification Worker | TODO |
| M8-17 | 服务端权威评分 | TODO |
| M8-18 | 累计积分账户及流水 | TODO |
| M8-19 | 首次完成奖励资格 | TODO |
| M8-20 | 并发积分发放防护 | TODO |
| M8-21 | SettlementCoordinator 原子结算 | TODO |
| M8-22 | Transactional Outbox | TODO |
| M8-23 | 基础风险检测 | TODO |
| M8-24 | 前端异步成绩验证页面 | TODO |
| M8-25 | 用户正式游戏历史 | TODO |
| M8-26 | 积分流水及奖励状态页面 | TODO |
| M8-27 | 正式游戏端到端验收 | TODO |

## Deliverables
正式会话、日志上传、异步验证及原子结算。

## Acceptance Criteria
正式配置不可篡改；重试不重复开始/结算；同图同预设不重复积分；合法重放及权威时间；本地图/游客不发奖；断网资格及审核规则锁定；任务故障可恢复。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G5；建议版本：v0.6.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
