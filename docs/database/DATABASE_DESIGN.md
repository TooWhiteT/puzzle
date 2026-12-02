# PostgreSQL 数据库详细设计

建议单 PostgreSQL 数据库 `puzzle_platform`、五个逻辑 Schema：iam、gallery、game、ranking、ops。统一事务，非多租户。UUID 主键（v7 候选）、BIGINT 数量/序列/积分/毫秒、TIMESTAMPTZ UTC、NUMERIC 精确系数、BYTEA 哈希/二进制、JSONB 复杂快照；状态 VARCHAR+CHECK。JSONB 不替代关系表。用户本地图与未完成存档不在服务端建表。

## IAM
| 表 | 关键字段、外键与约束 |
|---|---|
| iam.users | id PK, email, normalized_email, password_hash, account_type, status, email_verified_at, security_version, permission_version, created/updated/deleted_at；UNIQUE(account_type,normalized_email) |
| user_profiles / user_preferences | user_id PK/FK、昵称、头像、语言、偏好 JSONB |
| auth_sessions | id PK, user_id FK, client_type, device_name, user_agent, status, created/last_active/idle_expires/expires/revoked_at, revoke_reason |
| refresh_tokens | id, session_id, family_id, parent_token_id, token_hash UNIQUE, status, issued/expires/consumed_at；每会话最多一个 ACTIVE |
| roles / permissions | id, code UNIQUE, name/status 或 resource/action |
| user_roles / role_permissions | 复合 PK (user_id,role_id)/(role_id,permission_id) |
| email_verification_tokens / password_reset_tokens | user_id, token_hash, expires_at, consumed_at |
| user_restrictions / login_logs | 业务限制类型、期限、理由；登录事件 |
| mfa_credentials / mfa_recovery_codes | MFA 密钥加密、恢复码哈希；建议首版 |

## Gallery
| 表 | 关键字段、外键与约束 |
|---|---|
| gallery.images | id, category_id, title, description, source_type, content_type, current_version_id, status, published_at, created_by, created/updated_at |
| image_versions | id, image_id, version_no, width/height, content_hash, crop_definition, normalization_version, created_by/at；UNIQUE(image_id,version_no) |
| image_assets | id, image_version_id, variant, provider, bucket, object_key, mime_type, width/height, file_size, content_hash, created_at、revision/current 引用 |
| categories / tags / collections | id, slug UNIQUE, name/status、排序 |
| image_tags / collection_images | 复合 PK；专题关联 sort_order |
| favorites | PK(user_id,image_id), created_at；绑定业务图片而非版本 |
| image_licenses / image_statistics | 来源、作者、授权、撤销；播放、完成、收藏统计 |
| upload_batches / upload_intents | operator/batch/bucket/key、声明大小/类型、冻结版本、状态/过期 |
| processing_jobs / processing_attempts | image_version_id, policy_version, idempotency_key UNIQUE, stage/status, attempt, lease, execution_version, error |
| resource_deletion_jobs / asset_revision_history | 受控清理及衍生修订历史 |

确保 current_version_id 属于同一图片；不可变发布版本。版权及已发布版本受历史引用保护，本地引用不可从服务器完整发现。资源地址保存定位而非临时 URL。

## Game
| 表 | 关键字段、外键与约束 |
|---|---|
| game.difficulty_presets | id, code UNIQUE, target_piece_count, reward_points, sort_order, enabled |
| rule_versions | id, rule_mode, version, policy JSONB, status；发布后不可变 |
| scoring_policies | id, version UNIQUE, base_score_per_piece, cut/rule_coefficients JSONB, time_policy, rounding_policy, status, published_at |
| puzzle_definitions | id, image_version_id, cut_strategy, generator/protocol_version, cut_seed, target/actual_piece_count, logical_width/height, geometry_definition JSONB, definition_hash, created_at |
| ranked_puzzles | id, definition/preset/rule/scoring IDs, play_mode, scatter_mode/seed, initial_state/hash, reference_time_ms, time_limit_ms, config_hash, status/published_at |
| challenges / challenge_puzzles | 活动状态、开始结束、具体配置关联及规则；活动多配置分别排行 |
| game_sessions | id, user_id, client_game_id, session_type, ranked_puzzle_id/challenge_id nullable, definition_id, preset_id, config_snapshot, initial_state/hash, status, last_operation_seq, started/deadline/finished/created/updated_at；UNIQUE(user_id,client_game_id) |
| session_time_events | session_id, sequence, event_type, server_received_at, client_elapsed_ms, reason, operation_seq |
| operation_log_chunks | PK(session_id,chunk_no), first_seq, last_seq, count, protocol_version, compression_type, payload BYTEA, payload_hash, previous_chunk_hash, received_at；UNIQUE(session_id,first_seq) |
| verification_jobs / verification_attempts | session_id, 状态、租约、执行版本、尝试次数、失败序号、耗时 |

正式会话类型 REWARD/RANKED/CHALLENGE；LOCAL 不入库。初始定义及配置不可变。状态 CREATED→ACTIVE→SUBMITTED→VERIFYING→VERIFIED/REJECTED；可终止 TIMEOUT/ABANDONED/EXPIRED。审核状态与会话执行状态分开，详见 Verifier。上传批次校验 count=last_seq−first_seq+1、连续序号、哈希及重复一致；冻结后不再追加。

