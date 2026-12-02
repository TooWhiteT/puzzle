# M6 · 官方图库、OSS 与运营后台

## Objective
官方图资源服务、分类收藏、后台上传管理及可信定义工具。

## Dependencies
M5；游戏接入依赖M4。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
ASSET_SERVICE、DATABASE_DESIGN、API_DESIGN；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M6-01 | 官方图库数据库模型 | TODO |
| M6-02 | 主分类、标签及专题 | TODO |
| M6-03 | 图片内容版本管理 | TODO |
| M6-04 | 云厂商 OSS Provider | TODO |
| M6-05 | Staging、Originals、Assets 存储隔离 | TODO |
| M6-06 | Upload Intent 临时授权 | TODO |
| M6-07 | 管理端批量直传 | TODO |
| M6-08 | 图片处理 Worker | TODO |
| M6-09 | libvips 图片标准化 | TODO |
| M6-10 | 五级图片资源生成 | TODO |
| M6-11 | 内容哈希及重复上传检测 | TODO |
| M6-12 | CDN 分发及跨域访问 | TODO |
| M6-13 | 图片发布、下架及撤销 | TODO |
| M6-14 | 版权及授权信息管理 | TODO |
| M6-15 | 临时资源清理 | TODO |
| M6-16 | 图库搜索、筛选及分页 API | TODO |
| M6-17 | 用户收藏及游客收藏导入 | TODO |
| M6-18 | 玩家端首页 | TODO |
| M6-19 | 玩家端图片广场 | TODO |
| M6-20 | 图片详情及游戏创建页面 | TODO |
| M6-21 | 管理端官方图库管理 | TODO |
| M6-22 | 分类、标签及专题管理 | TODO |
| M6-23 | 上传及图片处理任务管理 | TODO |
| M6-24 | 官方 PuzzleDefinition 构建工具 | TODO |
| M6-25 | 官方几何定义导入及初步校验 | TODO |
| M6-26 | 首批100～300张图片导入计划 | TODO |

## Deliverables
官方图资源服务、分类收藏、后台上传管理及可信定义工具。

## Acceptance Criteria
实际云端上传与五级资源；EXIF、版本和下架保护；CORS像素读写；RBAC；官方收藏；本地图无外传；合法图库100–300张上线准备；定义导入校验。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G3；建议版本：v0.5.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
