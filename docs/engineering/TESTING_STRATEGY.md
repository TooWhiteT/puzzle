# 测试策略与发布质量门禁

| 类型 | 推荐工具 / 核心要求 |
|---|---|
| TS 核心 | Vitest / fast-check，几何、邻接、状态不变量、命令及撤销 |
| Kotlin 核心 | JUnit 5 / Kotest，确定性与非法输入 |
| 跨语言 | Golden Fixtures，A=B=独立预期，48 玩法组合和随机命令 |
| UI | Testing Library / Playwright，生命周期、触控、横竖屏、离线 |
| API | Ktor testApplication、OpenAPI 契约、MSW Mock 仅开发 |
| DB/Redis | Testcontainers 真实 PostgreSQL/Redis，事务、唯一、并发、重建、迁移 |
| 性能 | Browser Benchmark、JMH、k6；固定设备/负载/版本/画质 |
| 安全 | 越权、JWT audience、刷新重放、CSRF、文件解码、请求上限、依赖扫描 |

候选行覆盖率：Puzzle Core/Verifier 95%，积分/认证 RBAC 90%，普通后端80%，React业务75%。覆盖率不替代关键分支和真实验收。所有 benchmark 报告注明硬件、浏览器/JVM、数据、P95、样本及是否达标。

| 门禁 | 放行条件 |
|---|---|
| G0 / M0 | 工程、依赖、Phaser/Worker POC |
| G1 / M1 | 核心算法、状态不变量与基础跨语言 |
| G2 / M2–M4 | 本地完整游戏、48 组合、存档、隐私、跨端 |
| G3 / M5–M6 | 认证、RBAC、图库、OSS 安全 |
| G4 / M7 | 跨语言确定性与评分 |
| G5 / M8–M9 | 权威结算、计时、幂等、排名一致性 |
| G6 / M10–M11 | 完整旅程、性能、安全、迁移、部署与恢复 |

P0 阻断：游戏状态损坏、跨语言不一致、非法正式成绩、重复积分、越权、本地图泄露、Redis 丢失权威数据、版本更新破坏存档、迁移或备份恢复失败。每任务实现验收、编译/构建、执行相关测试、更新契约与文档、记录真实结果；禁止虚报测试成功或跳过失败。
