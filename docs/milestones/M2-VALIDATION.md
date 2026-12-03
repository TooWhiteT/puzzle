# M2 实现与验收记录

日期：2026-12-03（Asia/Shanghai）。当前状态：DONE；M2-01–20通过G2，本机及最终远程CI均已验收。前置M1/G1证据见M1-VALIDATION。用户逐项确认P1–P3后实施，参数来源为 [M2-PARAMETER-PROPOSAL](M2-PARAMETER-PROPOSAL.md)，没有替换Phaser4、React/TS或Kotlin/Ktor架构。

## 实际范围与任务证据

| 任务  | 实现                                                                        | 实际验证                                                                                    |
| ----- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| M2-01 | game-engine/GameController：单Game、lazy import、ResizeObserver、取消与销毁 | 生命周期单测；异步挂载前暂停/恢复、StrictMode、20次真实卸载重建，Canvas始终≤1，Core历史保留 |
| M2-02 | BootScene→PuzzleScene，异步surface中止/错误清理                             | 所有五浏览器配置真实启动、重新挂载                                                          |
| M2-03 | Blob输入、Worker解码/转移Bitmap、AbortSignal与主线程16块分片回退            | Worker、失败Worker、Canvas回退及离线交互                                                    |
| M2-04 | 由共享边构造Path2D裁剪；逻辑offset/frame独立于图像像素                      | 完成4块真实样图；合成器截图中窗口像素与源色对照                                             |
| M2-05 | 确定排序、不旋转MaxRects多页、预算拒绝                                      | 1000矩形多页无重叠/越界/遗漏，40组固定seed属性样本                                          |
| M2-06 | TextureAtlasManager共享页/Frame、CPU恢复、最后释放页                        | 真实注册和采样、Context Loss恢复、20次重建                                                  |
| M2-07 | 单块Image，裁剪padding与逻辑锚点                                            | 桌面/托盘取出、最终拼合像素                                                                 |
| M2-08 | 多块扁平Container，合并/拆分复用Image                                       | 拖动、吸附合并、UNDO、999块组基准                                                           |
| M2-09 | RenderRegistry管理ID、渲染副本、空间索引、可见性                            | 真实组/托盘对象数量和精确空洞命中；1000块诊断                                               |
| M2-10 | World/Tray/Overlay隔离，锚点缩放、平移、边界、fit/focus接口                 | Camera单测，五配置20次resize/orientation不重建、不改变Core                                  |
| M2-11 | DOM PointerRouter鼠标、触摸、pinch、取消与失焦                              | 原生鼠标/触摸tap；Chromium原生双指取消待提交拖动                                            |
| M2-12 | 空间哈希候选、成员多边形精确命中、z序                                       | 负坐标、边界、组空洞单测与L形组E2E                                                          |
| M2-13 | 拖动只改视图，释放一次MOVE/PLACE/RETURN                                     | 历史/sequence/attempts断言；取消、blur、第二指不提交                                        |
| M2-14 | StatePatch增量应用，断档全量resync                                          | Core副本逐条对照，Bridge断档/同步失败单测                                                   |
| M2-15 | 虚拟托盘/对象池/共享图集/跨区预览                                           | 实际1000托盘、滚动不改Core，池20（桌面）/7（移动模拟）                                      |
| M2-16 | Bridge独占Core，Zustand仅低频摘要/选择/阶段                                 | summary字段集合断言；无每帧全量React状态；dispose拒绝命令                                   |
| M2-17 | React工作台、目标/实际数预览、新局、撤销/返回/视图/帮助                     | React重渲染同Canvas/同revision；默认目标64实际60，1000实际1000                              |
| M2-18 | 权威先提交、120ms可取消反馈，完成冻结提示                                   | 完成后UNDO禁用/新命令拒绝、真实完成图像                                                     |
| M2-19 | Bitmap/Worker/BlobURL/监听器/纹理/Container资源所有权                       | 单测LIFO/幂等释放；20次重建、恢复后继续取放/撤销                                            |
| M2-20 | 实际1000块四场景×两视口，原始帧间隔与诊断                                   | 8×300样本；见下表及原始JSON                                                                 |

