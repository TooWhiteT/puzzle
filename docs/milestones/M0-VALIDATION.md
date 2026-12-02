# M0 实施与验收记录

日期：2026-12-02（Asia/Shanghai）。状态：DONE；13/13 任务验收完成，G0 通过。实现提交 `b8cdac5d0eb0796ae0d78478e9f7bf2c938a0d1e` 的 [GitHub Actions 46895189932](https://github.com/TooWhiteT/puzzle/actions/runs/46895189932) 三个作业全部 success；本机与 CI 浏览器均为 32 passed / 3 skipped / 0 failed。

## 任务证据

| 任务 | 实际交付与验收 |
|---|---|
| M0-01 | 本地 main Git 仓库；frontend/backend/protocol/deploy/docs 边界；用户指定远程 TooWhiteT/puzzle，读取 refs 确认为空仓库 |
| M0-02 | frontend/pnpm-workspace.yaml，4 个 workspace 项目；workspace:* 内部配置依赖，精确版本及 frozen install |
| M0-03 | apps/web，React + TS + Vite，5173 实际启动、独立生产构建及浏览器验证 |
| M0-04 | apps/admin，独立 React + TS，5174 实际启动、独立构建；不加载 Phaser 或共享认证实例 |
| M0-05 | Ktor Netty 启动；三个实际 HTTP 健康探针；4 项 JUnit 测试及可分发包 |
| M0-06 | Gradle 8.14.3 Wrapper、两个 Kotlin 子模块、Included Build、Convention Plugin，JDK 21 编译及 JUnit 门禁 |
| M0-07 | Version Catalog，pnpm 完整性锁、Gradle 各构建/模块锁、Wrapper 分发校验、依赖 SHA-256；strict 模式构建成功 |
| M0-08 | ESLint/Prettier/TS、ktlint/Detekt 实际执行并通过，build-logic 及 Gradle 脚本也接受格式检查 |
| M0-09 | 3 份 OpenAPI 3.1、1 个健康 JSON Schema、4 个有效/无效独立用例、Ktor 预期响应对照、独立 protocol:check 命令 |
| M0-10 | PG/Redis/Mailpit 固定版本与官方 Registry 摘要；Secret Files；只绑定本机；真实健康检查、SELECT 1、认证 Redis PING、Mailpit readyz 通过 |
| M0-11 | GitHub Actions frontend/backend/infrastructure 三个作业全部成功；严格依赖、真实 HTTP、Compose、五项目浏览器矩阵及缓存收尾通过 |
| M0-12 | 根 README/AGENTS、开发手册、协议说明、ADR-005、DECISIONS、任务及验收记录同步 |
| M0-13 | Phaser 4.2.1 POC；Worker/Bitmap/像素传输、CanvasTexture + Frame、双 Camera、点击/拖动/触摸点击、回退、释放、Chromium GPU 恢复 |

## 实际环境与命令

本机 macOS arm64；Node 24.11.1、pnpm 9.5.0、Oracle JDK 21.0.5、Gradle 8.14.3、Docker 29.5.2 CLI / Compose 5.1.4。浏览器由 Playwright 1.65.2 固定下载：Chromium 159.0.8154.6、Firefox 159.0、WebKit 27.2。

本任务使用项目内缓存 `GRADLE_USER_HOME=<仓库>/.cache/gradle` 和 `PLAYWRIGHT_BROWSERS_PATH=<仓库>/.cache/playwright`；下表省略此环境变量前缀。

| 实际运行命令 | 结果 |
|---|---|
| frontend: `pnpm install`，之后 `pnpm install --frozen-lockfile` | 成功；生成并固定锁文件，strict peer dependencies 无冲突 |
| frontend: `pnpm check` | 成功；Prettier、ESLint、两个应用及工具/Worker TS 检查、Vitest 1/1、协议及双端构建 |
| frontend: `pnpm protocol:check` | Spectral 无 warning/error；Ajv 严格 2020-12 和 4 个独立用例通过 |
| frontend: `pnpm build` | 两个独立生产产物成功；Phaser 单独延迟加载 chunk，见下文体积提示 |
| frontend: `pnpm test:e2e` | 35 个测试实例：32 passed、3 skipped、0 failed；用时 19.8s |
| frontend: web/admin `dev` | 5173/5174 实际启动；额外以 Playwright CLI 检查玩家端 StrictMode、WebGL、Worker Bitmap、2 Cameras，并保存截图 |
| backend: `./gradlew ktlintBuildLogicFormat ktlintFormat check test assemble resolveAndLockAll --write-locks --write-verification-metadata sha256 --no-daemon --console=plain` | 完成初始化锁与 SHA-256；不作为冻结依赖验收的替代 |
| backend: `./gradlew check test assemble --dependency-verification strict --warning-mode all --no-daemon` | BUILD SUCCESSFUL；4/4 JUnit 通过；ktlint/Detekt、构建逻辑检查及分发 tar/zip 通过；最终无 Gradle deprecation 报告 |
| backend: `./gradlew :app:server-bootstrap:run` + 三个 `/health/*` HTTP GET | 真实 Netty 返回 200 和独立预期 JSON，scope=bootstrap |
| root: `docker compose -f deploy/compose.yaml -f deploy/compose.dev.yaml config --quiet` | 通过 |
| root: `bash scripts/check-infra.sh` | 通过；3 个容器均 Healthy，PG SELECT 1、带认证 Redis PING、Mailpit readyz 成功 |
| root: `git check-ignore deploy/secrets/* .cache/gradle frontend/node_modules` | 开发凭据、缓存和依赖目录被忽略；凭据值未输出 |
| GitHub Actions: frontend/backend/infrastructure | [46895189932](https://github.com/TooWhiteT/puzzle/actions/runs/46895189932) 全部 success；Ubuntu 24.04、固定 Playwright 镜像及 pwuser、JDK 21；浏览器 32 passed/3 skipped/0 failed（37.7s），pnpm cache saved |

浏览器项目：Desktop Chromium、Desktop Firefox、Desktop WebKit、Pixel 7 Chromium 模拟、iPhone 13 WebKit 模拟。每个项目验证两个应用入口、实际纹理像素、两 Camera 分离输入、主线程/像素回退、Worker 故障回退、重复挂载释放。桌面测试拖动释放，移动模拟测试实际 touchscreen tap。默认 Worker 可按能力选择 Bitmap 或像素传输。

GPU 故障注入仅配置 Chromium 桌面/移动模拟，两个实例实际通过，并在恢复后读取正确纹理像素。Firefox/WebKit/移动 WebKit 共 3 个实例明确跳过此故障注入；不将其计入通过。移动真机、多指手势、长期资源/性能、完整存档恢复和全浏览器 GPU 故障验证留在 M2/M4 对应验收。

## 已发现并修复的问题

- 本机默认 npm 镜像返回 404：项目 `.npmrc` 固定官方 Registry，未更改用户全局配置。
- 最新 TS 超出当前 ESLint 解析器支持范围：固定 TypeScript 5.9.3；Phaser 上游声明问题按 ADR-005 限定处理。
- Detekt 文件命名/长行和 ktlint CLI 根项目 variant/classpath 问题：拆分 ServerConfig、格式化代码、选择 isolated shadow runtime；保留并执行检查。
- 健康响应的默认字段需显式序列化：Ktor JSON encodeDefaults=true，测试与独立 Fixture 相等。
- Docker 引擎最初未运行：启动后重做真实容器健康与烟测，最终通过。
- 开发入口 favicon 404：声明空 favicon 后修复；未创建未经确认的品牌资源。

## 远程 CI 验收与修复记录

- 最终 [CI 46895189932](https://github.com/TooWhiteT/puzzle/actions/runs/46895189932)：frontend、backend、infrastructure 全部 success，所有 post 步骤成功，G0 放行。验收绑定上述实现提交；后续验收状态文档提交仅同步 Markdown 状态。
- 首轮 [CI 46890954104](https://github.com/TooWhiteT/puzzle/actions/runs/46890954104)，实现提交 `9ab75297d190091782782bd1c0a39e6ca16afe7f`：backend/infrastructure 成功；frontend 工程检查成功，但 Ubuntu 系统依赖下载持续约 13 分钟未进入测试。切换到固定摘要的同版本官方 Playwright 镜像重新运行；首轮已由新推送取消，未宣称整体通过。Node/pnpm、浏览器测试矩阵和断言不变。
- 第二轮 [CI 46893503062](https://github.com/TooWhiteT/puzzle/actions/runs/46893503062)，提交 `eb88b7d78dfe4a8e9a940869b1aaefb53e86c84a`：backend/infrastructure 成功；浏览器 26 passed/7 failed/2 skipped。7 项失败均为 Firefox 拒绝 root 在 pwuser 所有的会话目录启动。容器改用已有 pwuser，保持 HOME 定义、矩阵与断言，重新验收。
- 第三轮 [CI 46894496039](https://github.com/TooWhiteT/puzzle/actions/runs/46894496039)，提交 `14cfbdce9220b225a4f110e94f25ce2bac9845ef`：backend/infrastructure 成功，浏览器 32 passed/3 skipped/0 failed（27.8s）；post setup-node 缓存步骤因路径不存在失败。缓存步骤在仓库根目录读取默认 store，而 Workspace 在 frontend 下按项目配置使用 .cache/pnpm；通过 CI job 级 npm_config_store_dir 统一绝对路径，重新验证整个流水线。

## 剩余事项与范围

- Phaser 声明检查例外及取消条件见 ADR-005。应用源码仍为严格类型检查，纯 Core 尚未实现。
- Phaser 压缩前 chunk 约 1,367.67 kB / gzip 357.12 kB，触发 Vite 默认 500 kB 提示；它已独立延迟加载。M0 没有性能目标验收或体积达标承诺，M2/M11 按实际负载评估。
- 未接入 Exposed/Flyway/Redis 应用层、JWT/RBAC、OSS、业务 API 或任何正式成绩；这是 M0 范围边界，相关后续任务仍 TODO。
- 未锁定坐标/数量/吸附/评分/随机源等候选游戏参数，未伪造游戏 Golden Fixtures，也未变更核心选型或产品规则。

下一阶段建议：进入 M1 前，对 R03/R04/R05/R06/R14 形成明确建议、影响和确认记录，再按 M1-01 起实施纯 TS 定义、方块几何、状态、命令/撤销与最小 Kotlin 协议兼容测试。M0 无未解决的 G0 阻断项，真机/性能等后续验收范围如上。
