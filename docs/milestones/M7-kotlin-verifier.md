# M7 · Kotlin Puzzle Verifier

## Objective
纯 Kotlin 重放核心、完整共享协议、跨语言确定性测试。

## Dependencies
M1、M3；正式集成M5、M6。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
PUZZLE_VERIFIER、PUZZLE_CORE、GAME_RULES；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M7-01 | 独立 Kotlin Verifier Core 模块 | TODO |
| M7-02 | 定点数及坐标精度 | TODO |
| M7-03 | PuzzleDefinition 协议解析 | TODO |
| M7-04 | 几何结构及邻接图验证 | TODO |
| M7-05 | 权威初始状态校验 | TODO |
| M7-06 | GroupRegistry | TODO |
| M7-07 | Kotlin SnapResolver | TODO |
| M7-08 | 分组合并与工作空间 | TODO |
| M7-09 | 托盘及整理命令 | TODO |
| M7-10 | 确定性命令重放 | TODO |
| M7-11 | 50步撤销验证 | TODO |
| M7-12 | 三种操作模式验证 | TODO |
| M7-13 | 四种规则模式验证 | TODO |
| M7-14 | 游戏完成条件验证 | TODO |
| M7-15 | JCS + SHA-256 状态哈希 | TODO |
| M7-16 | BigInteger 精确评分算法 | TODO |
| M7-17 | 非法操作及边界检测 | TODO |
| M7-18 | 48种基础玩法 Golden Fixtures | TODO |
| M7-19 | 跨语言随机命令序列测试 | TODO |
| M7-20 | 协议历史版本兼容 | TODO |
| M7-21 | 大规模日志重放性能测试 | TODO |
| M7-22 | 验证资源消耗限制 | TODO |

## Deliverables
纯 Kotlin 重放核心、完整共享协议、跨语言确定性测试。

## Acceptance Criteria
48组合，TS=Kotlin=独立预期；边界取整、多候选、撤销、评分一致；非法命令拒绝；1000块/10000命令基准；不依赖Ktor/Exposed/Redis。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G4；建议版本：阶段交付。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