托盘核心前置随M2补齐：Core v2新命令、正逆tray增量、精确顺序UNDO、50条历史跨恢复、完成冻结；v1输入默认值和行为保留。无M3四种切割/完整操作规则/计时评分，亦无M4上传、存档、动态画质或M7权威重放。

## 本机真实命令与结果

环境：Apple M2 Pro / macOS Darwin24.6.0 arm64，Node24.11.1、pnpm9.5.0、Oracle JDK21.0.5、Gradle8.14.3。React19.3.1、Phaser4.2.1、TypeScript5.9.3，新增Zustand5.1.0，均精确锁定。浏览器由Playwright1.65.2管理。

```bash
# frontend
pnpm install --offline --frozen-lockfile
pnpm check
PLAYWRIGHT_BROWSERS_PATH="$PWD/../.cache/playwright" pnpm test:e2e
# 先build，再独立采样；不与其他构建/测试并行争抢CPU
PLAYWRIGHT_BROWSERS_PATH="$PWD/../.cache/playwright" node scripts/benchmark-game.mjs
# 也提供完整入口 pnpm benchmark:game（包含build）

# backend（本机Gradle缓存指定为仓库.cache/gradle）
./gradlew check test assemble --dependency-verification strict --no-daemon

# root
bash scripts/check-core-fixtures.sh
git diff --check
```

- frozen install成功；格式/ESLint（含Core/引擎/Bridge/Worker依赖边界）/严格自身类型检查全部成功；新包测试也独立tsc；Worker与DOM分别编译。
- Vitest：9文件、46项通过，其中Core39项（既有35+v2新增4）、Engine3、Worker2、Bridge1、M0回归1。v2新增测试覆盖原子取放/合并/顺序UNDO、非法/混合版本/篡改历史、完成冻结、60次交替取放后恢复并撤销保留50条。
- `pnpm protocol:check`：Spectral无warn/error；bootstrap及v1保留；v2的15快照检查点与10个原子StatePatch通过Schema，额外校验非法DTO、混合版本和v1拒绝新命令。
- `check-core-fixtures.sh`：Python独立核验已提交预期，TS真实执行并比较完整快照/增量副本，Kotlin独立计算摘要；v1和v2均明确 `TS = Kotlin = Expected`。Kotlin7项JUnit兼容测试及既有Ktor4项全部成功，无失败/skip；静态检查/打包及严格依赖验证成功。
- 浏览器完整矩阵：Chromium、Firefox、WebKit、Pixel7 Chromium模拟、iPhone13 WebKit模拟；105项中99 passed、6 skipped、0 failed，42.7s。6个受控skip是M0/M2两个主动GPU丢失测试各跳过非Chromium三配置；其余功能在全部五配置实际执行。双指CDP路径限Chromium，其余配置执行原生tap而不宣称双指覆盖。
- Web/admin真实生产构建成功；Phaser独立懒加载chunk仍有>500kB警告（约1.368MB minified /357kB gzip）。它不阻断构建，也不通过改警告阈值隐藏；后续按实际加载/设备表现再优化。

## Core v1/v2 三方范围

v1的规范、Schema及golden.json没有修改，原来的8状态、9整数、PRNG及12JSON/JCS/Unicode/哈希向量继续执行。v2的15检查点来自独立Python人工2×2轨迹，而非TS或Kotlin输出；四份两端报告写入.cache/fixtures并由CI保存。

v2仅扩展托盘事务与版本域：definition保持v1，config/history/state使用v2。混合标签拒绝，无静默迁移。Kotlin在M2仍是最小DTO/整数/JCS/哈希/基础成员进度兼容；不执行命令/吸附/撤销链，不能将通过结果称为正式成绩验证或完整反作弊。

## 1000块实际渲染基准

