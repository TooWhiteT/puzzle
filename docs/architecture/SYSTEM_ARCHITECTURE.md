# 系统架构与数据权威

## 总体架构
```text
Player React             Admin React
  | GameBridge              | Admin API Client
  | Phaser 4                |
  | Puzzle Core             |
  | Worker + IndexedDB      |
  +--------- HTTPS REST ----+
              |
       Ktor modular monolith
              |
 Auth/User/RBAC | Gallery/Asset | Session/Verifier
 Scoring/Points | Leaderboard   | Challenge/Audit
              |
 PostgreSQL (authority) | Redis (index/cache)
              |
 Cloud OSS + CDN (official images)
```
玩家游戏本地运行，Phaser 是渲染适配器；纯 TS 核心是本地权威。Kotlin 独立 Verifier 是正式规则与评分的权威，PostgreSQL 保存正式结果，Redis 可重建。Worker 可执行图片处理、竞技验证与排行投影，但统一 Kotlin 项目，不额外设 Node.js HTTP 服务。

| 层 | 已确认/推荐 |
|---|---|
| Player | React + TypeScript + Phaser 4（确认）；Zustand/GameBridge 基准 |
| Admin | 独立 React + TypeScript（确认） |
| Backend | Ktor + Kotlin + Gradle 多模块模块化单体（确认） |
| Data | PostgreSQL + Exposed + Redis（确认） |
| Auth | JWT + Refresh Token + RBAC（确认） |
| Assets | 云厂商 OSS（确认，厂商待定）；CDN 推荐 |
| Verification | 独立 Kotlin 核心与共享协议测试（确认） |
| Deployment | Docker Compose（确认）；Nginx 推荐 |
| Repository | Monorepo / pnpm Workspace / Gradle Convention Plugin（推荐） |

## 数据流与边界
| 数据 | 存储权威 | 说明 |
|---|---|---|
| 本地上传图片/衍生图 | IndexedDB | 不上传，备份仅用户主动导出 |
| 未完成游戏/撤销/Camera | IndexedDB | V1.0 不做云存档同步 |
| 官方图片内容版本/元数据 | PostgreSQL | 不可变版本与引用关系 |
| 官方图片字节 | 云 OSS | CDN 分发授权资源 |
| 正式会话、日志、成绩 | PostgreSQL | 完整日志，异步重放 |
| 累计积分 | PostgreSQL | 首次资格 + 流水 + 余额 |
| 排名 | PostgreSQL 投影 + Redis | 结果可重建 |
| 权限/会话 | PostgreSQL | Redis 加速，不绕过权威校验 |

## 一致性与故障边界
应用事务跨模块协调，数据库中不做 OSS/Redis/邮件等远程副作用；Transactional Outbox 处理投影和通知。重复事件允许但消费者幂等。服务端异常不影响已可用的本地游戏；Redis 丢失不能丢失正式成绩；客户端浏览器存储可能被系统回收，需导出备份。在线服务与本地存档兼容独立版本。
