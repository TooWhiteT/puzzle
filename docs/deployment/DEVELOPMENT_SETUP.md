# 开发环境

M0 已建立实际工程，命令总览见根 README。固定 Node 24.11.1、pnpm 9.5.0、JDK 21、Gradle Wrapper 8.14.3，Docker Compose v2+。

1. 根目录执行 `python3 scripts/dev-secrets.py`；只创建缺少的开发密码文件，值不输出。
2. `docker compose -f deploy/compose.yaml -f deploy/compose.dev.yaml up -d --wait postgres redis mailpit`。
3. frontend 下执行 `pnpm install --frozen-lockfile`，分别启动 `pnpm --filter @puzzle/web dev`、`pnpm --filter @puzzle/admin dev`。
4. backend 下执行 `./gradlew :app:server-bootstrap:run`。默认仅监听本机 8080，不连接数据库/Redis；正式依赖装配在 M5。

端口：web 5173、admin 5174、API 8080、PG 5432、Redis 6379、Mailpit SMTP 1025/UI 8025。所有开发服务默认本机访问。API 不需要 OSS/JWT/SMTP 凭据即可完成 M0 启动。

前端检查：`pnpm check`、`pnpm test:e2e`。先用 `pnpm exec playwright install chromium firefox webkit` 下载浏览器；Linux 运行 `pnpm exec playwright install --with-deps chromium firefox webkit`。

后端检查：`./gradlew check test assemble --dependency-verification strict`。锁文件不自动更新；有意升级依赖时运行 `./gradlew resolveAndLockAll check test assemble --write-locks --write-verification-metadata sha256`，审查锁与校验差异后，重新以 strict 模式执行检查。build-logic Included Build 的所有配置可通过 `./gradlew -p build-logic resolveAndLockAll --write-locks --write-verification-metadata sha256` 单独更新，再检查主构建。禁止为消除校验错误关闭 verification 或改用不受信任仓库。

本任务沙箱实测使用项目内缓存：`GRADLE_USER_HOME=<仓库>/.cache/gradle`、`PLAYWRIGHT_BROWSERS_PATH=<仓库>/.cache/playwright`。普通开发可以使用默认用户缓存；`.cache` 不提交。

基础设施验收：根目录 `bash scripts/check-infra.sh`。停止环境使用 `docker compose -f deploy/compose.yaml -f deploy/compose.dev.yaml stop`，保留 PG 卷。开发凭据轮换需同时考虑已初始化 PG 的实际账户密码，脚本不会重置数据库。

Phaser 检查：默认 Worker + AUTO（WebGL 优先），`?renderer=canvas` 强制 Canvas，`?texture=pixels` 使用 Worker ArrayBuffer，`?worker=main` 使用主线程路径。只使用程序生成的测试纹理，无本地图上传入口。结果见 `docs/milestones/M0-VALIDATION.md`。
