# Redis 排行榜与累计积分

## Scope 与排序
| 类型 | 主要指标 | 次级排序 | 范围 |
|---|---|---|---|
| Speed | 用时 ASC | 提交时间、用户 ID ASC | 相同官方配置 |
| Score | 单局评分 DESC | 用时、提交时间、用户 ID ASC | 相同官方配置 |
| Points | 有效累计积分 DESC | 达到当前积分时间、用户 ID ASC | 全平台 |
| Challenge | 挑战经过时间 ASC | 提交时间、用户 ID ASC | 相同活动及具体配置 |

四类榜各日/周/月/总。竞速与评分不混合不同图片/内容版本、难度、切割种子、初始布局、规则/评分版本及操作模式。活动若有多配置需拆榜。每用户每 Scope 独立最佳成绩；无并列名次候选。休闲/普通 REWARD 只可贡献有效累计积分，不入竞速/评分/挑战；游客/本地上传无正式榜；挑战是否同时进入同配置竞速评分按 eligibility。

自然日/周一开始的周/月、半开区间；统一业务时区建议 UTC。正式成绩按服务端确认完成时间归属，异步验证跨日仍原周期。日周月积分仅新增有效积分，总榜为历史有效累计，不把账户总分复制到每周期。积分冲正建议继承原 effective_at 修正历史周期；记录 created_at 实际操作时间。历史冻结与重新奖励待定。

## Redis 结构
```text
puzzle:lb:{scopeId}:active
puzzle:lb:{scopeId}:g:{generation}:rank       # ZSET
puzzle:lb:{scopeId}:g:{generation}:members    # HASH userId -> member
puzzle:lb:{scopeId}:g:{generation}:entries    # HASH userId -> entry
puzzle:lb:{scopeId}:g:{generation}:meta       # revision / status
```
固定 hash tag 预留 Cluster。全部 ZSET score=0，采用字典序 Member 避免浮点精度丢失。非负 Long 19 位补零，降序编码 Long.MAX_VALUE-value；时间统一 epoch ms（若正式精度更高则协议编码统一）。Speed 为 duration:submitted:userId；Score 为 desc(score):duration:submitted:userId；Points 为 desc(points):reached:userId。PG 排序与 Redis 字节字典序用共享测试验证，不能让数据库排序规则不一致。非正周期积分不入榜为候选策略。

Lua 更新：校验 generation/expectedRevision/参数及 Key 类型→删除旧 member→添加新 member→更新映射及展示→更新 revision。重复 revision 幂等，旧/跳序事件不覆盖新数据；删除操作同理。Lua 原子执行不是错误回滚，写前校验、限时限量。不用 ZINCRBY 消费可能重复的积分事件；从 PG 计算绝对值再写入。

## 投影一致性
权威 game_results/points_ledger→Transactional Outbox→PG leaderboard_entries/scopes revision + leaderboard_changes（同一短事务）→Redis 按 Scope Revision 顺序同步。重复事件通过幂等和重新聚合处理；Scope 行锁串行 revision，变更日志用于追赶。一次成绩最多影响 4类型×4周期=16 Scope（实际依资格）。PG 权威结算不等待 Redis。

成绩作废：更新正式状态、需要时冲正积分、写审计/Outbox；按用户及受影响 Scope 重查下一最佳有效结果，若无则移除，而非删除用户所有排名。禁止管理员直接手改 Redis 排名。首次奖励记录不直接删除；是否允许重新领取待定。

## 查询与分页
ZADD/ZREM/ZRANK O(log N)，ZRANGE O(log N+M)，ZCARD O(1)，HMGET 与 M 相关。Top N、我的排名、附近±3、个人最佳、公开榜单分页。ZRANK 从 0 转为展示 +1；同次一致性查询读取 generation/revision/rank/entries。Cursor 包含 scopeId/generation/revision/nextIndex/expiresAt，签名；revision 变化提示重载。热门榜高频变化导致分页重载时，后续评估短期共享快照。

## 归档、故障与重建
Scope ACTIVE/CLOSED/ARCHIVED，重建状态可独立。候选缓存当前及最近7日、4周、3个月，总榜热门常驻，挑战结束后保留一段时间；冷榜 PG 查询/按需加载。关联 Key 整体清理。Generation 重建：PG 一致性快照+revision→新代全量构建→leaderboard_changes 追赶→Scope 协调最后增量与原子 active 切换→旧写者 fencing→延迟释放旧代。重建期间允许 PG 继续结算。Redis 故障降级 PG 限流查询，防止雪崩；Redis 全丢仍可恢复。

开发共用 Redis，生产候选 cache(LRU/LFU)、security(noeviction)、ranking(noeviction+主动归档) 分离实例。noeviction 写满会拒绝，监控并重试；预留双份重建容量。估算 1万用户×20记录×400B=约76.3MiB 基础，50%预留约114.4MiB（不含双代额外空间），实际 MEMORY USAGE 测量。

## 接口与验收
Kotlin module domain/application/infrastructure(redis,persistence,jobs)/presentation；RankingIndex 抽象，Lettuce 候选，Lua 资源文件。管理端按权限查看状态、重建、审核/作废、积分流水、归档、审计；不得直接改排名。玩家端前3领奖台、列表、我的排名/附近、手动/低频刷新，未上榜明确显示，不用 WebSocket。

目标：Redis 10万成员 Top50 P95≤10ms、个人排名≤5ms、API P95≤100ms、正式结算至榜可见≤3s，百万成员专项。Testcontainers 验证重复/乱序、BIGINT 排序、跨午夜/年度、作废、冲正、内存拒写、故障全重建及切换并发。时区、保留参数、历史规则为候选。
