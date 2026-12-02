# GameBridge · M2

唯一拥有PuzzleEngine的适配层；提交未知输入交给Core严格校验，APPLIED后转发StatePatch。渲染revision不连续或应用失败时重新同步权威快照；同步仍失败则保留逻辑并提示重载画面。恢复事件也重新同步。

Zustand5.1.0 vanilla store只保存summary、trayCount、phase/error、selection和selectionSize。完整状态仅供渲染初始化/恢复或显式诊断读取，不存入React store，不每帧发布。卸载画面只解除renderer，结束会话才dispose Bridge，保留重建画面前的撤销历史。

不依赖React、Phaser、DOM、存储或网络；未来正式提交/持久化在相应里程碑实现。使用见web/src/game/GameCanvas.tsx与Workbench.tsx。
