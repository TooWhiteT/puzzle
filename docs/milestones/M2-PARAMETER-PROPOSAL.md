# M2 必需参数确认建议

日期：2026-12-03。状态：CONFIRMED，用户已逐项同意P1、P2、P3，以下为M2实施基线。已核对 M1/G1 真实验收、M2 20项任务、PHASER_ENGINE、FRONTEND_ARCHITECTURE、GAME_RULES、UI_UX、测试门禁与 v1 协议。核心技术选型及已确认游戏规则不变。

## P1 · 托盘命令与协议升级

M2 验收要求托盘取放；已发布 v1 仅接受 MOVE_GROUP / UNDO，不能静默增加字段或改变 v1 摘要。

建议增加 Game Core v2，保留 v1 的读取、执行限制、Schema 和全部 Golden：

- config.protocolVersion=2、snapshot.protocolVersion=2、snapshotVersion=2、hashVersion=jcs-sha256-v2。生成器、PRNG、坐标、吸附和合并算法不变。不可变 PuzzleDefinition 仍为 v1，沿用其 definitionHash；不重新标记既有几何。
- v2 config/history/state 的摘要前缀使用 `puzzle:<domain>:v2\n`；definition 仍使用既有 v1 域。v1 输入及摘要输出完全不变，混合版本拒绝，不做静默存档迁移。
- `PLACE_FROM_TRAY {pieceId,targetOffset}`：必须是托盘内单块；移出托盘、夹取、释放吸附、合并、扩展及进度作为一个原子命令，UNDO 一次全部恢复，含原托盘位置。目标不在托盘时明确拒绝。
- `RETURN_TO_TRAY {pieceId}`：仅桌面未合并单块；追加到托盘末尾，保留原 offset，不缩小工作区；UNDO 恢复桌面位置和托盘顺序。组不能回托盘；已在托盘时为 NO_OP。
- v2 几何增量正逆补丁增加必填 tray 有序数组；MOVE_GROUP / UNDO 仍遵守单次 release、50步、完成冻结。v1 补丁不增加字段。
- 现有累计 moves 在 v2 计数所有有效可撤销状态变化（含托盘取放），undos / merges 沿用；统计不因 UNDO 回退。这些是展示统计，不是 M3/M8 评分定义。
- Kotlin 在 M2 同步最小 v2 DTO/规范化/哈希兼容与独立 Fixtures；完整命令重放继续留给 M7，不复制生成器。

影响：需修改纯 TS 的命令、历史、补丁和恢复边界，以及 Kotlin 协议读取；保留旧快照兼容，避免后续把 v1 换成另一种含义。

## P2 · M2 固定渲染资源预算

建议采用已有标准档候选作为 M2 固定工程预算：图像最长边2048px；图集页最大2048×2048（同时受实际 MAX_TEXTURE_SIZE 限制）；RGBA8、无 mipmap，图集总预算96MiB，DPR上限1.5。页间/帧周围预留3px采样保护，禁止图集装箱旋转。预算不足明确失败并给出可恢复提示，不静默裁掉拼块或修改几何。

WebGL优先、Canvas降级；Worker ImageBitmap优先，能力不足走分片主线程回退。保留可恢复CPU页数据，生命周期结束时关闭Bitmap、Worker、纹理和监听器。96MiB仅约束图集RGBA页，不冒充浏览器总内存上限。M4动态画质策略不提前实现。

影响：决定1000块资源上界与高DPR清晰度，避免采用未经确认的高档4096页/192MiB。

## P3 · M2 演示的规则输入与范围

建议演示使用仓库自带的8:5样图、默认目标64（展示核心实际数量），可切换实际1000块验证场景；显式吸附距离32LU=8192定点单位。普通演示初始为显式全托盘、ID顺序布局；性能/E2E另用固定桌面布局夹具。

这不确定 M3 的四规则吸附比例或四种摆放算法；不实现图片上传、存档、计时、评分、辅助工具、固定/混合模式或其他切割。

其他渲染交互细节按现有设计实施：单Canvas、World/Tray/Overlay相机隔离、锚点缩放、精确命中、第二指/cancel/失焦取消未提交拖拽、120ms可取消反馈（减少动画时立即同步）。这些只影响渲染预览，不写入核心哈希。
