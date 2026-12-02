# Puzzle Core 核心引擎

## 职责与数据结构
纯 TypeScript Package；engine/model/geometry/generator/topology/systems/rules/commands/history/progress/clock/statistics/scoring/serialization/protocol/events。引擎通过接口接受定义与初始状态，执行命令并返回补丁和事件；不依赖 React、Phaser、DOM、存储、网络。生成器、规则和操作模式均采用策略抽象。

| 数据模型 | 字段与约束 |
|---|---|
| PuzzleConfig | imageId/version、cutStrategy、playMode、ruleMode、targetPieceCount、scatterMode、cutSeed/scatterSeed、rotationEnabled=false、timeLimit、generator/rule/scoring/protocol 版本 |
| PuzzleDefinition | id、logicalWidth/Height、actualPieceCount、pieces、sharedEdges、definitionHash；不可变 |
| PieceDefinition | id、origin、localBounds、area、boundary EdgeRef、neighborIds、isBorderPiece |
| SharedEdge | id、pieceA、pieceB（外边为 null）、line/cubic-bezier segments；共享边在统一逻辑空间定义 |
| EdgeRef | edgeId、reversed；反向引用时起终点与控制点顺序反转 |
| PuzzleState | revision、groups、membership、tray、workspace、状态与随机源 |
| PieceGroup | id、pieceIds、offset、anchored、bounds；单块也作为一组 |
| SessionData | timer、statistics、undoHistory、operationLog、result；非渲染资源 |

## 坐标、网格与几何
区分 Image 像素、Logical 几何、World 桌面、Screen 视口。建议最长边 4096 LU，保持比例；定点比例 256（1/256 LU），命令坐标整数。建议最大绝对坐标 16777216 定点单位，负数半值取整远离零。屏幕变换和图像质量不改变权威坐标。对坐标、边界、尺寸与中间运算做溢出检查。

方块与经典网格用 R×C 逼近目标 N。候选代价：wn×abs(RC−N)/N + wa×abs(ln((C/R)/(W/H)))；约束实际数量上限、最小尺寸、极端比例，建议数量误差优先在 ±5% 内（不可满足则提示实际数量）。生成时先定网格，再生成每条内部共享边；经典用贝塞尔凹凸边并复用反向曲线，外框为直线。方块不做物理碰撞。

几何模板：每个模板是合法平铺区域，存 id/version/polygons/pieceCount。区域分配和模板组合逼近数量；长边对接多个碎片时分段为多个 SharedEdge。随机多边形：确定性种子点→Voronoi→矩形裁剪→修正退化种子/短边/尖角→顶点统一→邻接图；修正后重新验证。具体 Voronoi 算法待 POC。

几何发布检查：数量、ID 唯一、边引用一致、闭合无自交、完整覆盖原图、切割区域内部不重叠、面积容差、邻接双向且整体连通；运行时玩家碎片可以重叠。通过共享边识别真正邻居；仅顶点接触不算共享边。外边识别边缘块。固定网格最多四个直接邻居，几何不限。

## 组坐标及吸附
所有块不旋转，世界位置 = 原始 origin + 组 offset。移动大组只更新一个偏移；维护 PieceId→GroupId 索引及外围邻接缓存。合并小组到大组以减少索引更新，数量相同保留较小 ID（建议）；合并后保证连通、唯一归属、锁定属性与边界。渲染成本仍与可见块有关。普通并查集不足以恢复撤销，使用显式 GroupRegistry 与补丁。

候选仅来自真实邻接组和允许的固定板；排除托盘目标、同组及非法边界。距离平方 d²=(dx)²+(dy)²，d²≤r² 才合法。吸附阈值建议平均块尺度 sqrt(W×H/N) × 规则比例；正式配置保存已量化阈值。多候选排序：合法固定板/锁定组优先 → 距离最小 → 连接共享边最多 → 目标组最大 → ID 最小。一次释放选一个目标，之后可合并完全同 offset 的合法邻接组，不进行多轮宽松吸附。组 ID 与遍历顺序确定性化。

## 工作区、托盘及布局
建议最大工作区原图宽高各 8 倍，初始由摆放决定，边缘触发单方向扩展 25%；不自动缩小。边界只为逻辑数据，不创建等尺寸纹理。合法拖动的夹取/拒绝策略需统一写入协议，不允许两端行为不同。桌面允许重叠；初始尽量无重叠。单托盘只存独立未锁定碎片。整理保持组，边缘过滤不改变状态。四种 scatter 策略可复现。

## Command 与事件
```typescript
interface PuzzleEngine {
  initialize(config: PuzzleConfig, definition: PuzzleDefinition): Promise<void>;
  start(): void; pause(): void; resume(): void;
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

HistoryEntry(sequence, command, inversePatch, forwardPatch)，记录最近 50 次有效可撤销变化；撤销时不再触发吸附，计时、累计统计、完整竞技日志不回退。完成/超时终态禁止撤销。历史记录应能序列化，不依赖运行时对象；重做只预留。保存/恢复详见 LOCAL_STORAGE。

## 验收
核心单元/属性测试覆盖所有拓扑及状态不变量，48 个基础玩法组合；边界吸附、负数坐标、多个候选、托盘、组锁定、历史淘汰、混合进度、超时。性能候选：1000 块组移动逻辑 P95≤1ms、常规吸附≤2ms、大组合并≤5ms；独立 Worker 几何生成。5000 块只作模型扩展验证。均待 POC/基准测试。
