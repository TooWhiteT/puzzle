# M10 · 全平台功能集成及 UI/UX

## Objective
全平台页面与真实业务闭环，Release Candidate。

## Dependencies
M4、M6、M8、M9。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
PRD、UI_UX、VERSION_SCOPE；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M10-01 | 统一 Design Token | TODO |
| M10-02 | 公共 UI 组件完善 | TODO |
| M10-03 | Light / Dark / System 完整适配 | TODO |
| M10-04 | 玩家端导航及响应式布局 | TODO |
| M10-05 | 首页精选、快速开始及继续游戏 | TODO |
| M10-06 | 图库瀑布流及网格切换 | TODO |
| M10-07 | 游戏创建基础与高级配置 | TODO |
| M10-08 | 工作台工具栏与托盘交互完善 | TODO |
| M10-09 | 可拖动、缩放的原图参考窗口 | TODO |
| M10-10 | 游戏暂停及退出确认 | TODO |
| M10-11 | 本地和正式结算状态展示 | TODO |
| M10-12 | 我的拼图及本地存储管理 | TODO |
| M10-13 | 个人历史、积分及排行榜集成 | TODO |
| M10-14 | 管理后台统一布局 | TODO |
| M10-15 | 管理端权限菜单完善 | TODO |
| M10-16 | 所有页面 Loading、Empty、Error 状态 | TODO |
| M10-17 | 网络断开及恢复处理 | TODO |
| M10-18 | 游戏中途登录及退出处理 | TODO |
| M10-19 | 国际化基础设施及首版文案 | TODO |
| M10-20 | 键盘操作及基础无障碍支持 | TODO |
| M10-21 | 浏览器兼容性修复 | TODO |
| M10-22 | 全平台 E2E 测试 | TODO |
| M10-23 | Release Candidate 功能冻结 | TODO |

## Deliverables
全平台页面与真实业务闭环，Release Candidate。

## Acceptance Criteria
游客/回访/注册/竞技/挑战/图库管理员/赛事/审核/超管完整旅程；响应式与异常状态；无生产假数据；冻结功能范围。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G6；建议版本：v0.9.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
