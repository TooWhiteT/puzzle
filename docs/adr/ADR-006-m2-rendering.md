# ADR-006 · M2 渲染实现与协议边界

日期：2026-12-03。状态：采用用户已确认P1–P3；实际验收记录见M2-VALIDATION。未改变核心技术选型及后续里程碑范围。

## 已确认的依赖

Phaser继续固定4.2.1，React/TypeScript/Vite及其余M0工具链不升级。新增设计已选Zustand的实际版本5.1.0；game-bridge使用vanilla store，React只订阅摘要。game-engine仅负责Phaser/输入/视图，game-worker只处理Blob与图集，未创建Node服务或存储/网络业务模块。

M2托盘采用独立Game Core v2，保留v1语义、Schema和Golden，新增版本域并同步最小Kotlin协议。参数确认来源为M2-PARAMETER-PROPOSAL；v2不是M7正式重放。

## Phaser 4 API 与资源所有权

Phaser4.2.1的配置不接受旧版本resolution字段。GameController用CSS尺寸×受限DPR作为backing尺寸，Scale.resize与setZoom(1/DPR)保持CSS布局；三个Camera隔离World/Tray/Overlay。ResizeObserver改变视口和Camera，不重建Game。

沿用M0普通Image、Texture Frame和扁平Container；没有自定义RenderNode或Physics。已确认标准预算为最长边≤2048、页≤2048且受GPU上限约束、RGBA8无mipmap≤96MiB、DPR≤1.5、3px保护、装箱不旋转。CPU页副本不计入该GPU页预算，也不把估算当作浏览器总内存。

Worker通过ImageBitmap传页，收到后复制为保留的CPUCanvas并关闭Bitmap。失败或不支持则按16块分片在主线程处理；任务可中止，所有Blob URL都会撤销。每块在可复用的小scratch canvas中裁剪/边缘采样，再blit到图集，避免在每次边缘复制时快照整个2048²大页。

Context Lost立即取消输入，恢复以Phaser renderer的RESTORE_WEBGL事件为准（其内部资源完成重建之后），从CPU页刷新纹理并同步最新核心状态。销毁先释放输入/预览/托盘/组/纹理，再释放CPU页、Worker和监听器。Phaser destroy延迟到step处理，Controller在循环休眠时通过公开step刷新销毁，并显式释放已销毁游戏的GL context；StrictMode、20次卸载重建和20次尺寸切换有浏览器回归。

M0发现的两个Phaser上游声明错误仍存在，因此game-engine与web同样设置skipLibCheck=true；自身代码保持strict/noUncheckedIndexedAccess/exactOptionalPropertyTypes。Core、Bridge、Worker仍检查依赖声明，不使用any掩盖API错误。此为ADR-005声明例外的Phaser适配器范围扩展；升级Phaser时重新验证。

## 命令、视图和验收范围

渲染暂停标志跨异步挂载和GPU恢复保持；Context Lost期间resumeRendering仍禁用输入。该暂停只控制渲染，不定义M3游戏时钟。

GameBridge独占PuzzleEngine，渲染收到StatePatch，revision断档同步快照。Zustand仅有summary、trayCount、phase/error、selection及selectionSize。指针预览只改渲染对象，释放提交一次MOVE/PLACE/RETURN；取消、失焦、第二指、resize或外部补丁均丢弃未提交预览。托盘横竖滚动只保留可见项和overscan对象池；空洞精确命中按成员多边形处理。

1000块基准使用真正25×40定义和1000张裁剪Frame，覆盖分散/重叠/999块组拖动/1000块托盘。实际Phaser update间隔与handler到下一次Scene.update分别记录；后者不等于浏览器最终显示延迟。移动视口模拟不等于物理真机，30分钟内存趋势、M4真机/动态画质及M11完整性能门禁留在原阶段。

API依据：[Phaser官方文档](https://docs.phaser.io/)、[Zustand createStore](https://zustand.docs.pmnd.rs/apis/create-store)。锁定版本的实际类型与源码和真实浏览器结果优先于其他主版本示例。
