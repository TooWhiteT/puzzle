# 开发进度

更新日期：2026-12-03（Asia/Shanghai）。M0–M3共71项DONE，功能G0/G1/G2及真实CI验收通过；M4–M11共199项TODO。1000块候选性能目标尚未认证，详见M3-VALIDATION。

| 里程碑 | 任务数 | 状态 | 验收记录                                                                                                        |
| ------ | -----: | ---- | --------------------------------------------------------------------------------------------------------------- |
| M0     |     13 | DONE | 本机及远程 CI 三作业成功；32 项浏览器通过、3 项受控跳过；证据见 M0-VALIDATION                                   |
| M1     |     18 | DONE | 本机及远程CI四作业成功；Core35项/跨语言Fixtures/实际1000块逻辑基准；见M1-VALIDATION                             |
| M2     |     20 | DONE | 本机与最终CI四作业成功；46单测/99浏览器通过及6受控skip、v1/v2三方Fixtures、1000块双环境基准；见M2-VALIDATION    |
| M3     |     20 | DONE | 119前端测试/152浏览器通过及13受控skip，48组合、8几何/785快照/80评分三方一致，本机/CI1000块实测；见M3-VALIDATION |
| M4     |     23 | TODO | 未执行                                                                                                          |
| M5     |     26 | TODO | 未执行                                                                                                          |
| M6     |     26 | TODO | 未执行                                                                                                          |
| M7     |     22 | TODO | 未执行                                                                                                          |
| M8     |     27 | TODO | 未执行                                                                                                          |
| M9     |     27 | TODO | 未执行                                                                                                          |
| M10    |     23 | TODO | 未执行                                                                                                          |
| M11    |     25 | TODO | 未执行                                                                                                          |

状态：TODO / IN_PROGRESS / BLOCKED / REVIEW / TESTING / DONE / DEFERRED。任务级状态维护在 TASKS.md。

每次更新记录任务编号、变更、执行命令、实际结果、阻塞及后续事项。

## 2026-12-02 · M0 初始化

