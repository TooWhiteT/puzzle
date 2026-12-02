# Game Engine · M2

固定Phaser4.2.1；`GameController`管理一个Game的异步挂载、resize、暂停/恢复、GPU恢复与销毁。`PuzzleSurface`组合三个隔离Camera、增量RenderRegistry、单块Image/扁平组Container、精确空间命中、指针预览与虚拟托盘。`createScenes()`懒加载运行时，模块导入不初始化DOM或Phaser。

引擎只保存渲染副本，不持有PuzzleEngine；接收sync/StatePatch，释放手势通过回调送给GameBridge。预览、Camera、z序和120ms反馈不改变权威状态。发生resize/失焦/第二指/取消/同步时丢弃未提交手势。

托盘与世界共用图集，1000块时托盘只创建可见和overscan项；257块起按组/必要时成员裁剪。标准资源预算及Phaser声明例外见 [ADR-006](../../../docs/adr/ADR-006-m2-rendering.md)。执行frontend下的 `pnpm typecheck/test/build/test:e2e`，以及已build后的 `node scripts/benchmark-game.mjs`。

没有网络/存储/计时/评分或M3工具；测试和基准用诊断接口只在演示URL显式test/benchmark参数时挂载，不是正式会话API。
