# REST API 接口契约设计

## 通用约定
HTTPS、JSON UTF-8、camelCase、ISO 8601 UTC、UUID 字符串；玩家 `/api/v1`、管理 `/api/admin/v1`。OpenAPI 3.1 契约优先，JSON Schema 管理游戏协议。JWT Bearer，Refresh HttpOnly Cookie；Idempotency-Key 用于关键写操作。积分、评分、任意 BIGINT revision 用十进制字符串；坐标、操作序列及用时使用有安全上限的整数。成功返回资源或 items/pageInfo；错误 `application/problem+json`（RFC 9457）+ code/requestId。

| HTTP | 使用 |
|---|---|
| 200/201/202/204 | 成功、创建、异步受理、无响应体 |
| 304 | 缓存未修改 |
| 400/401/403/404 | 参数、认证、权限、资源不存在 |
| 409/412/413/415/422 | 状态冲突、版本不匹配、请求过大、格式、业务非法 |
| 429/500/503 | 限流、内部错误、不可用 |

Cursor 分页用于图库、历史、流水；管理页按需 offset；排行榜携 generation/revision。ETag/If-Match 防止并发覆盖；登录/刷新 no-store，版本化规则/资源缓存，个人数据私有。Idempotency 作用域 principal+operation+key，请求哈希相同返回原结果，不同 409；业务唯一约束永久有效。Refresh 轮换独立安全协议，不用普通响应重放。

## 玩家接口清单（相对 `/api/v1`）
| Method | Path / 用途 |
|---|---|
| POST | /auth/register, /login, /refresh, /logout, /logout-all（均在 /auth 下） |
| POST | /auth/verify-email, /resend-verification, /forgot-password, /reset-password |
| GET/PATCH | /users/me；/users/me/preferences |
| GET/DELETE | /users/me/sessions；/users/me/sessions/{id} |
| POST | /users/me/password/change |
| GET | /users/me/statistics, /users/me/records |
| GET | /home, /images, /images/{id}, /images/random |
| GET | /images/{id}/versions/{version}, /images/{id}/assets |
| GET | /categories, /tags, /collections, /collections/{id}, /collections/{id}/images |
| GET/PUT/DELETE | /users/me/favorites；PUT/DELETE /users/me/favorites/{imageId} |
| POST | /users/me/favorites/import（仅官方收藏） |
| GET | /game-config, /difficulty-presets, /rule-policies, /rule-policies/{id}, /scoring-policies/{version} |
| GET | /ranked-puzzles, /ranked-puzzles/{id}, /ranked-puzzles/{id}/personal-best |
| POST | /games/sessions；/games/sessions/{id}/start, /pause, /resume, /heartbeat, /finish, /abandon |
| GET | /games/sessions/{id}, /definition, /result（后两者在会话路径下） |
| PUT | /games/sessions/{id}/operations/{chunkNo} |
| GET | /users/me/points, /users/me/points/ledger, /users/me/points/rewards, /images/{id}/reward-status |
| GET | /leaderboards, /leaderboards/{scopeId}, /top, /me, /around-me（后三个在 Scope 路径下） |
| GET | /challenges, /challenges/{id}, /puzzles, /my-status, /leaderboard（后三个在活动路径下） |

公开接口：官方发布图库、配置、公共榜单及挑战详情；账户、收藏同步、正式会话、个人成绩/积分须认证。历史资源按授权策略。图库 query: categoryId, tagIds, collectionId, orientation, contentType, keyword, sort(latest/popular/recommended), limit(默认24，最大100建议), cursor。recommended 仅指运营精选排序，不代表推荐难度。

## 正式会话及结算协议
LOCAL 无 API。REWARD 为官方自由配置且具正式奖励条件；RANKED/CHALLENGE 引用固定官方配置，禁止客户端修改种子、规则、系数。服务端认可的定义来自管理端/可信离线 TS 工具，不接受玩家自行提交的权威几何。

```json
{"clientGameId":"local-uuid","sessionType":"RANKED",
 "rankedPuzzleId":"official-config-uuid"}
```
REWARD 请求包括 imageId、imageVersion、difficultyPresetId、cutStrategy、playMode、ruleMode、scatterMode；CHALLENGE 指定 challengeId 及具体配置（多配置活动时）。创建返回 sessionId/status=CREATED、protocolVersion、configHash/definitionId/definitionHash/initialStateHash、config（含实际数量/版本/rotationEnabled=false/maxUndoSteps=50）、timing、初步 eligibility。

流程：创建→下载定义/初始布局→Worker 生成图集→READY→start 幂等启动权威计时→本地运行。挑战 start 返回 startedAt/serverNow/deadlineAt/timeLimitMs；普通 pause/resume 与最后已确认命令序号关联，暂停区间不得追加正式操作。Heartbeat 候选 15s。服务端时间为准，断网正式资格另定。

```json
{"protocolVersion":1,"firstSequence":1,"lastSequence":2,
 "previousChunkHash":null,"payloadHash":"sha256",
 "commands":[{"sequence":1,"type":"MOVE_GROUP","groupId":128,
 "targetOffset":{"x":512000,"y":768000}},
 {"sequence":2,"type":"UNDO"}]}
```
同一会话顺序上传；建议 100 条/批、10s 最大等待、解压后 256KiB/批、指数退避。响应 acknowledgedSequence/nextExpectedSequence/chunkHash；相同批次哈希重复确认，冲突/跳号/冻结拒绝。日志按有效命令存储，完整保存到正式验证完成。

