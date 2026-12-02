# Game Core v2 · M2 原子托盘协议

确认日期：2026-12-03。用户已同意 [M2 P1](../../docs/milestones/M2-PARAMETER-PROPOSAL.md)。本文件只扩展托盘事务；未覆盖的坐标、几何、吸附、合并、整数、排序、序号、进度、50步历史及完成冻结语义继续采用 [v1](game-core-v1.md)。可执行字段见 [v2 Schema](../json-schema/core/game-core.v2.schema.json)。

## 版本与兼容

| 数据                                                               | v1                                 | v2                     |
| ------------------------------------------------------------------ | ---------------------------------- | ---------------------- |
| config.protocolVersion                                             | 1                                  | 2                      |
| config.hashVersion                                                 | jcs-sha256-v1                      | jcs-sha256-v2          |
| snapshot.protocolVersion / snapshotVersion                         | 1 / 1                              | 2 / 2                  |
| snapshot.hashVersion                                               | jcs-sha256-v1                      | jcs-sha256-v2          |
| 不可变 definition.protocolVersion / generatorVersion / hashVersion | 1 / square-grid-v1 / jcs-sha256-v1 | **仍为 v1 的相同定义** |
| config / history / state 摘要前缀                                  | `puzzle:<domain>:v1\n`             | `puzzle:<domain>:v2\n` |
| definition 摘要前缀                                                | `puzzle:definition:v1\n`           | **仍为 v1**            |

前缀中的 `\n` 是单个 LF 字节。JCS载荷、UTF-8与SHA-256算法沿用v1；v2 state载荷仍为 `{protocolVersion,snapshotVersion,hashVersion,definitionHash,configHash,state,historyHash}`。v2 config覆盖全部v2配置字段；history覆盖完整有序记录。

`createConfig()` 未指定版本时继续生成 v1；M2显式传2。v1 Schema、规范、Golden及读写语义保持兼容，v1拒绝托盘命令。配置/快照/哈希标签混用明确拒绝，不自动迁移存档。v2读取器拒绝未知字段和不支持的版本。

## 新命令与原子边界

```json
{"type":"PLACE_FROM_TRAY","pieceId":1,"targetOffset":{"x":0,"y":0}}
{"type":"RETURN_TO_TRAY","pieceId":1}
```

- `pieceId` 是1..1000的整数且必须在定义中；目标偏移是与v1相同范围的绝对定点偏移。
- PLACE_FROM_TRAY：仅托盘内单块；移除托盘成员后执行现有夹取、吸附、合并、工作区扩展与完成判断。即使偏移不变，移出托盘本身也是有效事务。目标不在托盘时拒绝 `PIECE_NOT_IN_TRAY`，不消耗序号或历史。
- RETURN_TO_TRAY：仅桌面单块，追加托盘末尾，保留原偏移和工作区，不自动缩小。已在托盘时NO_OP；多块组拒绝 `ONLY_SINGLE_PIECE`。托盘成员始终属于单块组。
- MOVE_GROUP继续拒绝移动托盘内组；UNDO撤销一个完整事务，包括取放、位置、吸附合并、工作区和精确托盘顺序。完成后所有修改命令含UNDO均拒绝。
- 一次有效非UNDO命令只生成一个正向/逆向历史条目，栈最多50条。NO_OP与拒绝不占历史。命令保留夹取前意图，序号和revision仅由Core在成功提交时分配。

## StatePatch、历史与统计

v2 `GeometryDelta` 在原来的 `upsertGroups / removedGroupIds / workspace / status` 基础上，**必填** `tray:number[]`。它是提交后完整的有序托盘列表；正向和逆向都保存，不能按ID排序。v1几何增量禁止此字段。

v2历史的command允许MOVE_GROUP、PLACE_FROM_TRAY、RETURN_TO_TRAY；UNDO自身不入栈。StatePatch外层字段沿用v1，通过配置/实例版本解释geometry，副本仍校验revision及sequence连续，不连续时重新同步权威快照。

`moves` 在v2累计所有有效非UNDO事务，包括取放；`undos`累计有效撤销；`merges`累计有效合并。UNDO不回退累计统计。统计展示独立校验但不进入stateHash，也不是正式评分或时间依据。

TS restore先验证全部字段、版本、成员/连通性、边界/托盘/完成约束和摘要，再从保留历史逆向恢复、实际执行对应正向事务并比较所有几何与托盘顺序；全部通过才替换。它不能证明历史淘汰前的权威初态。

## 两端与独立预期

运行仓库根目录 `bash scripts/check-core-fixtures.sh`，同时保留v1门禁，并检查v2的15个检查点，明确比较 `TypeScript = Kotlin = independent Expected`。来源见 [v2 Golden README](../fixtures/core-v2/README.md)。Kotlin M2仅扩展DTO/规范化/摘要/基础成员及进度兼容，不执行托盘命令或撤销链重放；正式验证仍在M7。

Camera、DPR、图集、动画、拖动预览及指针时间均不进入核心状态或摘要。v2没有增加切割、玩法模式、计时、评分、持久化、HTTP或上传能力。
