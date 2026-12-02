# Phaser 4 渲染与输入引擎

## M2 实现边界

M2已实现game-engine / game-worker / game-bridge和web工作台，工程选择见 [ADR-006](../adr/ADR-006-m2-rendering.md)，实际验收见 [M2-VALIDATION](../milestones/M2-VALIDATION.md)。GameController管理单Game，BootScene/PuzzleScene异步挂载，World/Tray/Overlay三Camera隔离；没有Physics/自定义RenderNode。渲染副本只通过StatePatch更新，GameBridge独占Core；React只保存低频摘要。

用户确认的M2固定标准预算为图片最长边≤2048、页≤2048且受GPU上限约束、RGBA8无mipmap≤96MiB、DPR≤1.5、3px保护、不旋转装箱。下文其他画质档和动态降级仍是后续候选。Worker ImageBitmap与分片主线程、Canvas回退均有真实浏览器验证；取放使用已确认Core v2，v1保留。小地图、参考图等辅助工具、动态画质及完整玩法按M3/M4实施。

## 渲染设计

单 Phaser Game、单核心 PuzzleScene（BootScene 初始化）、单 WebGL Canvas；多 Camera 候选：World、Tray、Overlay（小地图采用简化图形）。WebGL 优先，Canvas 降级、GPU Context 恢复、Multi Camera 输入隔离和动态图集上传路径均须 M0 POC。首版普通 Image + Texture Frame、扁平 Container，不自行写 RenderNode，不用 Physics；SpriteGPULayer/RenderTexture 后续按瓶颈评估。

模块：core/GameController、scenes、rendering/PieceRenderer/GroupRenderer/RenderRegistry/ViewportCulling、texture/AtlasManager/ResourcePool/Recovery、camera、input、tray、minimap、layout、animation、performance。

## 动态纹理图集

Worker 解码→由共享边重建 Path2D→透明裁剪→MaxRects 多页装箱→Frame 元数据→ImageBitmap 传主线程→注册纹理/Frame→GPU。图集预留 2–4px 间距并处理采样串色、抗锯齿与透明边。Frame 保存 pieceId、pageId、frameName、xywh、logicalOffsetX/Y、logicalWidth/Height；纹理锚点不能假定与外接矩形中心重合。所有画质使用同一几何定义。主线程 Canvas 适配可作为初始方案，OffscreenCanvas 不支持时使用分片回退；避免长任务。需要明确 ImageBitmap/Canvas 生命周期及可恢复 CPU 数据。

| 单页 RGBA8（无 mipmap） | 基础像素占用 |
| ----------------------- | -----------: |
| 1024²                   |        4 MiB |
| 2048²                   |       16 MiB |
| 4096²                   |       64 MiB |
| 8192²                   |      256 MiB |

显存估算 = 宽×高×4×页数，完整 mipmap 约再乘 4/3；不含 CPU 副本、原图、帧缓冲及浏览器内部开销。多页尺寸受 MAX_TEXTURE_SIZE 与预算约束。

| 质量候选       |      低档 |      标准 |    高档 |
| -------------- | --------: | --------: | ------: |
| 图片长边       | 1024–2048 | 2048–3072 |    4096 |
| 单页图集       | 1024–2048 |      2048 |    4096 |
| 图集预算       |    32 MiB |    96 MiB | 192 MiB |
| 渲染像素比上限 |       1.0 |       1.5 |     2.0 |
| 帧率目标       |        30 |        60 |      60 |

降级优先关粒子/阴影、降低小地图频率、降低 DPR，再考虑重建较低清晰度图集；设置冷却，避免拖动中重建。画质不影响吸附/规则/评分。

## 拼块渲染与 Camera

独立块为 Image，多块组为扁平 Container+Image，避免嵌套 Container；GroupOffset 更新容器位置，RenderRegistry 映射 ID。补丁更新渲染，Revision 不连续重同步。固定板、参考图、背景可缓存。Camera 保存世界中心与 zoom，锚点缩放保持指针下世界位置，支持 fitWorkspace/fitAllPieces/focusLargestGroup。ResizeObserver 更新 viewport；Scale 模式具体调用须验证锁定的 Phaser 4 版本。

## 输入、托盘与小地图

PointerRouter 统一路由；Broad Phase 空间哈希/AABB，Narrow Phase 精确 Path2D/点在多边形中检测，重叠按 z-order 从上到下；组空洞不能误选。状态机 IDLE→PIECE_PENDING/DRAGGING、CAMERA_PANNING、PINCH_ZOOMING、TRAY_PENDING/SCROLLING/DRAGGING、MINIMAP_DRAGGING。第二指加入、旋转、失焦、pointercancel 清理临时拖拽；只有 release 提交命令。托盘独立 Camera 与 overlay 跨区预览，虚拟化可见区+overscan、Image 对象池，估计同时 20–80 对象而非全 1000；与桌面共用图集。小地图用块/组简化图形+视野框，按需更新、隐藏停用。

视口裁剪：小规模常规渲染；257–1000 按视口裁剪；更大规模空间索引及分区按需创建。保留缓冲区避免频繁销毁；先组 AABB，再必要时成员裁剪。吸附反馈建议 80–150ms，权威提交先于动画，动画取消后同步最新状态。

## 生命周期及资源恢复

GameController.mount/resize/applyQuality/pauseRendering/resumeRendering/dispose。React 重渲染不重建；处理 StrictMode 重复挂载、异步任务取消和旧会话回调。GPU Context Lost 禁用输入、保护核心状态、恢复或重建纹理/Scene，再从权威状态恢复。Challenge 时间独立于渲染暂停。释放 Worker、Blob URL、ImageBitmap、Texture、Image、Container、监听器。图集所有引用释放后才删除；原图/几何须足以重建。

## 性能与验收

PC 1000 块以 60 FPS 为目标；标准移动端 500 块以 60 FPS、1000 块至少 30 FPS 为目标；低端允许合理降级。帧预算 16.67ms：输入 2、核心 2、渲染 8、UI/运行时 2、预留 2.67ms（初始建议）。测试重叠、几何纹理、组拖动、托盘、缩放与横竖屏。M2已执行1000块渲染基准、20次重建/尺寸切换及Chromium Context Lost恢复，结果和环境见M2-VALIDATION。30分钟内存趋势、物理移动设备和M11完整门禁尚未验证；拖拽最终显示响应P95<50ms仍为候选，不能用handler到Scene.update的采样替代。
