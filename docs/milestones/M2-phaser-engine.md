# M2 · Phaser 4 游戏渲染与基础交互

## Objective
动态纹理图集、游戏引擎、GameBridge、浏览器可交互 Demo。

## Dependencies
M1。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
PHASER_ENGINE、PUZZLE_CORE、UI_UX；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M2-01 | GameController 与 Phaser 生命周期 | TODO |
| M2-02 | BootScene、PuzzleScene | TODO |
| M2-03 | Web Worker 图片处理基础设施 | TODO |
| M2-04 | 拼块纹理动态裁剪 | TODO |
| M2-05 | MaxRects 多页纹理图集 | TODO |
| M2-06 | TextureAtlasManager | TODO |
| M2-07 | PieceRenderer | TODO |
| M2-08 | GroupRenderer | TODO |
| M2-09 | RenderRegistry | TODO |
| M2-10 | Camera 缩放、平移、边界控制 | TODO |
| M2-11 | 鼠标及触摸输入 | TODO |
| M2-12 | 空间索引与精确命中检测 | TODO |
| M2-13 | 拖拽预览与释放命令 | TODO |
| M2-14 | StatePatch 增量渲染 | TODO |
| M2-15 | 虚拟化碎片托盘 | TODO |
| M2-16 | GameBridge | TODO |
| M2-17 | React 游戏工作台 | TODO |
| M2-18 | 基础吸附动画及完成反馈 | TODO |
| M2-19 | 纹理资源释放及场景销毁 | TODO |
| M2-20 | 1000块渲染性能基准测试 | TODO |

## Deliverables
动态纹理图集、游戏引擎、GameBridge、浏览器可交互 Demo。

## Acceptance Criteria
方块图可拖动、吸附、撤销、托盘取放、Camera；React 不重建 Phaser；release 一次命令；1000块性能基准；托盘核心命令先补齐。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G2；建议版本：v0.2.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
