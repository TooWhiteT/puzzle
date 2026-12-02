# 本地存档、图片缓存与恢复

## Local-first 原则
本地游戏在网络断开或 Ktor 未启动时仍运行。IndexedDB + Dexie（推荐）保存几何定义、图片 Blob、权威状态、撤销历史和完整正式操作日志；存储层不依赖 React/Phaser。官方图片云端存档同步仅后续预留；V1.0 在线成绩、积分、官方收藏与未完成本地游戏相互独立。

| 数据表（逻辑建议） | 职责 |
|---|---|
| images / image_assets / image_references | 本地图片及官方版本缓存、引用保护 |
| puzzle_definitions | 不可变切割几何与版本 |
| game_sessions / game_states | 游戏配置、状态、归属、revision |
| checkpoints / undo_histories | 最近检查点及 50 步撤销补丁 |
| operation_logs / sync_tasks | 完整正式日志及待同步队列 |
| statistics / results | 本地统计及结算 |
| cache / favorites / preferences | 资源缓存、游客收藏、偏好 |
| save_locks | 跨标签页单写入租约 |

保存实际几何、种子、版本、组坐标、托盘、锁定、工作区、Camera、计时、统计及撤销，不保存 Phaser 对象/GPU 数据/临时 URL。增量状态和不可变定义分离。事务内一致提交 revision、有效命令日志及快照；正式日志必须在可靠保存后进入待上传队列。

## 自动保存与恢复
候选：有效操作 debounce 500ms，max wait 3s；60s 全量检查点，15s 计时更新，保留最近 3 个检查点。后台/暂停尽力 flush，主动退出等待持久化，完成事务冻结结果。崩溃仅保证恢复最后成功提交的状态，不承诺每次操作均已写盘。

恢复：读取→校验 schema/版本→迁移→解析图片版本→选择画质→重建 atlas→恢复权威状态/历史/计时/Camera。挑战过期进入失败终态，不重置倒计时。损坏优先回退检查点，提示恢复范围。官方图缺失尝试获取原版本；本地图缺失提示重新导入、校验内容。普通下架不破坏已保存版本，版权撤销例外。

## 多标签页与资源清理
同一存档只允许单写者，建议 Web Locks + BroadcastChannel；fallback 为 IndexedDB lease + fencing token/revision。接管后旧写者停止；不同游戏可并行。引用保护 + LRU：不清理仍被任一保存引用的图片/定义；手动清理展示影响，禁止删除有引用的资源除非用户明确删除关联存档。

浏览器可能清除或回收 IndexedDB，`navigator.storage.persist()` 只能尝试提高保留概率，不是备份。建议 V1.0 导出单局/全部 `.puzzle` ZIP：manifest、config、definition、state、undo、stats、local asset；官方图可只含版本引用，合法授权时可附图。导入校验大小、解压上限、路径、schema/hash；导入竞技成绩不获正式资格。用户主动导出文件不上传。PWA/Service Worker 建议 M4 实现离线入口，避免首次未缓存时承诺离线可访问；不缓存令牌及敏感认证响应。

## 验收
1000 块存档、50 步恢复、跨标签页写竞争、异常中断、离线、版本迁移、资源引用、挑战超时、导入非法包、完成只读、网络流量确认本地图未外传。未明确锁定自动保存参数/PWA/备份格式，M4 需验证。