本机原始数据：[M2-rendering-benchmark-local.json](evidence/M2-rendering-benchmark-local.json)，采自首轮渲染提交5656fd6；最终生命周期修复另由CI重新独立采样，见下文。全量逐帧数据保留，未删除抖动样本。样例截图：[桌面完成图](evidence/M2-complete-desktop.png)、[移动视口完成图](evidence/M2-complete-mobile.png)。

Chromium159.0.8154.6，headless，实际WebGL后端为 **ANGLE / Vulkan SwiftShader（软件渲染）**，MAX_TEXTURE_SIZE8192；不能把它写成Apple硬件GPU成绩。桌面1440×1000 DPR1，Pixel7视口模拟（渲染DPR封顶1.5）使用同一软件渲染设备。每场景warmup1秒、至少300次真实Scene.update间隔，固定8:5定义25×40=1000块。分散/重叠/大组场景采样前断言1000张图像均可见；托盘场景世界Image=0且池<60。采样过程中权威状态必须逐字段不变。

| 视口     | 场景              | 均值FPS | 帧间隔P95 ms | 最大间隔ms | 初始化ms |
| -------- | ----------------- | ------: | -----------: | ---------: | -------: |
| 桌面     | 1000分散单块      |   58.91 |        17.40 |      69.70 |   584.27 |
| 桌面     | 1000重叠单块      |   59.30 |        17.60 |      53.40 |   555.73 |
| 桌面     | 999块组拖动+1单块 |   60.05 |        16.80 |      20.40 |   561.02 |
| 桌面     | 1000托盘滚动      |   60.00 |        17.50 |      17.90 |   532.55 |
| 移动模拟 | 1000分散单块      |   60.00 |        17.50 |      17.70 |   522.17 |
| 移动模拟 | 1000重叠单块      |   59.60 |        17.60 |      36.00 |   548.93 |
| 移动模拟 | 999块组拖动+1单块 |   60.02 |        17.50 |      36.30 |   538.01 |
| 移动模拟 | 1000托盘滚动      |   60.00 |        17.40 |      17.80 |   519.12 |

所有场景图集实际1页2048² /16MiB，低于96MiB预算；CPU页另有约16MiB，不包含原图、framebuffer与内部副本。1000托盘池峰值20/7；大组拖动时两组/1000Image，phase确为DRAGGING，预览没有调用Core。handler到下一次Scene.update的P95为桌面0.20ms（147样本）/移动模拟0.10ms（149样本，最大20.80ms），不等于输入到最终显示的延迟。

FPS按 `1000/原始间隔均值` 计算，P95按升序nearest-rank；这里是基准建立和实测，不将约59–60FPS改写成所有帧稳定60。手机真机、硬件GPU、30分钟内存/纹理趋势与M11完整性能门禁尚未验证，继续留在M4/M11。

## 最终提交的CI性能证据

最终实现 `9b26df118c9636ab37a40a5fc1bc9f1626b8bb5d`，CI CPU型号为AMD EPYC 9V74 80-Core Processor，Linux x64；WebGL为ANGLE/SwiftShader Subzero软件渲染。CPU型号不代表runner实际分配的核心数。与本机采用相同8场景及每场景300帧，实际GPU标识/浏览器/原始间隔保留在 [M2-rendering-benchmark-ci.json](evidence/M2-rendering-benchmark-ci.json)。

| CI视口   | 场景              | 均值FPS | 帧间隔P95 ms | 最大间隔ms |
| -------- | ----------------- | ------: | -----------: | ---------: |
| 桌面     | 1000分散单块      |   20.94 |        51.10 |      94.10 |
| 桌面     | 1000重叠单块      |   19.01 |        56.30 |     162.00 |
| 桌面     | 999块组拖动+1单块 |   22.40 |        48.90 |      86.50 |
| 桌面     | 1000托盘滚动      |   45.32 |        26.50 |      47.20 |
| 移动模拟 | 1000分散单块      |   46.35 |        25.00 |      42.70 |
| 移动模拟 | 1000重叠单块      |   40.60 |        26.80 |      49.90 |
| 移动模拟 | 999块组拖动+1单块 |   47.95 |        24.10 |      40.30 |
| 移动模拟 | 1000托盘滚动      |   60.00 |        17.00 |      22.00 |

