# 完整任务清单 · 270 项

任务状态按实际验收维护；M0/M1/M2共51项DONE，G0/G1/G2已通过本机与远程CI；M3–M11共219项TODO。当前阶段之外不提前实现。候选方案以DECISIONS为准。

## M0 · 项目初始化与基础工程

前置：无；交付：Git 仓库及前后端骨架、开发环境、CI、共享协议；Phaser 兼容性 POC。；门禁：G0；版本：milestone/M0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M0-01 | 初始化 Git 仓库及 Monorepo | DONE |
| M0-02 | 初始化 pnpm Workspace | DONE |
| M0-03 | 创建 React + TypeScript + Vite 玩家端 | DONE |
| M0-04 | 创建独立 React 管理端 | DONE |
| M0-05 | 创建 Kotlin + Ktor 基础工程 | DONE |
| M0-06 | 配置 Gradle 多模块及 Convention Plugin | DONE |
| M0-07 | 建立 Version Catalog 与依赖锁定机制 | DONE |
| M0-08 | 配置 ESLint、Prettier、ktlint、Detekt | DONE |
| M0-09 | 创建 OpenAPI、JSON Schema、Fixtures 目录 | DONE |
| M0-10 | 配置 Docker Compose 开发环境 | DONE |
| M0-11 | 建立基础 CI 流水线 | DONE |
| M0-12 | 编写 README、AGENTS.md、架构 ADR | DONE |
| M0-13 | Phaser 4、Worker、动态纹理兼容性 POC | DONE |

**验收：** 双端独立启动构建；Ktor 健康检查；PG/Redis Compose；目标浏览器基础纹理与输入；锁定依赖；CI 真实通过。

