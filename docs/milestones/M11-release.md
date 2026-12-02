# M11 · 性能、安全、部署与 V1.0 发布

## Objective
正式镜像、部署、监控、备份、验收报告及上线。

## Dependencies
M10。先检查前置验收和 PROGRESS，不重复已有实现。

## Scope & references
DEPLOYMENT、TESTING_STRATEGY、SECURITY_POLICY；先读根 AGENTS 与 docs/DECISIONS.md。

## Out of Scope
不实现后续里程碑或 V1.1+ 功能；必要前置依赖在当前阶段补齐并记录。

## Tasks
| 任务编号 | 开发任务 | 初始状态 |
|---|---|---|
| M11-01 | Puzzle Core 性能优化 | TODO |
| M11-02 | Phaser 视口裁剪及对象池优化 | TODO |
| M11-03 | GPU 纹理内存预算优化 | TODO |
| M11-04 | 移动端动态画质策略 | TODO |
| M11-05 | 1000块拼图真机测试 | TODO |
| M11-06 | 2000～5000块扩展能力测试 | TODO |
| M11-07 | 浏览器内存泄漏检查 | TODO |
| M11-08 | Kotlin Verifier 性能压测 | TODO |
| M11-09 | Ktor API 压力测试 | TODO |
| M11-10 | PostgreSQL 慢查询及索引优化 | TODO |
| M11-11 | Redis 容量及榜单压测 | TODO |
| M11-12 | OSS 批量处理性能测试 | TODO |
| M11-13 | 用户认证安全测试 | TODO |
| M11-14 | RBAC 越权测试 | TODO |
| M11-15 | 竞技协议及异常数据测试 | TODO |
| M11-16 | 图片上传安全测试 | TODO |
| M11-17 | 依赖漏洞与 Docker 镜像扫描 | TODO |
| M11-18 | Dockerfile 多阶段构建 | TODO |
| M11-19 | Docker Compose 生产部署 | TODO |
| M11-20 | Nginx、HTTPS 及域名配置 | TODO |
| M11-21 | Prometheus、Grafana 监控 | TODO |
| M11-22 | PostgreSQL 备份及 PITR 恢复演练 | TODO |
| M11-23 | CI/CD 发布及回滚演练 | TODO |
| M11-24 | 隐私政策、用户协议及图片授权检查 | TODO |
| M11-25 | V1.0 正式发布验收 | TODO |

## Deliverables
正式镜像、部署、监控、备份、验收报告及上线。

## Acceptance Criteria
真实设备1000块目标、2000/5000专项；API/Verifier/Redis/图片压测；安全及依赖扫描；生产Compose/TLS/监控；备份恢复及回滚演练；无P0。

## Test Commands
前端：pnpm lint/typecheck/test/build；后端：./gradlew check/test；共享协议：M0 建立并记录实际运行命令；涉及真实基础设施时 Testcontainers/E2E；具体命令以初始化工程脚本为准。

## Risks
未锁定的参数见 DECISIONS；POC 未通过时登记 BLOCKED 或提出 ADR，不擅自替换已确认架构。

## Completion Report
- 状态：TODO；尚无代码或测试结果。
- 验收门禁：G6；建议版本：v1.0.0。
- 完成后补充变更文件、实际命令、输出摘要、未解决问题及验收证据，更新 TASKS/PROGRESS。