```json
{"lastSequence":356,"lastChunkHash":"sha256",
 "finalStateHash":"sha256","clientActiveTimeMs":1800000,
 "clientScore":"5520"}
```
finish 校验完整日志、冻结、创建持久化任务，202 + Location 指向 result；状态 VERIFYING，建议 pollAfterMs=1500。重复 finish 返回同一结果。客户端评分/计时仅参考。result 返回 verification/approval 状态、正式评分细项、计时、积分 awarded/amount/reason、ranking eligible/projectionStatus、统计；风险审核时暂缓正式奖励/排行。结果页可离开，不阻塞下一局。挑战截止前须服务端受理完整结算，异步验证时间不算超时。

## 管理接口清单（相对 `/api/admin/v1`）
| 范围 | Method 与路径 |
|---|---|
| Auth | POST /auth/login, /refresh, /logout；GET /auth/me, /permissions, /menus |
| 用户 | GET /users, /users/{id}；POST /users/{id}/suspend, /ban, /restore |
| RBAC | GET/POST /roles；PATCH/DELETE /roles/{id}；PUT /roles/{id}/permissions；GET /permissions；PUT /users/{id}/roles |
| 图库 | GET/POST /images；PATCH /images/{id}；GET/POST /images/{id}/versions；POST /images/{id}/publish, /unpublish, /revoke；GET /references, /statistics（图片路径下） |
| 分类/专题 | /categories, /tags, /collections CRUD；关联与排序 |
| 资源 | POST /assets/upload-batches, /upload-intents；GET /upload-batches/{id}；POST /upload-intents/{id}/complete；DELETE /upload-intents/{id}；GET /processing-jobs/{id}；POST /processing-jobs/{id}/retry；GET /storage-statistics（均 /assets 下） |
| 定义 | GET/POST /puzzle-definitions；POST /puzzle-definitions/{id}/validate |
| 竞技 | POST /ranked-puzzles；PATCH /ranked-puzzles/{id}；POST /publish, /retire（配置下）；POST /challenges, /challenges/{id}/publish |
| 策略 | GET/POST /scoring-policies；POST /scoring-policies/{id}/publish；规则版本管理 |
| 审核 | GET /game-sessions, /scores, /scores/{id}, /scores/{id}/operations；POST /scores/{id}/reverify, /invalidate；审核确认接口在 M9 定稿 |
| 积分/榜单 | GET /points/ledger, /leaderboards；POST /points/adjustments, /leaderboards/{id}/rebuild |
| 运维 | GET /jobs/{id}, /audit-logs |

每个管理接口明确 resource:action；高风险操作重新校验权限与审计。上传采用短期授权 intent→直传→complete→冻结对象版本→处理任务；具体 POST/PUT/STS 由 OSS 厂商决定。

## 错误码与前端处理
AUTH_REQUIRED、ACCESS_TOKEN_EXPIRED、REFRESH_TOKEN_INVALID、SESSION_REVOKED、EMAIL_NOT_VERIFIED、PERMISSION_DENIED、IMAGE_VERSION_UNAVAILABLE、INVALID_GAME_CONFIG、GAME_SESSION_EXPIRED、GAME_SESSION_ALREADY_STARTED、CHALLENGE_TIMEOUT、SESSION_ALREADY_FINISHED、OPERATION_SEQUENCE_MISMATCH、OPERATION_CHUNK_CONFLICT、OPERATION_LOG_INCOMPLETE、PROTOCOL_VERSION_UNSUPPORTED、STATE_HASH_MISMATCH、INVALID_GAME_OPERATION、GAME_NOT_COMPLETED、RANKING_INELIGIBLE、LEADERBOARD_SNAPSHOT_EXPIRED、ASSET_PROCESSING_FAILED、IDEMPOTENCY_CONFLICT、RESOURCE_VERSION_CONFLICT、RATE_LIMIT_EXCEEDED。业务码稳定，文案可本地化；已领取奖励非错误。

## 契约交付
`protocol/openapi/player-api.yaml`、`admin-api.yaml`、paths/components；`protocol/json-schema`、specifications、fixtures。生成 TS types/client，Ktor DTO 手写并契约测试；Spectral、MSW、Ktor testApplication、Testcontainers。以上为接口设计，不是完整 OpenAPI 文件；具体 DTO、权限清单、参数范围和响应实例在 M5–M9 实现并验证。

## M0 已实现边界

仅实现内部 GET `/health/live`、`/health/ready`、`/health/startup`；200 JSON 为 `{"status":"UP","service":"puzzle-api","scope":"bootstrap"}`，`Cache-Control: no-store`。scope 明确表示进程健康，不检测 PG/Redis；依赖探针在 M5 接入。契约在 `protocol/openapi/health-api.yaml`，响应 Schema 为 `bootstrap/health-response.v1`，Ktor 测试与独立预期对照。player/admin OpenAPI 只建立命名空间，本文业务 API 均未实现。
