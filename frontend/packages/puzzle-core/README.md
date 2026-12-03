# Puzzle Core · M1–M2 / v0.2.0

纯 TypeScript 权威逻辑包，仅依赖纯 JS SHA-256 实现；ES2022 编译不加载 DOM 或 Node 类型。规则基线见 [Game Core v1](../../../protocol/specifications/game-core-v1.md)，可执行结构见 [Schema](../../../protocol/json-schema/core/game-core.v1.schema.json)。

```ts
import { createConfig, generateSquare, PuzzleEngine } from '@puzzle/puzzle-core';

const config = createConfig({
  imageId: 'local-image-id',
  imageVersion: '1',
  targetPieceCount: 64,
  snapDistanceFp: 100, // 调用者显式传入；M1 不默认采用 M3 规则比例。
  cutSeed: '00000001000000020000000300000004',
  scatterSeed: '00000004000000030000000200000001',
});
const definition = generateSquare(config, 1200, 900);
// layout 由调用者显式提供每块偏移、合法工作区和可选托盘。
const engine = new PuzzleEngine(config, definition, layout);
const result = engine.execute({ type: 'MOVE_GROUP', groupId: 1, targetOffset: { x: -100, y: 20 } });
// 仅将 APPLIED 的 result.patch 交给渲染副本；execute 不接受每帧预览。
const saved = engine.serialize();
// 在新的活动实例上 engine.restore(saved)，先完整校验，再整体替换。
```

`targetOffset` 是绝对组偏移，世界坐标为 `piece.origin + group.offset`。读取 `definition.actualPieceCount` 展示数量；目标与实际数量可能不同。移动、夹取、吸附、合并、扩展和撤销栈提交为同一事务，失败及 NO_OP 不消耗序号或历史。成功 UNDO 递增计数但不回退累计统计，完成态冻结。没有 Redo 命令。

`getState()` / `getSnapshot()` 返回不可变 DTO；`getSummary()` 提供实际数、进度、撤销深度及累计统计；`subscribe()` 在提交后发出低频类型事件，观察者异常不回滚事务，事件中的重入命令拒绝。`applyStatePatch()` 帮助渲染副本检查 revision 连续性。`dispose()` 释放订阅并拒绝后续命令。

只通过 `PuzzleEngine` 修改权威状态；`GroupRegistry`、邻接查询及整数/规范化工具供核心实现与离线验证使用。内部缓存可重建，不写入快照。restore 校验保留的全部正向/逆向历史与 TS 事务一致，但不证明历史淘汰前的初始状态或正式成绩。

M1实现方块、自由、休闲基础状态以及MOVE_GROUP / UNDO。M2显式使用 `createConfig({protocolVersion:2,...})` 启用 [v2托盘协议](../../../protocol/specifications/game-core-v2.md)：PLACE_FROM_TRAY一次取出/移动/吸附/合并，RETURN_TO_TRAY仅接受单块并追加末尾；UNDO恢复精确原顺序。未指定版本继续为v1，v1拒绝新命令，旧Golden不变。生成定义保持v1，v2仅改变配置/快照/历史/状态版本域。

其他切割、摆放、操作/规则矩阵、计时、评分、IndexedDB和正式验证属于后续阶段。M2的React/Phaser接入位于独立game-bridge/game-engine/game-worker，不进入纯Core包。

```bash
# frontend 下
pnpm --filter @puzzle/puzzle-core typecheck
pnpm test
pnpm --filter @puzzle/puzzle-core benchmark
# 仓库根目录
bash scripts/check-core-fixtures.sh
```

## M3 / Core v3

新局显式使用独立v3入口；v1/v2入口和Golden继续可用。参数见[确认基线](../../../protocol/specifications/game-core-v3.md)，精确字段/生成表见[线格式](../../../protocol/specifications/game-core-v3-wire.md)。

```ts
import { generateDefinitionV3, createConfigV3, GameEngineV3 } from '@puzzle/puzzle-core';
const cutSeed = '00000001000000020000000300000004';
const scatterSeed = '00000005000000060000000700000008';
const definition = generateDefinitionV3('classic', 1600, 1000, 64, cutSeed);
const config = createConfigV3(
  {
    imageId: 'sample',
    imageVersion: '1',
    cutSeed,
    scatterSeed,
    playMode: 'mixed',
    ruleMode: 'classic', // 默认摆放按actual数量推荐，允许覆盖
  },
  definition,
);
const game = new GameEngineV3(config, definition);
game.execute({ type: 'START', atMs: 0 });
game.execute({ type: 'TICK', atMs: 1000 });
// 其余命令同样必须带显式逻辑毫秒；Core没有Date或DOM。
```

四切割、三操作、四规则及整理/锁定/计时均在Core；Phaser只消费definition和PatchV3。几何为空的时钟补丁不能取消拖动。`getSummary()`仅返回进度/统计/时钟/本地单局分数，不包含每帧全量拼块。完成冻结；正式成绩、存储与网络不在本包。

`node bench/m3.mjs`在build后执行实际1000块四种生成/移动/历史恢复基准，原始JSON输出`.cache/benchmarks/core-m3.json`；不等同渲染或M7重放基准。
