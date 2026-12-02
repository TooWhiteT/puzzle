# 工程规范与模块边界

## 工程组织
Monorepo（建议），前后端独立构建与部署，`protocol/` 管共享契约，`deploy/` 管环境，`docs/` 管设计、里程碑及 ADR。不要提前生成几十个空模块。pnpm Workspace 内部依赖 workspace:*，锁文件提交；Gradle Wrapper、Version Catalog、build-logic Included Build + Convention Plugin；依赖锁定与校验，版本 M0 验证后固定。建议 Java 21、Node LTS；不追逐未验证的最新组合。

| TypeScript | Kotlin |
|---|---|
| strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes | Constructor Injection、data class、sealed interface |
| 限制 any/非空断言，明确公共类型，readonly | 避免 !!、全局状态、隐式系统时间/随机源 |
| Named Export、camelCase、PascalCase | Domain Error、Coroutine、Repository、Clock |
| ESLint/Prettier | ktlint/Detekt/Kover |

核心禁止框架依赖；前端 UI 不直接修改游戏状态，服务端 Domain 不依赖 Exposed/Ktor；跨模块禁止循环。Application 协调跨模块事务。API Contract、数据库迁移与版本化规则修改同步文档、测试。协议变化同时检查 TS/Kotlin。日志/事件不得泄露秘密及本地图。

## Git 与任务管理
轻量 Trunk-based：main 稳定可构建，feature/*、fix/*、refactor/*、chore/*，按需 release/*、hotfix/*。Conventional Commits，如 `feat(core): implement deterministic group merging`。平台 SemVer 与协议、几何、规则、评分、哈希版本独立。以任务编号推进；DONE 只在真实验收通过后标记，BLOCKED 说明阻塞，DEFERRED 说明原因与版本。

## CI/CD
推荐 GitHub Actions：格式/类型→单元与属性测试→OpenAPI/Schema/Golden Fixtures→PG/Redis/API 集成→前后端构建→Playwright→依赖/密钥/镜像扫描→固定版本镜像与 SBOM→环境审批、备份、迁移、部署、烟测。核心/协议变化两端必须测试。CI 工具具体版本 M0 锁定，生产部署 M11 验证。模块文档见相应 AGENTS。
