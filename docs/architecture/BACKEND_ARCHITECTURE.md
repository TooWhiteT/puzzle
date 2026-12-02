# Ktor 服务端架构

## 核心技术栈
已确认 Kotlin、Ktor、Gradle 多模块、PostgreSQL、Exposed、Redis、云厂商 OSS、自建 JWT+Refresh Token、RBAC、独立 Kotlin 验证器。推荐 JDK 21、Netty、kotlinx.serialization、HikariCP、Flyway、Lettuce、SLF4J/Logback、Micrometer/Prometheus、手动构造函数依赖注入。

```text
backend/
  app/server-bootstrap, worker-bootstrap, migration-bootstrap
  modules/auth, user, permission, gallery, category, collection, favorite
  modules/asset, game-session, puzzle-verifier-core, puzzle-verifier
  modules/scoring, points, leaderboard, challenge, audit, admin
  infrastructure/database, redis, oss, cdn, security, mail
  infrastructure/image-processing, monitoring
  shared/common, protocol, error, pagination, idempotency, testing
  build-logic, gradle/libs.versions.toml, gradlew
```
每个业务模块按 domain/application/infrastructure/presentation 包分层。Domain 不依赖框架和数据库模型。Application 编排事务；Repository interface 与持久化实现分离。禁止循环依赖、跨模块直接写内部 Exposed Table。通过服务接口与应用级协调器完成跨模块业务。

## 启动入口与工作进程
| 入口 | 职责 |
|---|---|
| server-bootstrap | Ktor REST、认证、权限、HTTP 错误、健康检查 |
| worker-bootstrap | verification / image-processing / projection / maintenance / all |
| migration-bootstrap | 独立 Flyway 迁移 |

建议生产按任务角色独立进程，开发可合并；同一代码库、同一数据库，仍是模块化单体。数据库 JDBC 阻塞任务使用受控执行器；验证 CPU 任务与数据库线程池分离；图片 Worker 隔离资源。Composition Root 统一构造 Clock、Repository、Service，业务不通过全局 Service Locator 取依赖。

## 模块协同
GameSession 固定权威初始状态，接收日志与计时事件；PuzzleVerifier 重放后返回确定性结果；Scoring 提供版本化策略；SettlementCoordinator 在一个 PostgreSQL 事务写正式成绩、积分资格、流水、余额及 Outbox。Leaderboard 异步消费；Audit 记录管理操作。异步任务采用租约、执行版本/fencing、重试退避及幂等提交。基础设施故障可重试，非法命令不得反复自动验证。
