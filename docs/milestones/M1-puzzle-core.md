# M1 · Puzzle Core 最小可运行版本

## Objective

纯 TypeScript 核心、方块切割、自由模式、撤销及基础跨语言测试。

## Dependencies

M0。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references

PUZZLE_CORE、GAME_RULES、共享协议；先读根 AGENTS 与 docs/DECISIONS.md。

2026-12-02用户已确认 [Game Core v1参数基线](../../protocol/specifications/game-core-v1.md)。P3以完整覆盖原图优先，数量允许近似，不设数量误差门槛；P4与其余参数已同意。编码须按该基线实施，参数确认不计任务完成。

## Out of Scope

不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks

| 任务编号 | 开发任务                       | 状态    |
| -------- | ------------------------------ | ------- |
| M1-01    | PuzzleConfig、PuzzleDefinition | TESTING |
| M1-02    | 定点数坐标与统一几何模型       | TESTING |
| M1-03    | 方块切割生成器 SquareGenerator | TESTING |
| M1-04    | 拼块数量计算系统               | TESTING |
| M1-05    | SharedEdge 与 AdjacencyGraph   | TESTING |
| M1-06    | PuzzleState 状态模型           | TESTING |
| M1-07    | GroupRegistry 分组管理         | TESTING |
| M1-08    | GroupOffset 坐标机制           | TESTING |
| M1-09    | 自由拼图桌 Workspace           | TESTING |
| M1-10    | 自动吸附 SnapSystem            | TESTING |
| M1-11    | 拼块与拼图组合并               | TESTING |
| M1-12    | Command System 原子命令        | TESTING |
| M1-13    | 50步撤销及增量补丁             | TESTING |
| M1-14    | 进度与完成条件计算             | TESTING |
| M1-15    | 状态序列化与恢复               | TESTING |
| M1-16    | 强类型事件与 StatePatch        | TESTING |
| M1-17    | 基础 Golden Fixtures           | TESTING |
| M1-18    | Kotlin 最小协议兼容测试        | TESTING |

## Deliverables

纯 TypeScript 核心、方块切割、自由模式、撤销及基础跨语言测试。

## Acceptance Criteria

原图完整覆盖、无缝隙/内部重叠、各块正面积、种子复现；数量可近似但须展示实际数，不以误差阈值判失败；邻接/组唯一；释放吸附；50步撤销；序列化恢复；自由完成；无UI依赖；基础TS/Kotlin一致；实际1000块逻辑基准。

## Test Commands

前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks

未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report

- 状态：TESTING；M1-01–18 的实现及本机验收已通过，远程 CI 待核验。详见 [M1-VALIDATION](M1-VALIDATION.md)。
- 验收门禁：G1；建议版本：v0.1.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
