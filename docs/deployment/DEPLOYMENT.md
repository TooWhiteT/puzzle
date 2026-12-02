# Docker Compose 部署与运维

## 开发环境
React web 5173/admin 5174、Ktor 8080；Compose PostgreSQL 5432、Redis 6379、Mailpit 8025，仅本机绑定。M0 实际命令如下；Worker、OSS Provider 和 Flyway 入口在对应后续里程碑创建：
```bash
docker compose -f deploy/compose.yaml -f deploy/compose.dev.yaml up -d postgres redis mailpit
cd frontend && pnpm install --frozen-lockfile
pnpm --filter @puzzle/web dev
# 另终端：pnpm --filter @puzzle/admin dev
# 后端目录：
./gradlew :app:server-bootstrap:run
```
首次启动前先在根目录运行 `python3 scripts/dev-secrets.py`，再对 Compose 使用 `up -d --wait`。前端与 Gradle 锁文件已由 M0 生成；依赖和镜像摘要固定。M0 不做数据库 DDL，也不宣称应用已接入 PG/Redis。完整实测步骤见 DEVELOPMENT_SETUP 和 M0-VALIDATION。

## 生产拓扑
Internet→Nginx TLS→独立 web/admin 静态站点与 Ktor API；私网 PostgreSQL/Redis/Worker；外部 OSS/CDN/SMTP；监控内网。玩家与管理端各自同源反代 `/api/v1` 或 `/api/admin/v1`，不公开另一命名空间；域名示例 www.example.com / admin.example.com / assets.example.com。仅 Nginx 公网80/443（80用于 HTTPS 跳转等）。依赖服务不暴露公网，受控出网。

| Compose service | 说明 |
|---|---|
| nginx / web / admin | TLS、路由、独立静态产物 |
| api / migrate | Ktor、一次性 Flyway；依赖数据库健康及迁移成功 |
| worker-verification / worker-image / worker-projection / worker-maintenance | 同 Kotlin 代码库，按角色启动；维护可合并 |
| postgres / redis | 持久化 PG；Redis 可重建，按需拆分 |
| prometheus / grafana | 建议监控；仅内部 |
| backup | 独立远程备份与恢复计划 |

Docker 多阶段构建：Node+pnpm→静态 Nginx，JDK+Gradle→JRE，图片 Worker 额外 libvips，Migration 独立镜像。固定版本/digest、非 root、最小权限、资源限制。Compose healthcheck + service_healthy + service_completed_successfully，不能仅凭容器启动判断就绪。PostgreSQL 卷路径按锁定镜像确定。单机 Compose 不承诺高可用或零停机。

配置 `deploy/compose.yaml` + dev/prod/monitoring override；Nginx 正确 Host/可信代理、限流、超时、大小。index.html no-cache，hash JS/CSS immutable，保留旧 chunks，Service Worker 及时验证。认证响应 no-store。环境变量非秘密，DB/Redis 密码、JWT 私钥、OSS/SMTP 凭证采用 Secret Files/云身份；禁止 Git、VITE_*、日志、镜像泄露。

## 发布、迁移与回滚
构建固定镜像→preflight→备份→Flyway→API/Worker→前端→smoke→健康指标。Expand/Migrate/Contract 保持数据库前后兼容；回退镜像不等于回退数据库，破坏性迁移需专门方案。历史协议与图片版本仍可恢复，活动游戏不强制刷新。保留已发布镜像、文档及兼容范围。

## 可观测性与降级
Micrometer+Prometheus+Grafana、Logback JSON，Node Exporter/cAdvisor 按需，后续 OpenTelemetry/Loki。指标：API QPS/P95/P99/5xx、JVM Heap/GC、PG 连接/锁/慢查询、Redis 内存/延迟、Verifier 耗时/积压、Outbox/排行 revision 延迟、OSS/处理任务、主机磁盘/网络。禁止 User ID/Session ID 高基数标签。内部 `/health/live` `/health/ready` `/health/startup`。PG 不可用暂停在线；Redis 降级或安全拒绝；OSS 不可用已缓存图继续；Worker/邮件故障任务持久化等待；本地游戏不受在线故障影响。

## 备份与容量
PG 定期逻辑备份及物理基础备份+连续 WAL 做 PITR；逻辑 pg_dump 不能直接作为 WAL 恢复基底。备份远程独立存储并加密，恢复演练联合检查 OSS 引用；官方原图版本保护、JWT 密钥加密备份、部署配置版本化。Redis 排名重建。V1 本地游戏无云端备份，用户导出。

候选 RPO≤15min、RTO≤60min，必须实际演练。初始资源：开发2–4核/4–8GB/60GB；生产8核16GB/150GB+ SSD；扩容16核32GB/300GB+；无需 GPU。8核16GB 起步候选，不代表在线容量保证；根据日志/备份/WAL、CPU、图集流量、验证任务及 Redis 内存压测调整。建议初期控制每类 Worker 并发2、投影1，测量 JVM 实际 RSS 而非仅 heap。生产域名、厂商、预算、负载、备份工具未定，M11 锁定。
