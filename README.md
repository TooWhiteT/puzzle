# Puzzle Platform

本地优先的网页拼图游戏平台。玩家端 React + TypeScript + Phaser 4，独立 React 管理端，服务端 Kotlin + Ktor 模块化单体。

**M1 纯核心已完成，G1 已通过本机及[真实 CI](https://github.com/TooWhiteT/puzzle/actions/runs/46924615980)四作业验收。** 方块完整切割、自由桌面分组/吸附/合并、50步撤销、快照和基础 TS/Kotlin Fixtures 已落地；浏览器可交互拼图由 M2 接入。逐项状态和证据见 [TASKS](docs/milestones/TASKS.md)、[PROGRESS](docs/milestones/PROGRESS.md) 和 [M1 验收报告](docs/milestones/M1-VALIDATION.md)。M2–M11 仍为 TODO；M0 的证据保留在 [M0 验收报告](docs/milestones/M0-VALIDATION.md)。

## 工程目录

```text
frontend/
  apps/web                 # 玩家端；src/poc 是 M0 兼容性检查
  apps/admin               # 独立管理端
  packages/typescript-config
  packages/puzzle-core     # M1 纯 TS 核心；无 DOM/Node/Phaser/存储依赖
  e2e/                     # Chromium / Firefox / WebKit 与移动视口检查
  scripts/check-protocol.mjs
backend/
  app/server-bootstrap     # Netty + Ktor，只有健康检查
  shared/protocol          # Bootstrap 健康 DTO
  modules/puzzle-verifier-core # M1 最小字段/整数/PRNG/JCS/摘要兼容，不是 M7 完整重放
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

玩家端 [localhost:5173](http://127.0.0.1:5173)，管理端 [localhost:5174](http://127.0.0.1:5174)。M0 页面和纹理检查可在 Ktor 未启动时使用。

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

# backend 下
./gradlew check test assemble --dependency-verification strict

# 根目录
bash scripts/check-infra.sh
bash scripts/check-core-fixtures.sh # Python独立预期 + TS实际状态 + Kotlin协议，三方必须相等
```

`check-infra.sh` 启动开发依赖后验证真实 PG 查询、Redis PING 和 Mailpit 就绪状态，保留数据卷。浏览器检查当前是基础兼容性与移动视口模拟，不是完整拼图、真机或性能验收。

[GitHub Actions](https://github.com/TooWhiteT/puzzle/actions) 配置为四个作业：frontend（含协议及浏览器）、backend（含 Netty HTTP 烟测）、infrastructure（真实 Compose）、core-contract（TS=Kotlin=独立预期，保存两端报告）。验收结果以 PROGRESS 中记录的实际运行链接和提交为准。

## 边界与后续开发

先读 [AGENTS.md](AGENTS.md)、[DECISIONS](docs/DECISIONS.md)、[PRD](docs/product/PRD.md)、当前里程碑和相关模块 AGENTS。已确认架构与规则不变：本地图片及衍生资源不上传；TS Core 与 Kotlin Verifier 独立；Phaser 不保存权威规则；正式成绩、积分和排名由服务端定义。M0 的 POC 不提供任何游戏规则、评分、认证或正式成绩能力。

工程版本、Phaser声明检查例外及POC范围见 [ADR-005](docs/adr/ADR-005-m0-toolchain.md)。用户确认的 [Game Core v1](protocol/specifications/game-core-v1.md) 未改变：数量可近似，完整覆盖优先。其他规则/评分参数按 DECISIONS 在对应阶段确认。下一阶段从 M2-01 接入 Phaser 4 / GameBridge / StatePatch 和托盘命令；Kotlin 完整命令重放仍在 M7。