2026-12-02：本机检查及 [GitHub Actions 46895189932](https://github.com/TooWhiteT/puzzle/actions/runs/46895189932) 三个作业全部成功，M0-01–13=DONE，G0 通过。验收实现提交为 `b8cdac5d0eb0796ae0d78478e9f7bf2c938a0d1e`。逐项证据及限制见 [M0-VALIDATION](M0-VALIDATION.md)。


## M1 · Puzzle Core 最小可运行版本

前置：M0；交付：纯 TypeScript 核心、方块切割、自由模式、撤销及基础跨语言测试。；门禁：G1；版本：v0.1.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M1-01 | PuzzleConfig、PuzzleDefinition | DONE |
| M1-02 | 定点数坐标与统一几何模型 | DONE |
| M1-03 | 方块切割生成器 SquareGenerator | DONE |
| M1-04 | 拼块数量计算系统 | DONE |
| M1-05 | SharedEdge 与 AdjacencyGraph | DONE |
| M1-06 | PuzzleState 状态模型 | DONE |
| M1-07 | GroupRegistry 分组管理 | DONE |
| M1-08 | GroupOffset 坐标机制 | DONE |
| M1-09 | 自由拼图桌 Workspace | DONE |
| M1-10 | 自动吸附 SnapSystem | DONE |
| M1-11 | 拼块与拼图组合并 | DONE |
| M1-12 | Command System 原子命令 | DONE |
| M1-13 | 50步撤销及增量补丁 | DONE |
| M1-14 | 进度与完成条件计算 | DONE |
| M1-15 | 状态序列化与恢复 | DONE |
| M1-16 | 强类型事件与 StatePatch | DONE |
| M1-17 | 基础 Golden Fixtures | DONE |
| M1-18 | Kotlin 最小协议兼容测试 | DONE |

**验收：** 几何覆盖与种子复现；邻接/组唯一；释放吸附；50步撤销；序列化恢复；自由完成；无 UI 依赖；基础 TS/Kotlin 一致；1000块逻辑基准。


2026-12-03：M1-01–18=DONE，G1通过；[GitHub Actions 46924615980](https://github.com/TooWhiteT/puzzle/actions/runs/46924615980) 四作业全部成功，验收提交 `43cfc1e07c868b7903208e7c5c0cd340fbc5e8ff`。实际命令、逐项证据、1000块逻辑采样与限制见 [M1-VALIDATION](M1-VALIDATION.md)。

## M2 · Phaser 4 游戏渲染与基础交互

前置：M1；交付：动态纹理图集、游戏引擎、GameBridge、浏览器可交互 Demo。；门禁：G2；版本：v0.2.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M2-01 | GameController 与 Phaser 生命周期 | DONE |
| M2-02 | BootScene、PuzzleScene | DONE |
| M2-03 | Web Worker 图片处理基础设施 | DONE |
| M2-04 | 拼块纹理动态裁剪 | DONE |
| M2-05 | MaxRects 多页纹理图集 | DONE |
| M2-06 | TextureAtlasManager | DONE |
| M2-07 | PieceRenderer | DONE |
| M2-08 | GroupRenderer | DONE |
| M2-09 | RenderRegistry | DONE |
| M2-10 | Camera 缩放、平移、边界控制 | DONE |
| M2-11 | 鼠标及触摸输入 | DONE |
| M2-12 | 空间索引与精确命中检测 | DONE |
| M2-13 | 拖拽预览与释放命令 | DONE |
| M2-14 | StatePatch 增量渲染 | DONE |
| M2-15 | 虚拟化碎片托盘 | DONE |
| M2-16 | GameBridge | DONE |
| M2-17 | React 游戏工作台 | DONE |
| M2-18 | 基础吸附动画及完成反馈 | DONE |
| M2-19 | 纹理资源释放及场景销毁 | DONE |
| M2-20 | 1000块渲染性能基准测试 | DONE |

**验收：** 方块图可拖动、吸附、撤销、托盘取放、Camera；React 不重建 Phaser；release 一次命令；1000块性能基准；托盘核心命令先补齐。


## M3 · 完整拼图玩法

前置：M1、M2；交付：全部四种切割、三种操作、四种规则，辅助工具与本地评分。；门禁：G2；版本：v0.3.0。

P1–P6已确认，实施依据为 [Game Core v3参数基线](../../protocol/specifications/game-core-v3.md)。当前仅参数冻结，以下20项实现任务仍全部TODO。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M3-01 | 经典凹凸贝塞尔切割生成器 | DONE |
| M3-02 | 七巧板式几何模板生成器 | DONE |
| M3-03 | 受约束 Voronoi 多边形生成器 | DONE |
| M3-04 | 几何完整性验证器 | DONE |
| M3-05 | 四种初始碎片摆放策略 | DONE |
| M3-06 | 固定拼图板模式 | DONE |
| M3-07 | 混合拼图模式 | DONE |
| M3-08 | 休闲模式规则 | DONE |
| M3-09 | 经典模式规则 | DONE |
| M3-10 | 挑战模式连续倒计时 | DONE |
| M3-11 | 专家模式规则 | DONE |
| M3-12 | 原图预览 | DONE |
| M3-13 | 幽灵参考图 | DONE |
| M3-14 | 边缘碎片筛选 | DONE |
| M3-15 | 碎片自动整理 | DONE |
| M3-16 | 拼图桌背景切换 | DONE |
| M3-17 | 全局小地图 | DONE |
| M3-18 | 游戏统计及本地单局评分 | DONE |
| M3-19 | 游戏暂停、完成、超时状态机 | DONE |
| M3-20 | 完整玩法测试矩阵 | DONE |

**验收：** 48基础组合；不旋转/Redo；50步；进度与完成正确；普通后台暂停、挑战连续/超时终止；合法辅助/撤销不扣分；规则矩阵锁定。

M3-01–20功能验收完成：119项前端测试、152浏览器通过/13受控skip、v1/v2/v3独立三方Fixtures、实际1000块本机/CI基准；[真实CI](https://github.com/TooWhiteT/puzzle/actions/runs/47030127765)四作业成功。性能候选目标尚未认证，实测差距及完整证据见 [M3-VALIDATION](M3-VALIDATION.md)。


## M4 · 本地游戏完整版

前置：M3；交付：独立可用单机游戏、本地图片、存档、PC与移动布局。；门禁：G2；版本：v0.4.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M4-01 | IndexedDB + Dexie 数据库 | TODO |
| M4-02 | 本地图片导入及格式校验 | TODO |
| M4-03 | 图片裁剪及方向校正 | TODO |
| M4-04 | 图片本地资源管理 | TODO |
| M4-05 | 动态图片质量选择 | TODO |
| M4-06 | 游戏快照及增量状态持久化 | TODO |
| M4-07 | 自动存档 SaveManager | TODO |
| M4-08 | 50步撤销历史持久化 | TODO |
| M4-09 | Camera、托盘及工作空间恢复 | TODO |
| M4-10 | 定期检查点及损坏存档恢复 | TODO |
| M4-11 | 本地存档列表 | TODO |
| M4-12 | 继续、重命名、删除及重新开始 | TODO |
| M4-13 | 存档导出与导入 | TODO |
| M4-14 | 图片引用保护及 LRU 清理 | TODO |
| M4-15 | 多标签页单写入控制 | TODO |
| M4-16 | PC 横屏布局 | TODO |
| M4-17 | 手机竖屏布局 | TODO |
| M4-18 | 手机横屏布局 | TODO |
| M4-19 | 多点触控及托盘手势 | TODO |
| M4-20 | Light / Dark / System 主题 | TODO |
| M4-21 | WebGL Context Lost 恢复 | TODO |
| M4-22 | 离线应用入口及 PWA 基础支持（建议） | TODO |
| M4-23 | 本地游戏完整 E2E 测试 | TODO |

**验收：** 关 Ktor 仍能玩；本地图片无上传；恢复最后成功存档与50步历史；多标签单写；引用保护；导入导出；挑战不重置；旋转布局不重建；真机500/1000块测试。


## M5 · Ktor 基础设施、认证与 RBAC

前置：M0，可与M1–M4并行；交付：在线服务基础、认证授权、安全审计、玩家与管理端登录。；门禁：G3；版本：阶段交付。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M5-01 | Ktor Server Bootstrap | TODO |
| M5-02 | PostgreSQL + Exposed + HikariCP | TODO |
| M5-03 | Flyway 数据库迁移 | TODO |
| M5-04 | Redis + Lettuce | TODO |
| M5-05 | 配置管理及依赖装配 | TODO |
| M5-06 | 统一异常及 RFC 9457 错误响应 | TODO |
| M5-07 | 参数校验及分页组件 | TODO |
| M5-08 | Idempotency 基础设施 | TODO |
| M5-09 | 用户账户及资料模型 | TODO |
| M5-10 | 邮箱注册与验证 | TODO |
| M5-11 | Argon2id 密码哈希 | TODO |
| M5-12 | JWT Access Token | TODO |
| M5-13 | Refresh Token 轮换 | TODO |
| M5-14 | 多设备会话及撤销 | TODO |
| M5-15 | 登录限流及密码重置 | TODO |
| M5-16 | 玩家端与管理端认证隔离 | TODO |
| M5-17 | RBAC 角色及权限管理 | TODO |
| M5-18 | Ktor Route 权限校验组件 | TODO |
| M5-19 | 管理员账户及 MFA（建议） | TODO |
| M5-20 | 管理端审计日志 | TODO |
| M5-21 | React API Client | TODO |
| M5-22 | 前端 RefreshCoordinator | TODO |
| M5-23 | 玩家注册、登录、个人中心 | TODO |
| M5-24 | 管理端登录及基础管理框架 | TODO |
| M5-25 | 用户及权限管理页面 | TODO |
| M5-26 | 认证安全与并发集成测试 | TODO |

**验收：** 游客可玩；认证注册刷新/重放/并发/会话撤销；玩家 token 不进后台；权限撤销和 Redis 故障不绕过；游戏不受登录变化影响；完整审计。


## M6 · 官方图库、OSS 与运营后台

前置：M5；游戏接入依赖M4；交付：官方图资源服务、分类收藏、后台上传管理及可信定义工具。；门禁：G3；版本：v0.5.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M6-01 | 官方图库数据库模型 | TODO |
| M6-02 | 主分类、标签及专题 | TODO |
| M6-03 | 图片内容版本管理 | TODO |
| M6-04 | 云厂商 OSS Provider | TODO |
| M6-05 | Staging、Originals、Assets 存储隔离 | TODO |
| M6-06 | Upload Intent 临时授权 | TODO |
| M6-07 | 管理端批量直传 | TODO |
| M6-08 | 图片处理 Worker | TODO |
| M6-09 | libvips 图片标准化 | TODO |
| M6-10 | 五级图片资源生成 | TODO |
| M6-11 | 内容哈希及重复上传检测 | TODO |
| M6-12 | CDN 分发及跨域访问 | TODO |
| M6-13 | 图片发布、下架及撤销 | TODO |
| M6-14 | 版权及授权信息管理 | TODO |
| M6-15 | 临时资源清理 | TODO |
| M6-16 | 图库搜索、筛选及分页 API | TODO |
| M6-17 | 用户收藏及游客收藏导入 | TODO |
| M6-18 | 玩家端首页 | TODO |
| M6-19 | 玩家端图片广场 | TODO |
| M6-20 | 图片详情及游戏创建页面 | TODO |
| M6-21 | 管理端官方图库管理 | TODO |
| M6-22 | 分类、标签及专题管理 | TODO |
| M6-23 | 上传及图片处理任务管理 | TODO |
| M6-24 | 官方 PuzzleDefinition 构建工具 | TODO |
| M6-25 | 官方几何定义导入及初步校验 | TODO |
| M6-26 | 首批100～300张图片导入计划 | TODO |

**验收：** 实际云端上传与五级资源；EXIF、版本和下架保护；CORS像素读写；RBAC；官方收藏；本地图无外传；合法图库100–300张上线准备；定义导入校验。


## M7 · Kotlin Puzzle Verifier

前置：M1、M3；正式集成M5、M6；交付：纯 Kotlin 重放核心、完整共享协议、跨语言确定性测试。；门禁：G4；版本：阶段交付。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M7-01 | 独立 Kotlin Verifier Core 模块 | TODO |
| M7-02 | 定点数及坐标精度 | TODO |
| M7-03 | PuzzleDefinition 协议解析 | TODO |
| M7-04 | 几何结构及邻接图验证 | TODO |
| M7-05 | 权威初始状态校验 | TODO |
| M7-06 | GroupRegistry | TODO |
| M7-07 | Kotlin SnapResolver | TODO |
| M7-08 | 分组合并与工作空间 | TODO |
| M7-09 | 托盘及整理命令 | TODO |
| M7-10 | 确定性命令重放 | TODO |
| M7-11 | 50步撤销验证 | TODO |
| M7-12 | 三种操作模式验证 | TODO |
| M7-13 | 四种规则模式验证 | TODO |
| M7-14 | 游戏完成条件验证 | TODO |
| M7-15 | JCS + SHA-256 状态哈希 | TODO |
| M7-16 | BigInteger 精确评分算法 | TODO |
| M7-17 | 非法操作及边界检测 | TODO |
| M7-18 | 48种基础玩法 Golden Fixtures | TODO |
| M7-19 | 跨语言随机命令序列测试 | TODO |
| M7-20 | 协议历史版本兼容 | TODO |
| M7-21 | 大规模日志重放性能测试 | TODO |
| M7-22 | 验证资源消耗限制 | TODO |

**验收：** 48组合，TS=Kotlin=独立预期；边界取整、多候选、撤销、评分一致；非法命令拒绝；1000块/10000命令基准；不依赖Ktor/Exposed/Redis。


## M8 · 正式游戏会话、评分与累计积分

前置：M4、M5、M6、M7；交付：正式会话、日志上传、异步验证及原子结算。；门禁：G5；版本：v0.6.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M8-01 | 正式难度预设管理 | TODO |
| M8-02 | 游戏规则及评分策略版本 | TODO |
| M8-03 | 官方竞技配置管理 | TODO |
| M8-04 | REWARD 游戏会话 | TODO |
| M8-05 | RANKED 游戏会话 | TODO |
| M8-06 | CHALLENGE 游戏会话 | TODO |
| M8-07 | 开始、暂停、恢复及退出 | TODO |
| M8-08 | 服务端权威计时 | TODO |
| M8-09 | 挑战截止时间验证 | TODO |
| M8-10 | Heartbeat 会话检查 | TODO |
| M8-11 | IndexedDB 完整操作日志 | TODO |
| M8-12 | OperationSyncManager | TODO |
| M8-13 | 分批日志上传及幂等确认 | TODO |
| M8-14 | 正式成绩提交及冻结会话 | TODO |
| M8-15 | PostgreSQL Verification Jobs | TODO |
| M8-16 | 独立 Kotlin Verification Worker | TODO |
| M8-17 | 服务端权威评分 | TODO |
| M8-18 | 累计积分账户及流水 | TODO |
| M8-19 | 首次完成奖励资格 | TODO |
| M8-20 | 并发积分发放防护 | TODO |
| M8-21 | SettlementCoordinator 原子结算 | TODO |
| M8-22 | Transactional Outbox | TODO |
| M8-23 | 基础风险检测 | TODO |
| M8-24 | 前端异步成绩验证页面 | TODO |
| M8-25 | 用户正式游戏历史 | TODO |
| M8-26 | 积分流水及奖励状态页面 | TODO |
| M8-27 | 正式游戏端到端验收 | TODO |

**验收：** 正式配置不可篡改；重试不重复开始/结算；同图同预设不重复积分；合法重放及权威时间；本地图/游客不发奖；断网资格及审核规则锁定；任务故障可恢复。


## M9 · Redis 排行榜与官方挑战

前置：M8；交付：四榜四周期、挑战中心、成绩审核、积分冲正及重建。；门禁：G5；版本：v0.7.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M9-01 | Leaderboard Scope | TODO |
| M9-02 | 日、周、月、总榜周期计算 | TODO |
| M9-03 | PostgreSQL 排行榜投影 | TODO |
| M9-04 | 个人最佳成绩计算 | TODO |
| M9-05 | 周期积分聚合 | TODO |
| M9-06 | 固定宽度排名编码 | TODO |
| M9-07 | Redis ZSET + Hash | TODO |
| M9-08 | Lua 原子更新 | TODO |
| M9-09 | Scope Revision 同步 | TODO |
| M9-10 | Outbox 投影任务 | TODO |
| M9-11 | 四类排行榜查询 | TODO |
| M9-12 | 我的排名 | TODO |
| M9-13 | 附近排名 | TODO |
| M9-14 | 榜单版本化分页 | TODO |
| M9-15 | 官方挑战活动 | TODO |
| M9-16 | 挑战配置及参与资格 | TODO |
| M9-17 | 成绩审核及作废 | TODO |
| M9-18 | 积分冲正 | TODO |
| M9-19 | 排行榜重建 | TODO |
| M9-20 | Generation 原子切换 | TODO |
| M9-21 | 历史排行榜归档 | TODO |
| M9-22 | 玩家端排行榜页面 | TODO |
| M9-23 | 玩家端挑战中心 | TODO |
| M9-24 | 管理端赛事管理 | TODO |
| M9-25 | 管理端成绩审核 | TODO |
| M9-26 | 管理端积分及排行榜管理 | TODO |
| M9-27 | 排行榜可靠性及压力测试 | TODO |

**验收：** 每Scope个人最佳；稳定同分；休闲无竞技榜；重复事件无重复积分；跨周期；作废下一有效成绩；Redis全丢/并发重建；PG排序一致；禁止手改排名。


## M10 · 全平台功能集成及 UI/UX

前置：M4、M6、M8、M9；交付：全平台页面与真实业务闭环，Release Candidate。；门禁：G6；版本：v0.9.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M10-01 | 统一 Design Token | TODO |
| M10-02 | 公共 UI 组件完善 | TODO |
| M10-03 | Light / Dark / System 完整适配 | TODO |
| M10-04 | 玩家端导航及响应式布局 | TODO |
| M10-05 | 首页精选、快速开始及继续游戏 | TODO |
| M10-06 | 图库瀑布流及网格切换 | TODO |
| M10-07 | 游戏创建基础与高级配置 | TODO |
| M10-08 | 工作台工具栏与托盘交互完善 | TODO |
| M10-09 | 可拖动、缩放的原图参考窗口 | TODO |
| M10-10 | 游戏暂停及退出确认 | TODO |
| M10-11 | 本地和正式结算状态展示 | TODO |
| M10-12 | 我的拼图及本地存储管理 | TODO |
| M10-13 | 个人历史、积分及排行榜集成 | TODO |
| M10-14 | 管理后台统一布局 | TODO |
| M10-15 | 管理端权限菜单完善 | TODO |
| M10-16 | 所有页面 Loading、Empty、Error 状态 | TODO |
| M10-17 | 网络断开及恢复处理 | TODO |
| M10-18 | 游戏中途登录及退出处理 | TODO |
| M10-19 | 国际化基础设施及首版文案 | TODO |
| M10-20 | 键盘操作及基础无障碍支持 | TODO |
| M10-21 | 浏览器兼容性修复 | TODO |
| M10-22 | 全平台 E2E 测试 | TODO |
| M10-23 | Release Candidate 功能冻结 | TODO |

**验收：** 游客/回访/注册/竞技/挑战/图库管理员/赛事/审核/超管完整旅程；响应式与异常状态；无生产假数据；冻结功能范围。


## M11 · 性能、安全、部署与 V1.0 发布

前置：M10；交付：正式镜像、部署、监控、备份、验收报告及上线。；门禁：G6；版本：v1.0.0。

| 任务编号 | 开发任务 | 状态 |
|---|---|---|
| M11-01 | Puzzle Core 性能优化 | TODO |
| M11-02 | Phaser 视口裁剪及对象池优化 | TODO |
| M11-03 | GPU 纹理内存预算优化 | TODO |
| M11-04 | 移动端动态画质策略 | TODO |
| M11-05 | 1000块拼图真机测试 | TODO |
| M11-06 | 2000～5000块扩展能力测试 | TODO |
| M11-07 | 浏览器内存泄漏检查 | TODO |
| M11-08 | Kotlin Verifier 性能压测 | TODO |
| M11-09 | Ktor API 压力测试 | TODO |
| M11-10 | PostgreSQL 慢查询及索引优化 | TODO |
| M11-11 | Redis 容量及榜单压测 | TODO |
| M11-12 | OSS 批量处理性能测试 | TODO |
| M11-13 | 用户认证安全测试 | TODO |
| M11-14 | RBAC 越权测试 | TODO |
| M11-15 | 竞技协议及异常数据测试 | TODO |
| M11-16 | 图片上传安全测试 | TODO |
| M11-17 | 依赖漏洞与 Docker 镜像扫描 | TODO |
| M11-18 | Dockerfile 多阶段构建 | TODO |
| M11-19 | Docker Compose 生产部署 | TODO |
| M11-20 | Nginx、HTTPS 及域名配置 | TODO |
| M11-21 | Prometheus、Grafana 监控 | TODO |
| M11-22 | PostgreSQL 备份及 PITR 恢复演练 | TODO |
| M11-23 | CI/CD 发布及回滚演练 | TODO |
| M11-24 | 隐私政策、用户协议及图片授权检查 | TODO |
| M11-25 | V1.0 正式发布验收 | TODO |

**验收：** 真实设备1000块目标、2000/5000专项；API/Verifier/Redis/图片压测；安全及依赖扫描；生产Compose/TLS/监控；备份恢复及回滚演练；无P0。
