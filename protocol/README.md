# 共享协议

M0 已建立以下可执行内容：

- `openapi/health-api.yaml`：三个内部 bootstrap 健康探针及共享 JSON Schema。
- `openapi/player-api.yaml`、`admin-api.yaml`：独立命名空间骨架，尚无业务接口。
- `json-schema/bootstrap/health-response.v1.schema.json`：严格健康响应结构。
- `fixtures/bootstrap/`：人工定义的有效/无效健康响应及 Ktor 共用的预期响应。
- `specifications/`：算法行为规范入口；M0仅建立目录，后续M1参数现已按用户确认记录为 [Game Core v1](specifications/game-core-v1.md)。

在 frontend 下执行 `pnpm protocol:check`：Spectral 检查全部 OpenAPI，Ajv 2020-12 检查 JSON Schema 和独立预期。Ktor `ApplicationTest` 与同一 `health-up.json` 对照；`./gradlew check` 是后端契约门禁。CI 同时执行两者。

此健康契约不等于游戏跨语言Golden Fixtures。M1参数已确认，定义、命令、排序、边界的可执行Schema与基础两端兼容测试尚待M1任务交付；M7扩展到完整重放/哈希/评分。游戏协议、生成器、规则、评分、哈希版本独立；不自动用某一端输出覆盖预期。