CI桌面1000全可见约19–22FPS，低于候选60FPS目标；不能将本机约59–60FPS推断为所有环境达标。M2-20验收为建立并执行真实基准；硬件GPU、物理移动设备及M11性能目标尚未认证。保持已确认标准预算和Phaser选型，按M4/M11继续测量与优化，不通过隐藏拼块或降低样本数制造达标。

## 实际发现与修复

- 1000块初轮初始化过慢：逐块在2048²大页上自复制边缘会反复快照大页。改为复用小scratch tile裁剪/保护后一次blit，保留几何和采样保护；真实1000块托盘E2E约0.9–2.5s，单独初始化见表。
- 移动WebKit斜向取出曾被锁定为托盘滚动：指针离开托盘时转入拖动，保留按下时piece/anchor；五配置真实释放回归通过。
- 原生WebKit将鼠标坐标量化为CSS像素，阈值边缘的手势可能超出32LU；浏览器吸附测试改用邻组精确偏移，精确阈值仍由Core整数Fixture锁定，未放宽规则。
- 完成像素检查先做fullPage截图时发生视口/投影时序抖动：先等待两帧并验证真实Canvas合成器图像，随后保存全页截图；源窗口RGBA=[245,223,165,255]，容差4，未放宽断言。
- Phaser销毁在RAF休眠时会延迟；用公开step刷新销毁并释放context，20次重建保留同一Core历史。Bridge同步失败提示不会被成功逻辑提交的摘要覆盖。

- 收尾补齐异步挂载前pauseRendering的持久暂停标志；恢复GPU时保留渲染暂停、Context Lost期间resume不启用输入。五配置新增真实暂停/恢复用例，最终本机完整矩阵99 passed/6受控skip。

## 远程与遗留

最终实现 `9b26df118c9636ab37a40a5fc1bc9f1626b8bb5d` 的 [GitHub Actions 47005007483](https://github.com/TooWhiteT/puzzle/actions/runs/47005007483) 已完成且四作业全部success；其后的验收文档提交只更新状态/证据并使用[skip ci]，不改变代码或流水线。

| 作业           | 结果    | 证据                                                                                      |
| -------------- | ------- | ----------------------------------------------------------------------------------------- |
| frontend       | success | [实际运行](https://github.com/TooWhiteT/puzzle/actions/runs/47005007483/job/143907647239) |
| infrastructure | success | [实际运行](https://github.com/TooWhiteT/puzzle/actions/runs/47005007483/job/143907647542) |
| core-contract  | success | [实际运行](https://github.com/TooWhiteT/puzzle/actions/runs/47005007483/job/143907647562) |
| backend        | success | [实际运行](https://github.com/TooWhiteT/puzzle/actions/runs/47005007483/job/143907647681) |

frontend实际输出99 passed/6受控skip、0失败（3.4分钟），随后8场景基准成功；backend含严格构建和真实Netty HTTP烟测，infrastructure含真实PG/Redis/Mailpit。core-contract的四份artifact已下载重新逐字段比较，v1/v2均为TS=Kotlin=独立Expected。基准JSON同样从成功run下载；artifact ID、digest、源提交与四作业清单见 [M2-ci-evidence.json](evidence/M2-ci-evidence.json)。

没有已知P0阻断；CI软件渲染下的性能目标缺口已如实登记，不能据此宣称全设备性能通过。本阶段不交付本地图片导入/持久化、完整48组合、计时/评分/正式成绩；刷新演示会丢失本局，界面已明确提示。Phaser声明的两处上游错误仍以限定适配器skipLibCheck例外处理，详见ADR-005/006。

下一阶段为M3：先确认其余切割算法、四种初始摆放、三操作/四规则矩阵及吸附比例/辅助语义等高影响参数，再按M3-01开始；此任务没有提前开发M3。