## Ranking
| 表 | 关键字段、外键与约束 |
|---|---|
| ranking.game_results | id, session_id UNIQUE, user_id, ranked_puzzle_id/challenge_id, image_id/version, preset/definition/rule/scoring IDs, actual_piece_count, cut/play/rule_mode, active/elapsed/reference_time_ms, base_score, 各系数, final_score, statistics JSONB, final_state_hash, result_status, ranking_eligible/reward_eligible, completed/submitted/verified/invalidated_at |
| points_accounts | user_id PK, balance, lifetime_earned/revoked, revision, updated_at |
| points_ledger | id, user_id, delta, balance_after, event_type, source_result_id, idempotency_key UNIQUE, reversal_of, description, created_by, created_at, effective_at（建议） |
| points_reward_claims | PK(user_id,image_id,difficulty_preset_id), result_id UNIQUE, awarded_points>0, status ACTIVE/REVOKED, created_at |
| leaderboard_scopes | id, scope_key UNIQUE, type, ranked_puzzle_id/challenge_id, period_type/start/end, timezone, status, revision |
| leaderboard_entries | PK(scope_id,user_id), best_result_id, score_value/duration_ms/points_value, tie_break_at, revision, updated_at |
| leaderboard_changes | PK(scope_id,revision), user_id, change_type, entry_snapshot, source_event_id, created_at |

积分流水不可直接删改；冲正追加负值，原资格保留。是否允许新的有效成绩重新获得被撤销奖励仍待运营决策。排行榜只存最佳或聚合指标，不长期保存可变化的名次。

## Ops 与约束
| 表 | 关键字段 |
|---|---|
| ops.outbox_events | id, aggregate_type/id, event_type, payload, status, retry_count, next_attempt_at, lease_until, created/processed_at、执行版本 |
| ops.idempotency_requests | principal_id, operation, idempotency_key, request_hash, resource_id, status, created/expires_at；三列唯一 |
| ops.audit_logs | operator_id, session_id, action, resource_type/id, request_id, before/after 白名单, result, created_at |

```sql
CREATE UNIQUE INDEX ux_refresh_token_active_session
ON iam.refresh_tokens(session_id) WHERE status='ACTIVE';
-- 首次奖励在同一结算事务中抢占资格
INSERT INTO ranking.points_reward_claims
(user_id,image_id,difficulty_preset_id,result_id,awarded_points)
VALUES (?,?,?,?,?)
ON CONFLICT (user_id,image_id,difficulty_preset_id)
DO NOTHING RETURNING result_id;
```
只有返回插入成功才追加奖励流水；以账户行锁或等价方式更新余额。会话唯一成绩、首次资格、流水幂等键是永久约束，不依赖有 TTL 的请求缓存。作废、冲正、审计与 Outbox 同事务。

## 索引与事务
索引建议：用户 account_type/normalized_email；session user_id/status；图片 status/published_at/id 与 category/status；tag_id/image_id；收藏 user_id/created_at；日志 session/chunk；成绩 user_id/completed_at 及 ranked_puzzle_id/active_time_ms/submitted_at、ranked_puzzle_id/final_score DESC/active_time_ms；有效成绩部分索引；积分 user_id/effective_at；排行榜 scope/对应排序字段；Outbox next_attempt_at；审计 operator/created_at。按实际查询 EXPLAIN 验证；中文全文检索与 pg_trgm 另评估，首版不引 Elasticsearch。

事务：注册+验证令牌+邮件任务；Refresh 轮换；角色/权限/审计；图片发布+当前版本；日志批次+序号；正式结算+积分+Outbox；作废/冲正；收藏。Verifier 重放、邮件、OSS、Redis 外部调用不占用数据库事务。任务用 FOR UPDATE SKIP LOCKED 领取，提交短事务后执行，租约/执行版本防旧任务提交。

## Exposed、迁移与容量
推荐 Exposed SQL DSL/JDBC + HikariCP；阻塞 JDBC 用受控 dispatcher；Application 统一事务，不让各 Repository 各自提交。领域对象与 ResultRow 分离。Flyway 为 DDL 权威，不生产自动 SchemaUtils 改表。按依赖顺序创建 Schema、IAM、Gallery、规则/定义/挑战、会话/日志、成绩/积分/排行、Ops、索引和种子；已部署迁移不可原地修改。迁移账号与应用最小权限账号分离。

候选连接池 10–20、minIdle 2、连接超时 5s、普通查询 5s、慢查询 200ms；结合实例总连接数和负载调整。日志 1万局/天×800条×120B≈0.89GiB/天，90天约80.5GiB 未压缩，不含索引/WAL/备份；按批压缩、后续分区或归档。保留日志 90 天、异常延长，登录日志 90 天、审计 365 天为候选；历史复核所需日志/定义/实现需策略一致。备份及 PITR 见部署文档。

验收采用真实 PostgreSQL + Testcontainers：并发账户/刷新/积分、唯一约束、事务失败、跨模块原子性、全新与升级迁移、缓存重建、历史图片版本引用。以上为逻辑表设计及 SQL 片段，不是已执行的完整迁移脚本。
