# 共享协议

已建立以下可执行内容：

- `openapi/health-api.yaml`：三个内部 bootstrap 健康探针及共享 JSON Schema。
- `openapi/player-api.yaml`、`admin-api.yaml`：独立命名空间骨架，尚无业务接口。
- `json-schema/bootstrap/health-response.v1.schema.json`：严格健康响应结构。
- `fixtures/bootstrap/`：人工定义的有效/无效健康响应及 Ktor 共用的预期响应。
- `specifications/game-core-v1.md`：已确认的参数、M1精确字段、规范化及摘要载荷。
- `json-schema/core/game-core.v1.schema.json`：配置、定义、命令、快照、增量补丁的2020-12 Schema。
- `fixtures/core-v1/`：独立 Python 预期、人工2×2状态轨迹、整数/PRNG/Unicode/JSON/JCS/摘要；来源与范围见目录 README。
- `specifications/game-core-v2.md`、`json-schema/core/game-core.v2.schema.json`、`fixtures/core-v2/`：用户确认的M2原子托盘协议、版本域和独立15检查点；v1全部保留。

在 frontend 下执行 `pnpm protocol:check`：Spectral 检查全部 OpenAPI，Ajv 2020-12 检查 JSON Schema 和独立预期。Ktor `ApplicationTest` 与同一 `health-up.json` 对照；`./gradlew check` 是后端契约门禁。CI 同时执行两者。

根目录执行 `bash scripts/check-core-fixtures.sh`，对v1和v2分别确认 `TypeScript = Kotlin = 独立 Expected`。v1实际执行7条命令、比较8个完整状态；v2验证15个取放/撤销/拒绝/完成检查点。Kotlin M1/M2做协议读取、基础成员/进度与摘要兼容，不执行生成器或命令重放；完整权威重放/规则/评分仍在 M7。CI 的 core-contract 单独执行三方门禁并保存四份两端报告。

游戏协议、生成器、规则、评分、哈希版本独立；不自动用某一端输出覆盖预期。Schema 只描述结构，不能代替全量语义/历史校验；普通摘要不能证明正式成绩可信。

[Game Core v3参数基线](specifications/game-core-v3.md)与精确线格式共同约束M3实现，完整权威重放留M7。

M3已新增通用几何definition v2、Core v3 Schema与独立Golden；[线格式](specifications/game-core-v3-wire.md)记录精确生成表、时钟和摘要。`check-core-fixtures.sh`同时执行v1/v2/v3，两端必须等于独立预期；v3并不提前实现M7完整Verifier。
