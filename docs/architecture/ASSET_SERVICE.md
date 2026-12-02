# OSS 图片资源、处理与版本服务

## 官方与本地隔离
云厂商 OSS 已确定，厂商/地域/CDN 未定。只存官方及授权发布资源，不处理玩家上传。建议 Kotlin ObjectStorageProvider 抽象 put/get/stat/copy/delete/createUploadGrant/createDownloadGrant，ObjectRef(bucket,key,versionId)，UploadGrant 支持 SignedPut/SignedPost/TemporaryCredentials；只实现实际选定厂商。阿里云 OSS、腾讯 COS、华为 OBS、AWS S3、Cloudflare R2 可评估，不假定已开通。

| Bucket 候选 | 权限 | 内容 |
|---|---|---|
| puzzle-staging | 私有、限临时授权 | 未验证上传；CDN 禁止 |
| puzzle-originals | 私有 | 原始文件、标准化母图、历史版本 |
| puzzle-assets | 私有源站 | 四级公开/授权衍生图，通过 CDN |

环境隔离凭证与 Bucket，CDN 无权访问原图/staging。管理员仅授权指定上传，Worker 读写必要路径，清理任务受控。建议 POST Policy 普通上传、STS 大型按需；签名 PUT 能力因厂商不同。Intent 校验权限/大小/key/有效期→浏览器直传→complete 读取真实对象并冻结版本或不可覆盖副本→任务→审核发布。ETag 非 SHA-256，不信任客户端 MIME/声明大小。

初始限制：30MiB、3200万解码像素、短边≥256px、JPEG/PNG/静态 WebP，不支持动态/SVG；10min 授权、3–5 上传并发、50 张批次。批量导入支持分类标签专题版权及单张编辑，部分失败独立重试。

## 图片处理流水线
Inspect→Decode→Normalize（EXIF、sRGB、透明背景策略）→Crop（默认原比例）→Hash→Generate→Validate→Store→Commit。衍生图剥离 GPS/不必要元数据，不拉伸、不无意义放大。推荐 Kotlin + libvips CLI（非 root、ProcessBuilder 参数列表、隔离目录、解码/CPU/内存/时间限制），候选并发2、120s超时、512MiB/任务；考虑 libvips 内部线程。原始文件私有保留，母图是内部资源不新增公开级别。

| 级别 | 最长边候选 | 格式/质量候选 | 使用 |
|---|---:|---|---|
| Thumbnail | 480 | WebP Q78 | 广场 |
| Preview | 1280 | WebP Q82 | 详情、参考 |
| Standard | 2048 | WebP Q88 | 普通游戏 |
| High | 4096 | WebP Q92 | 大型拼图 |
| Original | 原始尺寸 | 原格式 | 私有管理 |

全级同一内容裁剪和比例，低分辨率源不放大，可复用对象。TextureX=LogicalX×textureWidth/logicalWidth，Y 类似；像素取整不反改几何。建议16–64 Preview、65–256 Standard、257–500 Standard/High、501–1000 High；低性能动态降级，不改变规则/评分。

## 哈希及版本
sourceHash 原文件字节，contentHash 规范化像素+尺寸，assetHash 编码字节，SHA-256。精确去重不等于视觉相似，首版不做 pHash/AI。优先同版本内复用与重复上传提示；跨版权图片全局去重暂不做。修改标题分类不变内容版本；重新压缩/清晰度调整生成 asset revision；替换内容/裁剪/规范化像素变更生成新 content version。不可变路径：`images/{imageId}/v{version}/{variant}/{assetHash}.webp`；source/normalized 在 Originals。保留历史内容、资源引用与版权。

发布状态 DRAFT→UPLOADING→PROCESSING→READY→PUBLISHED→UNPUBLISHED/REVOKED，FAILED 可重试。普通下架阻止新游戏但保留历史资源及成绩；特殊版权撤销阻止访问，可能无法恢复旧存档，需审计及 CDN 刷新。浏览器已缓存/导出图无法保证远程彻底删除，提前明确政策。服务端无法知道所有本地历史引用，不自动删除曾发布版本。

## 任务与清理
PG processing job PENDING/RUNNING/RETRY_WAIT/SUCCEEDED/FAILED/CANCELLED，租约/执行版本。上传不可变对象→确认全部资源→事务提交版本/资产/READY/Outbox。幂等键 versionId+processingPolicyVersion+sourceHash；OSS 成功 PG 失败时复用对象，旧 Worker 不覆盖。Staging 候选24h清理、失败临时7天、未完成分片清理；须保护运行中的任务冻结输入。孤立草稿标记→宽限→复查引用→受控删；已发布历史默认长期保留。

## CDN 与客户端
私有 OSS 回源，公开不可变衍生资源可 `Cache-Control: public,max-age=31536000,immutable`；需撤销授权的资源使用独立签名/短缓存策略，Referer 防盗链非强认证。HTTPS、访问控制、流量告警、缓存键、紧急 purge。CORS 允许实际玩家/管理域，GET/HEAD（上传 staging 单独 PUT/POST），资源 fetch cors + credentials omit，Blob→ImageBitmap→Worker/Canvas/WebGL，验证像素操作而非只看 img 显示。资源 URL 版本化，IndexedDB 按引用保护+LRU；本地命中减少 CDN 下行，CDN 命中减少 OSS 回源，二者不同。

容量示例（假设）：200 张×每图13.63MiB≈2.66GiB（原图/母图10+四级3.63）；每日1万局×2MiB×30×(1−70%本地命中)≈175.8GiB/月游戏图片下载，不含浏览/备份/请求/回源。实际价格需厂商地域确定。性能候选常规图五级处理 P95≤10s。

## 运营与扩展
管理端单/批上传、裁剪、处理阶段/重试、五级预览、历史版本、授权、发布/下架/撤销、存储统计及审计。首批100–300张合法授权图；不实现推荐难度。未来 ComfyUI/云 AI 通过来源适配器导入图片及扩展元数据（模型/prompt/seed/许可），经过审核走同一 Pipeline；V1.0 仅预留。验收权限、超大图、对象冻结、EXIF/ICC、CORS、失败恢复、历史存档、资源泄漏及本地图不外传。具体厂商与处理命令 M6 测试后锁定。
