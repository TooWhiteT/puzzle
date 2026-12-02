# Game Worker · M2

Blob-only图集管线，禁止URL网络加载。Worker执行解码、共享边Path2D裁剪、非旋转MaxRects多页布局，ImageBitmap转移到主线程；收到后关闭Bitmap，CPUCanvas页保留用于GPU恢复。能力不足或Worker失败时回退到主线程，每16块yield。AbortSignal取消旧会话，终止Worker，关闭解码资源和撤销Blob URL。

`STANDARD_QUALITY`固定最长边2048、页2048/GPU上限、图集96MiB、3px保护；DPR1.5由Controller执行。RGBA8页预算不包括CPU副本、原图、帧缓冲或浏览器开销。超预算/非法矩形明确失败，不丢块。装箱固定排序，不消费系统随机数。

普通DOM客户端和WebWorker分别类型检查；单元属性测试验证1000块的多页完整覆盖、边界、无重叠、不旋转和预算拒绝。真实像素与Canvas/Worker失败路径由浏览器E2E验证。本包不提供本地上传、图片编辑、存档或M4动态画质。
