# M4 · 本地游戏完整版

## Objective
独立可用单机游戏、本地图片、存档、PC与移动布局。

## Dependencies
M3。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
LOCAL_STORAGE、UI_UX、SECURITY_POLICY；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M4-01 | IndexedDB + Dexie 数据库 | TODO |
| M4-02 | 本地图片导入及格式校验 | TODO |
| M4-03 | 图片裁剪及方向校正 | TODO |
| M4-04 | 图片本地资源管理 | TODO |
| M4-05 | 动态图片质量选择 | TODO |
| M4-06 | 游戏快照及增量状态持久化 | TODO |
| M4-07 | 自动存档 SaveManager | TODO |
| M4-08 | 50步撤销历史持久化 | TODO |
| M4-09 | Camera、托盘及工作空间恢复 | TODO |
| M4-10 | 定期检查点及损坏存档恢复 | TODO |
| M4-11 | 本地存档列表 | TODO |
| M4-12 | 继续、重命名、删除及重新开始 | TODO |
| M4-13 | 存档导出与导入 | TODO |
| M4-14 | 图片引用保护及 LRU 清理 | TODO |
| M4-15 | 多标签页单写入控制 | TODO |
| M4-16 | PC 横屏布局 | TODO |
| M4-17 | 手机竖屏布局 | TODO |
| M4-18 | 手机横屏布局 | TODO |
| M4-19 | 多点触控及托盘手势 | TODO |
| M4-20 | Light / Dark / System 主题 | TODO |
| M4-21 | WebGL Context Lost 恢复 | TODO |
| M4-22 | 离线应用入口及 PWA 基础支持（建议） | TODO |
| M4-23 | 本地游戏完整 E2E 测试 | TODO |

## Deliverables
独立可用单机游戏、本地图片、存档、PC与移动布局。

## Acceptance Criteria
关 Ktor 仍能玩；本地图片无上传；恢复最后成功存档与50步历史；多标签单写；引用保护；导入导出；挑战不重置；旋转布局不重建；真机500/1000块测试。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G2；建议版本：v0.4.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