- 完整读取根与模块 AGENTS、README、全部原始设计文档。初始目录只有文档，无 Git 或业务代码；已初始化 main 并连接用户指定的空远程 `https://github.com/TooWhiteT/puzzle.git`。
- M0-01–10、12–13：完成双端独立 Vite/React/TS、Ktor Netty 健康检查、Gradle 多模块及 Convention Plugin、依赖锁和校验、静态检查、bootstrap 协议、开发 Compose 与 Phaser/Worker POC。
- 实际成功命令：`pnpm install --frozen-lockfile`、`pnpm check`、`pnpm test:e2e`、`./gradlew check test assemble --dependency-verification strict`、真实 Ktor HTTP GET、`bash scripts/check-infra.sh`。
- 结果：Vitest 1/1、JUnit 4/4、Spectral/Ajv + 4 个独立健康用例；浏览器 32 passed/3 skipped/0 failed，三个真实依赖容器 Healthy。详细环境、命令、初轮失败及修复见 [M0-VALIDATION](M0-VALIDATION.md)。
- M0-11=DONE：[GitHub Actions 46895189932](https://github.com/TooWhiteT/puzzle/actions/runs/46895189932)，实现提交 `b8cdac5d0eb0796ae0d78478e9f7bf2c938a0d1e`，frontend/backend/infrastructure 三作业全部成功，包含完整测试、真实 HTTP/Compose 和缓存收尾。此前安装耗时、Firefox 会话目录用户和 pnpm 缓存路径问题已修复并记录。
- 未变更 D01–D12 或游戏规则。工程落地及 Phaser 类型声明例外见 ADR-005；M1–M11 未提前开始。
- 本机临时 Vite/Netty/浏览器验收进程已停止，开发 Compose 保留运行；启动命令见 README。验收状态文档提交绑定上述已通过 CI 的实现提交，未改变实现或流水线。
- 后续：下一阶段先确认 M1 必需确定性参数，再从 M1-01 实施；本任务未提前开始 M1。

## 2026-12-02 · M1 参数确认

- 用户修订P3：块数无需精准贴合目标，完整分割原图优先；P4无异议，其余项目全部同意。
- 已锁定 [Game Core v1](../../protocol/specifications/game-core-v1.md)：坐标/取整、数量范围、完整覆盖及近似网格、工作区、吸附/合并顺序、随机、ID/序列/快照、规范化/哈希与版本。
- 已同步DECISIONS、核心/Verifier架构、游戏规则、M1验收要求和共享规范入口；移除已废弃的数量误差筛选与格形硬门槛。完整规则比例、评分和后续业务仍按原里程碑确认。
- 本次为参数与设计文档落盘，M1产品代码、Schema/Golden Fixtures和编译/跨语言验收尚未交付，18项任务仍为TODO。后续从M1-01按基线实施。

## 2026-12-03 · M1 实现与本机验收

- M1-01–05：按已确认基线实现配置/定义、定点整数、完整方块网格、近似数量选择、共享边与双向邻接；不恢复数量误差或格形硬门槛。
- M1-06–16：实现纯TS组/偏移/工作区、确定性吸附和有序闭包合并、原子MOVE_GROUP/UNDO、50步增量历史、精确进度/完成冻结、严格JSON与快照恢复、类型事件/StatePatch。保留托盘顺序和单块约束，未实现M2取放命令。
- M1-17–18：人工推导2×2轨迹及独立Python预期，Kotlin最小整数/PRNG/JCS/字段/摘要/进度兼容。根目录 `bash scripts/check-core-fixtures.sh` 实际得到 `TS = Kotlin = Expected`；Kotlin不复制生成器、不执行M7完整命令重放。
- 实际命令成功：`pnpm install --frozen-lockfile`、`pnpm check`（Vitest36 passed，Core35）、`./gradlew check test assemble --dependency-verification strict --no-daemon`（新增JUnit5/5及既有Ktor回归）、共享Fixtures门禁、`pnpm test:e2e`（32 passed/3既有受控skip/0 failed）。
- 实际1000块（8:5、25×40）独立逻辑基准：999块组移动P95 0.047ms，1000组单块移动0.058ms，释放+双组合并0.084ms，全1000块同偏移闭包2.643ms，UNDO2.683ms，生成24.265ms。硬件、样本数、原始JSON及并发负载抖动见 [M1-VALIDATION](M1-VALIDATION.md)。不代表渲染/移动真机成绩。
- 首轮远程CI的几何属性批量测试超过默认5s（9.359s）；仅给该50组测试设30s预算，未降低样本或断言。本机重新 `pnpm check` 成功；修复提交 `43cfc1e07c868b7903208e7c5c0cd340fbc5e8ff` 的 [GitHub Actions 46924615980](https://github.com/TooWhiteT/puzzle/actions/runs/46924615980) 四作业全部成功（frontend/backend/infrastructure/core-contract），G1通过，M1-01–18=DONE。M2–M11保持TODO，无核心技术替换或规则修改。
- 本次最终验收文档提交仅同步上述已通过CI实现的状态与证据，使用[skip ci]避免重复流水线；不改变产品代码或检查配置。

## 2026-12-03 · M2 实现与本机验收

- 用户逐项确认P1–P3；先补齐Core v2托盘事务/正逆有序tray/摘要域，并同步Kotlin最小协议、v2 Schema及独立Python Golden，v1预期不变。跨语言实际执行两个版本 `TS = Kotlin = Expected`；没有提前实现M7重放。
- 按M2-01–19接入GameController/Scenes、Worker/MaxRects/动态裁剪、共享图集与恢复、Image/扁平组/Registry、三Camera、空间哈希与成员精确命中、单次release命令、虚拟托盘、Bridge/Zustand摘要和React工作台、可取消动画及资源销毁。
- 实际命令：frozen install、`pnpm check`成功（46测试/两个生产构建/Schema），严格Gradle check/test/assemble成功（Verifier7+既有Ktor4），完整E2E 99 passed/6受控skip/0 failed；收尾移动布局/回退复验6/6。Scope与逐任务映射见 [M2-VALIDATION](M2-VALIDATION.md)。
- M2-20：实际25×40=1000块，分散/重叠/999块组拖动/托盘×桌面/移动模拟，8×300真实帧间隔。SwiftShader软件渲染平均58.91–60.05FPS，P95 16.8–17.6ms，图集1页16MiB、托盘池20/7。原始数据已提交；不冒充硬件GPU、手机真机、最终显示延迟或M11长期内存验收。
- 最终实现 `9b26df118c9636ab37a40a5fc1bc9f1626b8bb5d` 的 [GitHub Actions 47005007483](https://github.com/TooWhiteT/puzzle/actions/runs/47005007483) 四作业全部成功；远程浏览器99 passed/6受控skip（3.4分钟）。已下载四份TS/Kotlin报告并与v1/v2独立Expected逐字段相等，原始benchmark和artifact清单已提交。M2-01–20=DONE、G2通过，累计51 DONE/219 TODO。
- CI软件渲染基准平均19.01–60.00FPS，桌面1000全可见场景19–22FPS，未达到候选60FPS目标；本机软件环境约59–60FPS。两套原始样本并列记录，不以本机数据替代CI或物理设备验收。M4/M11仍需硬件GPU/真机/长期内存验证。
- M3–M11未开始，核心架构未替换；已知Phaser大chunk/限定声明例外、刷新不保存等范围限制见验收报告。最终验收文档提交仅更新状态和已验证证据，使用[skip ci]，不改变实现/流水线。

## 2026-12-03 · M3 参数讨论

- 按用户请求核对M3任务、游戏规则、Core/Verifier、UI_UX及v1/v2真实边界，新增 [M3-PARAMETER-PROPOSAL](M3-PARAMETER-PROPOSAL.md)。本次讨论时P1–P6均待确认，随后已完整确认，见下节；本次讨论未升级协议实现。
- 本轮仅准备切割/摆放/规则矩阵及其必需计时评分/版本配套的建议，未改产品代码。M3-01–20全部保持TODO，累计51 DONE/219 TODO。

## 2026-12-03 · M3 参数确认

- 用户明确回复“P1-P6全部同意”，按原建议完整确认；[确认记录](M3-PARAMETER-PROPOSAL.md)标记CONFIRMED，唯一参数基线为 [Game Core v3](../../protocol/specifications/game-core-v3.md)。
- 已同步DECISIONS、游戏规则、Core/Verifier设计、根AGENTS/README、协议入口与M3验收引用；旧v1/v2规范/Schema/Golden不变。
- 本次仅冻结参数与设计，没有新增产品代码、v3 Schema或Golden，未执行M3构建/测试。M3-01–20全部TODO，累计51 DONE/219 TODO；后续正式开始M3时从M3-01按基线实施。
- 文档格式、git diff检查、相对链接、吸附/评分数值例及270项任务状态检查通过；已确认参数与原建议一致，v1/v2规范/Schema/Golden未修改。

## 2026-12-03 · M3 正式实施

- 用户授权正式开始M3；已复核参数、设计与验收，先从M3-01实现新几何/版本边界，再按任务顺序推进。任务未经验收不标DONE，M4–M11保持TODO。

- M3-01–19已按编号落地切割、几何、摆放、模式/规则、辅助工具及状态机；进入M3-20整体TESTING，任务暂不标DONE。当前前端113测试通过，新增Bridge/时钟4测试通过；Chromium48组合完成操作通过；TS/Kotlin768快照和80评分向量与Python独立预期一致。后续继续补验边界、全浏览器、1000块基准及真实CI。

- 最终本机119项Vitest、152浏览器通过/13受控skip（含真实48组合）、完整后端check/test/assemble通过。独立Fixtures扩展至8几何/785快照/80评分；v1/v2未修改。纯逻辑1000块四切割生成P50约25/340/480/1177ms；M3桌面软件渲染38–46FPS、移动模拟约60FPS，明确未认证PC60FPS或真机目标。原始报告见M3-VALIDATION，远程CI未完成前仍TESTING。

## 2026-12-03 · M3 最终验收

- 实现提交 `c636b04eb1ef3c906a050df9399631dac0ae7456` 的 [GitHub Actions 47030127765](https://github.com/TooWhiteT/puzzle/actions/runs/47030127765) 四作业全部成功（frontend/backend/infrastructure/core-contract），包括真实Netty健康探测与Compose。远程119项前端测试、152浏览器通过/13受控skip；Chromium原生48组合，其他四配置执行各切割及规则代表场景。
- 已下载六份CI Fixtures报告，v1/v2/v3均逐字段等于独立Expected；8个几何（含T4/T6/T7、正向凹凸/高位双镜像）、785个v3快照、80评分向量。下载制品SHA-256与GitHub元数据一致，清单及原始基准见M3-ci-evidence及M3-VALIDATION。
- 实际1000块：本机生成P50约25/340/480/1177ms，CI约33/447/549/1222ms；每种四切割×两视口均1000可见纹理、300真实帧、16MiB图集。软件渲染本机桌面38–46FPS/移动模拟约60FPS；CI桌面10–14FPS/移动模拟23–31FPS。候选60FPS/移动最低30FPS并未全部达到，不宣称性能或真机通过，交由M4/M11继续剖析与实机验证；M3功能及基准建立/执行门禁通过。
- M3-01–20=DONE，累计71 DONE/199 TODO；M4–M11未开发。架构及已确认产品参数未更换。最终文档/证据提交使用[skip ci]，不修改已验收实现和流水线，绑定上述实际成功SHA。
