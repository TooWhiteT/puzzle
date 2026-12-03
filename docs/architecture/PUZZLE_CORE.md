# Puzzle Core 核心引擎

实际模块为 `frontend/packages/puzzle-core`（M2版本v0.2.0）：方块/自由/休闲基础状态，显式初始布局，MOVE_GROUP/UNDO、50步历史、快照与类型事件。M2通过已确认 [v2协议](../../protocol/specifications/game-core-v2.md) 增加原子PLACE_FROM_TRAY / RETURN_TO_TRAY及精确顺序撤销；v1读写/Schema/Golden保留。API 使用 `new PuzzleEngine(config, definition, layout)`、`getState()`、`getSummary()`、`getSnapshot()`、`serialize()`、`restore()`、`subscribe()`、`dispose()`；见 [包说明](../../frontend/packages/puzzle-core/README.md) 及M1/M2验收。以下完整版模型/命令是后续目标，精确字段由v1/v2规范和Schema固定。membership、组bounds及外围邻接是可重建缓存，不序列化、不进入摘要。

M3 P1–P6已由用户全部确认，参数基线为 [Game Core v3](../../protocol/specifications/game-core-v3.md)。M3实现与Schema/独立Golden已落地，精确字段与生成表见 [v3线格式](../../protocol/specifications/game-core-v3-wire.md)；实际验收状态见M3-VALIDATION。

## 职责与数据结构

纯 TypeScript Package；engine/model/geometry/generator/topology/systems/rules/commands/history/progress/clock/statistics/scoring/serialization/protocol/events。引擎通过接口接受定义与初始状态，执行命令并返回补丁和事件；不依赖 React、Phaser、DOM、存储、网络。生成器、规则和操作模式均采用策略抽象。

| 数据模型         | 字段与约束                                                                                                                                                                   |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PuzzleConfig     | imageId/version、cutStrategy、playMode、ruleMode、targetPieceCount、scatterMode、cutSeed/scatterSeed、rotationEnabled=false、timeLimit、generator/rule/scoring/protocol 版本 |
| PuzzleDefinition | id、logicalWidth/Height、actualPieceCount、pieces、sharedEdges、definitionHash；不可变                                                                                       |
| PieceDefinition  | id、origin、localBounds、area、boundary EdgeRef、neighborIds、isBorderPiece                                                                                                  |
| SharedEdge       | id、pieceA、pieceB（外边为 null）、line/cubic-bezier segments；共享边在统一逻辑空间定义                                                                                      |
| EdgeRef          | edgeId、reversed；反向引用时起终点与控制点顺序反转                                                                                                                           |
| PuzzleState      | revision、groups、membership、tray、workspace、状态与随机源                                                                                                                  |
| PieceGroup       | id、pieceIds、offset、anchored、bounds；单块也作为一组                                                                                                                       |
| SessionData      | timer、statistics、undoHistory、operationLog、result；非渲染资源                                                                                                             |

## 坐标、网格与几何

区分 Image 像素、Logical 几何、World 桌面、Screen 视口。M1已确认最长边4096 LU，保持比例；定点比例256（1/256 LU），命令坐标整数。最大绝对坐标16777216定点单位，半值取整远离零。屏幕变换和图像质量不改变权威坐标。对坐标、边界、尺寸与中间运算做溢出检查；完整参数以 [Game Core v1](../../protocol/specifications/game-core-v1.md) 为准。

M1方块网格用R×C形成完整原图分割，目标数量仅作近似引导，实际数在4–1000内；不设数量误差合格线，不因数量偏差额外确认。所有块正面积、原图覆盖无遗漏、内部不重叠是硬要求；格形比例仅参与择优，不能使本可完整分割的图片被拒绝。用 `abs(RC−N)/N + abs(W×R−H×C)/(W×R+H×C)` 的精确有理数代价及固定平局顺序选择网格，详见基线；不使用浮点log作权威择优。网格线共享且末端严格等于原图边界，创建前展示实际数量。生成时先定网格，再生成每条内部共享边；M3经典已确认共享贝塞尔18%深度/中间40%特征区，精确控制点表随新生成器版本冻结。方块不做物理碰撞。

几何模板：每个模板是合法平铺区域，存 id/version/polygons/pieceCount。区域分配和模板组合逼近数量；长边对接多个碎片时分段为多个 SharedEdge。随机多边形：确定性种子点→Voronoi→矩形裁剪→修正退化种子/短边/尖角→顶点统一→邻接图；修正后重新验证。M3已确认4/6/7片模板混铺，以及±25%分层seed/精确半平面凸Voronoi，不做Lloyd松弛，退化按12.5%/0重算；实现与基准结果见M3-VALIDATION。

