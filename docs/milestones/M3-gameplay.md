# M3 · 完整拼图玩法

## Objective

全部四种切割、三种操作、四种规则，辅助工具与本地评分。

## Dependencies

M1、M2。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references

GAME_RULES、PUZZLE_CORE、PHASER_ENGINE；先读根 AGENTS 与 docs/DECISIONS.md。P1–P6已由用户完整确认，唯一参数基线为 [Game Core v3](../../protocol/specifications/game-core-v3.md)，确认记录见M3-PARAMETER-PROPOSAL。实现依据v3线格式，逐项验收状态见TASKS和M3-VALIDATION。

## Out of Scope

不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks

| 任务编号 | 开发任务                    | 初始状态 |
| -------- | --------------------------- | -------- |
| M3-01    | 经典凹凸贝塞尔切割生成器    | DONE     |
| M3-02    | 七巧板式几何模板生成器      | DONE     |
| M3-03    | 受约束 Voronoi 多边形生成器 | DONE     |
| M3-04    | 几何完整性验证器            | DONE     |
| M3-05    | 四种初始碎片摆放策略        | DONE     |
| M3-06    | 固定拼图板模式              | DONE     |
| M3-07    | 混合拼图模式                | DONE     |
| M3-08    | 休闲模式规则                | DONE     |
| M3-09    | 经典模式规则                | DONE     |
| M3-10    | 挑战模式连续倒计时          | DONE     |
| M3-11    | 专家模式规则                | DONE     |
| M3-12    | 原图预览                    | DONE     |
| M3-13    | 幽灵参考图                  | DONE     |
| M3-14    | 边缘碎片筛选                | DONE     |
| M3-15    | 碎片自动整理                | DONE     |
| M3-16    | 拼图桌背景切换              | DONE     |
| M3-17    | 全局小地图                  | DONE     |
| M3-18    | 游戏统计及本地单局评分      | DONE     |
| M3-19    | 游戏暂停、完成、超时状态机  | DONE     |
| M3-20    | 完整玩法测试矩阵            | DONE     |

## Deliverables

全部四种切割、三种操作、四种规则，辅助工具与本地评分。

## Acceptance Criteria

48基础组合；不旋转/Redo；50步；进度与完成正确；普通后台暂停、挑战连续/超时终止；合法辅助/撤销不扣分；严格对照已确认v3参数/矩阵、精确截止和评分语义，并保留v1/v2兼容门禁。

## Test Commands

前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：根目录bash scripts/check-core-fixtures.sh；M3需新增v3独立预期/最小Kotlin兼容并保留v1/v2全部门禁；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks

未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report

- 状态：DONE；20项功能任务及本机/CI真实构建、测试和独立契约已验收，见 [M3-VALIDATION](M3-VALIDATION.md)。1000块性能候选目标仍有差距，未认证真机。
- 验收门禁：G2；建议版本：v0.3.0。
- 已同步TASKS/PROGRESS和原始证据；M4–M11保持TODO。
