# ADR-005 · M0 工具链与验证范围

状态：M0 工程实现选择；以实际构建/测试结果为准。未变更 ADR-001–004 的核心架构。

日期：2026-12-02。

依据 DECISIONS R01 和 M0-01–13，采用 frontend 下的 pnpm Workspace、两个独立 Vite 应用、backend 下的 Gradle Included Build + Convention Plugin。只创建 server-bootstrap、shared/protocol 和共享 TS 配置包；业务模块在对应里程碑创建。Node 24.11.1、pnpm 9.5.0、JDK 21、Gradle 8.14.3 固定；具体依赖以 package.json、pnpm-lock.yaml、Version Catalog、Gradle lockfile 和 verification-metadata.xml 为准。

前端 React 19.3.1、Vite 8.4.1、Phaser 4.2.1、TypeScript 5.9.3。npm 元数据表明 typescript-eslint 8.74.0 仅支持 TypeScript <6.1，因此不选择当前最新 TypeScript 7。后端 Ktor 3.6.2 发布 POM 使用 Kotlin 2.3.21，与 Gradle 8.14.3 位于官方支持范围。Detekt 1.23.8 CLI 使用独立 classpath 做源代码分析，不将应用 Kotlin 编译器覆盖到它的 classpath；ktlint 1.8.0 同样独立并纳入 check。

Phaser 4.2.1 自带声明有两处上游错误：全局 setFlipV 使用 this 返回类型，以及 SubmitterMeshToQuad.run 与父类型签名不兼容。因此仅 web tsconfig 设置 skipLibCheck=true，保留应用代码 strict/noUncheckedIndexedAccess/exactOptionalPropertyTypes；admin、工具配置和未来纯核心配置仍检查依赖声明。此例外只跳过 .d.ts 内部检查，不将 Phaser API 变成 any，也不修改 Phaser 运行时或核心选型。升级 Phaser 时重试取消例外。

POC 位于 web/src/poc，验证 Worker ImageBitmap/ArrayBuffer 传输、主线程回退、动态 CanvasTexture + Frame、双 Camera 输入、Canvas 路径、卸载和 GPU 恢复。它不是 M2 GameController、GameBridge 或拼图实现，不确定游戏坐标、规则、数量或评分参数。浏览器自动化矩阵采用 Chromium、Firefox、WebKit 及移动视口模拟；真机和性能验收仍属于后续里程碑。

健康检查只声明 scope=bootstrap，未宣称 PG/Redis 就绪；M5 再接入真实依赖健康、Exposed、Flyway 和认证。player/admin OpenAPI 只预留命名空间，唯一可执行契约是 bootstrap 健康响应；游戏 Golden Fixtures 从 M1 开始，不能把空目录视为已完成跨语言验证。

CI 使用设计推荐的 GitHub Actions，尚未配置远程仓库时仅交付可审查的流水线并执行本机同等命令，不把本机结果写成远程 CI 通过。生产部署、云资源和运维参数仍由 R18/M11 决策。

首轮真实 CI 的 backend/infrastructure 成功，但 frontend 浏览器安装持续约 13 分钟，尚未进入 E2E。改用与依赖同版本的官方 `mcr.microsoft.com/playwright:v1.65.2-noble`，固定 Registry 摘要 `sha256:d25b33f3d4d72b7cdc149823ebe8ced8df5d9cd2ceb543cfc92e1bfac071d2e5`，直接使用预装浏览器和系统依赖。Node/pnpm 仍按工程版本安装，测试项目和断言不变。此镜像仅用于 CI；不改变开发 Compose 或产品部署架构。依据 [Playwright 官方 CI](https://playwright.dev/docs/ci) 与 [Docker 文档](https://playwright.dev/docs/docker)。

第二轮 Firefox 日志确认容器 root 与 GitHub 挂载会话目录的 pwuser 所有权不匹配。容器以镜像已有 pwuser 运行，保持系统 HOME 定义；不修改测试或浏览器实现。

CI job 通过 `npm_config_store_dir` 将根目录 setup-node 缓存查询和 frontend 安装统一到仓库 .cache/pnpm，避免跨工作目录读取不同 store。普通本地开发继续使用 frontend/.npmrc 的项目内缓存。

参考：[Phaser 官方发布](https://phaser.io/download/phaser4)、[Ktor 发布](https://ktor.io/docs/releases.html)、[Kotlin/Gradle 兼容范围](https://kotlinlang.org/docs/gradle-configure-project.html)、[Detekt 编译器隔离说明](https://detekt.dev/docs/1.23.8/gettingstarted/gradle/)。
