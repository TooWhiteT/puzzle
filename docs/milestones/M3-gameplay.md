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
| M3-01    | 经典凹凸贝塞尔切割生成器    | TESTING  |
| M3-02    | 七巧板式几何模板生成器      | TESTING  |
| M3-03    | 受约束 Voronoi 多边形生成器 | TESTING  |
| M3-04    | 几何完整性验证器            | TESTING  |
| M3-05    | 四种初始碎片摆放策略        | TESTING  |
| M3-06    | 固定拼图板模式              | TESTING  |
| M3-07    | 混合拼图模式                | TESTING  |
| M3-08    | 休闲模式规则                | TESTING  |
| M3-09    | 经典模式规则                | TESTING  |
| M3-10    | 挑战模式连续倒计时          | TESTING  |
| M3-11    | 专家模式规则                | TESTING  |
| M3-12    | 原图预览                    | TESTING  |
| M3-13    | 幽灵参考图                  | TESTING  |
| M3-14    | 边缘碎片筛选                | TESTING  |
| M3-15    | 碎片自动整理                | TESTING  |
| M3-16    | 拼图桌背景切换              | TESTING  |
| M3-17    | 全局小地图                  | TESTING  |
| M3-18    | 游戏统计及本地单局评分      | TESTING  |
| M3-19    | 游戏暂停、完成、超时状态机  | TESTING  |
| M3-20    | 完整玩法测试矩阵            | TESTING  |

## Deliverables

全部四种切割、三种操作、四种规则，辅助工具与本地评分。

## Acceptance Criteria

48基础组合；不旋转/Redo；50步；进度与完成正确；普通后台暂停、挑战连续/超时终止；合法辅助/撤销不扣分；严格对照已确认v3参数/矩阵、精确截止和评分语义，并保留v1/v2兼容门禁。

## Test Commands

前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：根目录bash scripts/check-core-fixtures.sh；M3需新增v3独立预期/最小Kotlin兼容并保留v1/v2全部门禁；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks

未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report

- 状态：TESTING；切割/规则/辅助/状态机已实现，正在执行完整门禁；未验收不标DONE。
- 验收门禁：G2；建议版本：v0.3.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
