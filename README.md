# Puzzle Platform

本地优先的网页拼图游戏平台。玩家端 React + TypeScript + Phaser 4，独立 React 管理端，服务端 Kotlin + Ktor 模块化单体。

**M3已完成，功能G2已通过本机及[真实CI](https://github.com/TooWhiteT/puzzle/actions/runs/47030127765)四作业验收。** 默认页显式启用Core v3，支持四种切割、三操作、四规则、原图/幽灵参考、边缘筛选、整理、小地图、背景及本地计时评分；资源就绪后手动开始。任务状态、真实测试和环境限制见 [TASKS](docs/milestones/TASKS.md)、[PROGRESS](docs/milestones/PROGRESS.md) 与 [M3验收报告](docs/milestones/M3-VALIDATION.md)。M0/M1/M2既有验收与v1/v2兼容保留；M4–M11未开始。 1000块软件渲染仍有性能差距，PC60FPS/真机目标尚未认证，实测与限制见验收报告。

## 工程目录

```text
frontend/
  apps/web                 # 玩家端；src/poc 是 M0 兼容性检查
  apps/admin               # 独立管理端
  packages/typescript-config
  packages/puzzle-core     # M1 纯 TS 核心；无 DOM/Node/Phaser/存储依赖
  packages/game-engine     # M2 Phaser4 渲染/输入/Camera/生命周期
  packages/game-worker     # M2 Blob→Worker/Canvas→裁剪图集
  packages/game-bridge     # M2 命令/补丁 + Zustand低频摘要
  e2e/                     # Chromium / Firefox / WebKit 与移动视口检查
  scripts/check-protocol.mjs
backend/
  app/server-bootstrap     # Netty + Ktor，只有健康检查
  shared/protocol          # Bootstrap 健康 DTO
  modules/puzzle-verifier-core # M1–M3 最小DTO/整数/几何面积/PRNG/JCS/摘要/评分兼容，不是 M7 完整重放
  build-logic/             # JDK、编译、JUnit、ktlint、Detekt Convention Plugin
  gradle/                  # Version Catalog、Wrapper、依赖校验
protocol/                  # OpenAPI、JSON Schema、规范、独立预期
deploy/                    # 开发 Compose；生产配置由 M11 实现
docs/                      # 已确认设计、待定参数、ADR、里程碑与证据
```

仅按当前里程碑创建模块；Core 使用方式见 [包说明](frontend/packages/puzzle-core/README.md)。

## 环境与启动

使用 Node **24.11.1**（`.nvmrc`）、pnpm **9.5.0**、JDK **21**、Docker Compose v2+。Gradle **8.14.3** 由 Wrapper 下载并校验 SHA-256。前端精确依赖和完整性记录在 `pnpm-lock.yaml`；后端版本、传递依赖与 SHA-256 分别由 Version Catalog、各构建 lockfile、verification metadata 管理。

首次在根目录运行：

```bash
python3 scripts/dev-secrets.py
docker compose -f deploy/compose.yaml -f deploy/compose.dev.yaml up -d --wait postgres redis mailpit
```

开发密码随机生成，只写入被 Git 忽略的 `deploy/secrets/`，不会打印或覆盖已有文件。PG、Redis、Mailpit 的宿主机端口只绑定 127.0.0.1。此 Compose 是开发依赖环境。

玩家端和管理端分别在独立终端启动：

```bash
cd frontend
pnpm install --frozen-lockfile
pnpm --filter @puzzle/web dev
# 另一个终端，在 frontend 下：
pnpm --filter @puzzle/admin dev
```

玩家端 [localhost:5173](http://127.0.0.1:5173)，管理端 [localhost:5174](http://127.0.0.1:5174)。M3无需Ktor，默认目标64、方块实际60、自由/休闲，摆放按实际数推荐并可覆盖；创建前显示实际数量，可输入4–1000目标。挑战可在开始前设置60–86400整数秒，暂停/退出仍倒计时。刷新不保存，仅仓库样图，不含本地图片导入和正式成绩。旧M2演示保留在`/?legacy=1`。M0纹理检查保留在 `/?poc=1`。

```bash
cd backend
./gradlew :app:server-bootstrap:run
# Windows: gradlew.bat :app:server-bootstrap:run
```

Ktor 默认监听 127.0.0.1:8080，可通过 `HOST`、`PORT` 显式覆盖。`/health/live`、`/health/ready`、`/health/startup` 返回 `{"status":"UP","service":"puzzle-api","scope":"bootstrap"}`，只表示进程状态。PG/Redis 就绪探针、Exposed、Flyway 和 migration-bootstrap 在 M5 接入；M0 不执行数据库 DDL。

## 真实检查命令

```bash
# frontend 下
pnpm check               # 格式、ESLint、类型、Vitest、协议、Core及两个生产构建
pnpm protocol:check      # 独立协议 CI 命令：Spectral + Ajv + 独立预期
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e            # 对两个生产构建运行浏览器检查
pnpm --filter @puzzle/puzzle-core benchmark # 实际1000块逻辑采样，非渲染FPS
pnpm benchmark:game      # build后采样M2场景及M3四切割实际1000块双视口，原始JSON在.cache/benchmarks
node packages/puzzle-core/bench/m3.mjs # build后四生成器/移动/恢复的1000块逻辑基准

# backend 下
./gradlew check test assemble --dependency-verification strict

# 根目录
bash scripts/check-infra.sh
bash scripts/check-core-fixtures.sh # Python独立预期 + TS实际状态 + Kotlin协议，三方必须相等
```

`check-infra.sh` 启动开发依赖后验证真实PG查询、Redis PING和Mailpit就绪状态，保留数据卷。E2E含M0兼容性、M2回归和M3完整规则/真实交互，移动视口为模拟。基准记录实际GPU标识；本机headless实测为SwiftShader软件渲染，不能代替物理手机/硬件GPU或M11完整验收。

[GitHub Actions](https://github.com/TooWhiteT/puzzle/actions) 配置为四个作业：frontend（含协议及浏览器）、backend（含 Netty HTTP 烟测）、infrastructure（真实 Compose）、core-contract（TS=Kotlin=独立预期，保存两端报告）。验收结果以 PROGRESS 中记录的实际运行链接和提交为准。

## 边界与后续开发

先读 [AGENTS.md](AGENTS.md)、[DECISIONS](docs/DECISIONS.md)、[PRD](docs/product/PRD.md)、当前里程碑和相关模块 AGENTS。已确认架构与规则不变：本地图片及衍生资源不上传；TS Core 与 Kotlin Verifier 独立；Phaser 不保存权威规则；正式成绩、积分和排名由服务端定义。M0 的 POC 不提供任何游戏规则、评分、认证或正式成绩能力。

工程版本、Phaser声明检查例外及范围见 [ADR-005](docs/adr/ADR-005-m0-toolchain.md) / [ADR-006](docs/adr/ADR-006-m2-rendering.md)。用户确认的 [Game Core v1](protocol/specifications/game-core-v1.md)保持兼容；[v2](protocol/specifications/game-core-v2.md)增加原子托盘事务，数量仍可近似、完整覆盖优先。M3的P1–P6已全部确认，见 [Game Core v3参数基线](protocol/specifications/game-core-v3.md)；M3按该基线实现，精确字段/生成表见[v3线格式](protocol/specifications/game-core-v3-wire.md)。Kotlin完整命令重放仍在M7。
