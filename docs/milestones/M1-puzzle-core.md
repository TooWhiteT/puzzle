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
| M1-01    | PuzzleConfig、PuzzleDefinition | DONE |
| M1-02    | 定点数坐标与统一几何模型       | DONE |
| M1-03    | 方块切割生成器 SquareGenerator | DONE |
| M1-04    | 拼块数量计算系统               | DONE |
| M1-05    | SharedEdge 与 AdjacencyGraph   | DONE |
| M1-06    | PuzzleState 状态模型           | DONE |
| M1-07    | GroupRegistry 分组管理         | DONE |
| M1-08    | GroupOffset 坐标机制           | DONE |
| M1-09    | 自由拼图桌 Workspace           | DONE |
| M1-10    | 自动吸附 SnapSystem            | DONE |
| M1-11    | 拼块与拼图组合并               | DONE |
| M1-12    | Command System 原子命令        | DONE |
| M1-13    | 50步撤销及增量补丁             | DONE |
| M1-14    | 进度与完成条件计算             | DONE |
| M1-15    | 状态序列化与恢复               | DONE |
| M1-16    | 强类型事件与 StatePatch        | DONE |
| M1-17    | 基础 Golden Fixtures           | DONE |
| M1-18    | Kotlin 最小协议兼容测试        | DONE |

## Deliverables

纯 TypeScript 核心、方块切割、自由模式、撤销及基础跨语言测试。

## Acceptance Criteria

原图完整覆盖、无缝隙/内部重叠、各块正面积、种子复现；数量可近似但须展示实际数，不以误差阈值判失败；邻接/组唯一；释放吸附；50步撤销；序列化恢复；自由完成；无UI依赖；基础TS/Kotlin一致；实际1000块逻辑基准。

## Test Commands

前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks

未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report

- 状态：DONE；M1-01–18 的实现、本机和远程四作业验收全部通过；G1通过。逐项证据见 [M1-VALIDATION](M1-VALIDATION.md)。
- 实际CI：[46924615980](https://github.com/TooWhiteT/puzzle/actions/runs/46924615980)；验收提交 `43cfc1e07c868b7903208e7c5c0cd340fbc5e8ff`。
- 验收门禁：G1 PASS；Core包版本：v0.1.0。
- TASKS / PROGRESS 已同步；M2–M11保持TODO。无M1阻断项，Kotlin完整重放、浏览器拼图交互和真机性能按后续阶段交付。
