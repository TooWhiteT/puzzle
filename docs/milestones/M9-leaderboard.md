# M9 · Redis 排行榜与官方挑战

## Objective
四榜四周期、挑战中心、成绩审核、积分冲正及重建。

## Dependencies
M8。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
LEADERBOARD、DATABASE_DESIGN、API_DESIGN；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M9-01 | Leaderboard Scope | TODO |
| M9-02 | 日、周、月、总榜周期计算 | TODO |
| M9-03 | PostgreSQL 排行榜投影 | TODO |
| M9-04 | 个人最佳成绩计算 | TODO |
| M9-05 | 周期积分聚合 | TODO |
| M9-06 | 固定宽度排名编码 | TODO |
| M9-07 | Redis ZSET + Hash | TODO |
| M9-08 | Lua 原子更新 | TODO |
| M9-09 | Scope Revision 同步 | TODO |
| M9-10 | Outbox 投影任务 | TODO |
| M9-11 | 四类排行榜查询 | TODO |
| M9-12 | 我的排名 | TODO |
| M9-13 | 附近排名 | TODO |
| M9-14 | 榜单版本化分页 | TODO |
| M9-15 | 官方挑战活动 | TODO |
| M9-16 | 挑战配置及参与资格 | TODO |
| M9-17 | 成绩审核及作废 | TODO |
| M9-18 | 积分冲正 | TODO |
| M9-19 | 排行榜重建 | TODO |
| M9-20 | Generation 原子切换 | TODO |
| M9-21 | 历史排行榜归档 | TODO |
| M9-22 | 玩家端排行榜页面 | TODO |
| M9-23 | 玩家端挑战中心 | TODO |
| M9-24 | 管理端赛事管理 | TODO |
| M9-25 | 管理端成绩审核 | TODO |
| M9-26 | 管理端积分及排行榜管理 | TODO |
| M9-27 | 排行榜可靠性及压力测试 | TODO |

## Deliverables
四榜四周期、挑战中心、成绩审核、积分冲正及重建。

## Acceptance Criteria
每Scope个人最佳；稳定同分；休闲无竞技榜；重复事件无重复积分；跨周期；作废下一有效成绩；Redis全丢/并发重建；PG排序一致；禁止手改排名。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G5；建议版本：v0.7.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