几何发布检查：数量、ID 唯一、边引用一致、闭合无自交、完整覆盖原图、切割区域内部不重叠、面积容差、邻接双向且整体连通；运行时玩家碎片可以重叠。通过共享边识别真正邻居；仅顶点接触不算共享边。外边识别边缘块。固定网格最多四个直接邻居，几何不限。

## 组坐标及吸附

所有块不旋转，世界位置 = 原始 origin + 组 offset。移动大组只更新一个偏移；维护 PieceId→GroupId 索引及外围邻接缓存。已确认合并小组到大组，数量相同保留较小ID；合并后保证连通、唯一归属、锁定属性与边界。渲染成本仍与可见块有关。普通并查集不足以恢复撤销，使用显式 GroupRegistry 与补丁。

候选仅来自真实邻接组和允许的固定板；排除托盘目标、同组及非法边界。已确认核心接受显式定点整数吸附距离，距离平方d²=(dx)²+(dy)²，d²≤r²才合法。M3已确认以平均块面积整数开方为尺度，按12/8/8/4%半值远离零得到阈值（至少1定点单位），精确公式见v3；旧配置不改变。多候选排序：合法固定板/锁定组优先 → 距离最小 → 连接共享边最多 → 目标组最大 → ID最小。一次释放选一个目标，之后按Group ID升序合并完全同offset的合法连通邻组，不进行多轮宽松吸附。

## 工作区、托盘及布局

已确认最大工作区为原图宽高各8倍、围绕原图中心，初始边界由初始状态提供。按原图对应边长25%向所需边扩展，数值越界拒绝，合法坐标超出最大工作区时夹取整组；普通操作不自动缩小，UNDO同时还原该命令产生的工作区扩展。具体整数公式和多边扩展顺序见基线。边界只为逻辑数据，不创建等尺寸纹理。桌面允许重叠；初始尽量无重叠。单托盘只存独立未锁定碎片。整理保持组，边缘过滤不改变状态。M3四种scatter已确认按实际N推荐，mixed桌面floor(N/2)，3倍初始空间、10%间距、64次随机尝试后网格兜底；已在M3实现。整理保持托盘/锁定状态，不合组、不落板，一步UNDO恢复几何和随机状态。

## Command 与事件

下方为完整版目标接口；start/pause/resume、计时/评分、其他模式及辅助命令按后续里程碑补齐，M1 不提供这些入口。

```typescript
interface PuzzleEngine {
  initialize(config: PuzzleConfig, definition: PuzzleDefinition): Promise<void>;
  start(): void;
  pause(): void;
  resume(): void;
  execute(command: PuzzleCommand): CommandResult;
  undo(): CommandResult;
  getSnapshot(): PuzzleSnapshot;
  getProgress(): GameProgress;
  getStatistics(): GameStatistics;
  getResult(): GameResult | null;
  subscribe(listener: GameEventListener): () => void;
  restore(snapshot: PuzzleSnapshot): void;
  dispose(): void;
}
```

命令包括 MOVE_GROUP(groupId,targetOffset)、PLACE_FROM_TRAY(pieceId,targetOffset)、RETURN_TO_TRAY、ORGANIZE_PIECES、SHUFFLE_TRAY、COLLECT_TO_TRAY（候选）、UNDO、USE_ASSISTANCE。禁止直接客户端 MERGE_GROUP、SET_SCORE、SET_PROGRESS、SET_TIME。执行前验证规则/边界；一个拖拽+吸附+合并为一原子事务。拒绝的命令不写有效日志；正式日志收到非法命令则验证拒绝。StatePatch 含 revision；强类型 GROUP_MOVED/GROUP_MERGED/PROGRESS_CHANGED/UNDO_CHANGED/GAME_COMPLETED 等事件。拖动过程只更新 Phaser 临时状态。

上面的完整版候选命令清单不等于M3范围：M3整理按已确认基线仅作用于未锁定桌面组/单块，托盘保持；SHUFFLE_TRAY / COLLECT_TO_TRAY不因列在目标接口中而自动进入M3。

HistoryEntry(sequence, command, inversePatch, forwardPatch)，记录最近 50 次有效可撤销变化；撤销时不再触发吸附，计时、累计统计、完整竞技日志不回退。完成/超时终态禁止撤销。历史记录应能序列化，不依赖运行时对象；重做只预留。保存/恢复详见 LOCAL_STORAGE。

## 验收

完整版核心单元/属性测试需覆盖所有拓扑及状态不变量、48个基础玩法组合，以及边界吸附、负数坐标、多个候选、托盘、组锁定、历史淘汰、混合进度、超时。性能候选：1000块组移动逻辑P95≤1ms、常规吸附≤2ms、大组合并≤5ms。M1已完成其范围内的35项核心测试及实际1000块逻辑采样，硬件/原始数据/负载抖动见M1验收报告；不将单机逻辑数据扩展为渲染或真机承诺。完整48组合、Worker几何及5000块模型扩展按后续里程碑验证。
