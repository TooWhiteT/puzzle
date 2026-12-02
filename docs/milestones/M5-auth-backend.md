# M5 · Ktor 基础设施、认证与 RBAC

## Objective
在线服务基础、认证授权、安全审计、玩家与管理端登录。

## Dependencies
M0，可与M1–M4并行。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
AUTH_RBAC、BACKEND_ARCHITECTURE、DATABASE_DESIGN、API_DESIGN；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M5-01 | Ktor Server Bootstrap | TODO |
| M5-02 | PostgreSQL + Exposed + HikariCP | TODO |
| M5-03 | Flyway 数据库迁移 | TODO |
| M5-04 | Redis + Lettuce | TODO |
| M5-05 | 配置管理及依赖装配 | TODO |
| M5-06 | 统一异常及 RFC 9457 错误响应 | TODO |
| M5-07 | 参数校验及分页组件 | TODO |
| M5-08 | Idempotency 基础设施 | TODO |
| M5-09 | 用户账户及资料模型 | TODO |
| M5-10 | 邮箱注册与验证 | TODO |
| M5-11 | Argon2id 密码哈希 | TODO |
| M5-12 | JWT Access Token | TODO |
| M5-13 | Refresh Token 轮换 | TODO |
| M5-14 | 多设备会话及撤销 | TODO |
| M5-15 | 登录限流及密码重置 | TODO |
| M5-16 | 玩家端与管理端认证隔离 | TODO |
| M5-17 | RBAC 角色及权限管理 | TODO |
| M5-18 | Ktor Route 权限校验组件 | TODO |
| M5-19 | 管理员账户及 MFA（建议） | TODO |
| M5-20 | 管理端审计日志 | TODO |
| M5-21 | React API Client | TODO |
| M5-22 | 前端 RefreshCoordinator | TODO |
| M5-23 | 玩家注册、登录、个人中心 | TODO |
| M5-24 | 管理端登录及基础管理框架 | TODO |
| M5-25 | 用户及权限管理页面 | TODO |
| M5-26 | 认证安全与并发集成测试 | TODO |

## Deliverables
在线服务基础、认证授权、安全审计、玩家与管理端登录。

## Acceptance Criteria
游客可玩；认证注册刷新/重放/并发/会话撤销；玩家 token 不进后台；权限撤销和 Redis 故障不绕过；游戏不受登录变化影响；完整审计。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G3；建议版本：阶段交付。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
