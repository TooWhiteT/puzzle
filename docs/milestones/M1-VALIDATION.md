# M1 真实验收记录

日期：2026-12-03（Asia/Shanghai）。状态：**DONE，G1 PASS**；M1-01–18 的本机及远程CI验收完成。未修改已确认的技术架构、P1–P9 或产品规则；M2–M11 未开始。

## 交付与逐项证据

| 任务  | 实际交付                                            | 验证证据                                                     |
| ----- | --------------------------------------------------- | ------------------------------------------------------------ |
| M1-01 | PuzzleConfig / PuzzleDefinition，生效字段和版本校验 | config/definition Schema，默认64、非法版本/旋转/模式拒绝     |
| M1-02 | 定点整数、BigInt 比值取整、共享矩形/线段模型        | 正负半值、极端尺寸、300组固定种子整数属性用例                |
| M1-03 | square-grid-v1，整图归一和确定网格                  | 固定比例/数量用例、50组随机几何完整覆盖/面积/边引用验证      |
| M1-04 | 全合法 R/C 有理数比较，公开目标与实际数             | 无误差门槛，1:1目标1000实际992；8:5目标/实际1000             |
| M1-05 | SharedEdge、反向边引用、AdjacencyGraph              | 双向邻接、内边两次且反向、外边一次、全图连通                 |
| M1-06 | 不可变状态 DTO，ACTIVE / COMPLETED，独立累计统计    | 状态不变量、NO_OP/非法不变、完成冻结                         |
| M1-07 | GroupRegistry、成员索引与外围邻接缓存               | 每块唯一归属、组连通、固定ID及随机命令序列                   |
| M1-08 | 单一 GroupOffset 和原图相对位置                     | 大组移动只改偏移，999块组逻辑基准                            |
| M1-09 | 显式初始 Workspace、25%扩展、最大8倍整组夹取        | 多轴扩展/边界/UNDO恢复，托盘世界坐标越界拒绝                 |
| M1-10 | 平方距离与全部确定性平局条件                        | 阈值包含、非邻接不吸附、共享边优先于大小、大小优先于ID       |
| M1-11 | 有序闭包合并，小到大/同大ID、无宽松连锁             | 同偏移连通闭包、较大组ID保留、1000块闭包基准                 |
| M1-12 | MOVE_GROUP / UNDO 原子事务                          | 移动+吸附+合并+扩展一次提交，失败原子、重入拒绝              |
| M1-13 | 50条增量正逆补丁，不存每步全量状态                  | 60次移动后恢复，连续50次UNDO回到第10步，计数不回退           |
| M1-14 | (N−G)/(N−1) 精确进度和自由完成                      | 分子/分母/基点，只有单一连通全组且托盘空才完成               |
| M1-15 | 严格JSON/JCS、四域SHA-256、快照恢复                 | 版本/哈希/成员/历史篡改拒绝、保留逆向链实际正向验证          |
| M1-16 | 强类型事件、StatePatch、revision连续性              | 渲染副本逐补丁等于权威状态；提交后事件、异常隔离、资源销毁   |
| M1-17 | 独立 Python oracle + 人工几何和命令预期             | 8完整状态、9整数取整、16 PRNG输出/末态、12 JSON/JCS/哈希用例 |
| M1-18 | 独立 Kotlin 最小协议模块及 CI 三方门禁              | 5项JUnit兼容测试，实际 `TS = Kotlin = Expected`；不含M7重放  |

主要代码：`frontend/packages/puzzle-core/src/`；测试：`test/foundations.test.ts`、`engine.test.ts`、`golden.test.ts`。Kotlin 模块位于 `backend/modules/puzzle-verifier-core`，运行依赖只有 Kotlin 标准库及 kotlinx.serialization，不依赖 Ktor / Exposed / Redis；没有复制生成器。

## 实际执行命令与结果

环境：macOS 15.8.1 / arm64 / Apple M2 Pro，Node24.11.1、pnpm9.5.0、Oracle JDK21.0.5、Gradle Wrapper8.14.3。项目缓存使用 `.cache/gradle` 和 `.cache/playwright`；CI 使用 JDK21 Temurin / Ubuntu24.04。新增依赖为纯 SHA-256 的 `@noble/hashes`2.4.0（Core）及 `fast-check`4.11.0（开发测试），均精确锁定。

| 命令                                                                         | 实际结果                                                                                                                   |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                                             | 成功，锁文件无漂移                                                                                                         |
| `pnpm check`                                                                 | Prettier / ESLint / TS通过；Vitest **36 passed**（Core35 + M0单测1）；Core与双端生产构建成功                               |
| `pnpm protocol:check`（包含在check）                                         | Spectral无warn及以上；bootstrap4用例；Core10个非法Schema用例、8个Golden快照、7个StatePatch；TS等于独立预期                 |
| `./gradlew check test assemble --dependency-verification strict --no-daemon` | **BUILD SUCCESSFUL**；ktlint / Detekt / 编译 / Jar及既有分发通过；新增JUnit5/5通过，既有Ktor4项缓存命中                    |
| `bash scripts/check-core-fixtures.sh`                                        | 独立Python检查、TS实际轨迹、Kotlin协议报告全部成功，最终显式 `TS = Kotlin = Expected`                                      |
| `pnpm test:e2e`                                                              | **32 passed / 3 skipped / 0 failed**，Chromium/Firefox/WebKit及移动视口模拟；保留M0对非Chromium context-loss扩展的受控跳过 |
| `pnpm --filter @puzzle/puzzle-core benchmark`                                | 实际1000块，25×40网格；真实计时与硬件信息，原始结果见下                                                                    |
| `git diff --check`                                                           | 成功                                                                                                                       |

本机 Gradle 先显式 `resolveAndLockAll --write-locks --write-verification-metadata sha256` 锁定新模块的编译、JUnit及静态检查配置；最终验收未使用更新锁参数。新增库已被既有校验文件覆盖，未关闭严格校验。浏览器回归使用项目既有 Playwright 流水线和缓存引擎，不新增产品页面或M2交互。

远程 CI：首轮 [46923979456](https://github.com/TooWhiteT/puzzle/actions/runs/46923979456)，提交 `1f901b2efeebfb371d42e1b4a9c5274578d9b5bd`。backend / core-contract / infrastructure 成功；frontend 的50组几何属性测试在共享CI主机耗时9.359s，超过默认5s，未出现断言不一致。已只为该批量用例设置30s预算，保留固定种子、50组样本和全部断言；逻辑基准预算未改变。修复后的验收结果如下。

最终远程 CI：[46924615980](https://github.com/TooWhiteT/puzzle/actions/runs/46924615980)，验收实现提交 `43cfc1e07c868b7903208e7c5c0cd340fbc5e8ff`。frontend / backend / infrastructure / core-contract **四作业全部success**，包含冻结依赖、完整构建/测试、浏览器回归、真实Netty健康HTTP、Compose及三方Fixtures。G1通过，M1-01–18=DONE，无M1阻断项。最终状态文档提交仅引用该已通过CI的实现提交，以[skip ci]避免重复运行，不改变已验收代码。

## 实际1000块逻辑基准

脚本 `frontend/packages/puzzle-core/bench/core-benchmark.mjs` 在核心外注入 Node performance；每项预热10次，构造/准备与清理不计入操作耗时。生成包含选择网格、几何及定义摘要；移动/UNDO/释放包括完整核心命令及补丁/事件创建。没有渲染、图片处理、HTTP或Kotlin重放计时。

[独立采样原始JSON](evidence/M1-core-benchmark.json)：Apple M2 Pro / Node24.11.1，停止浏览器和Gradle验收进程后单独运行。

| 操作                     | 样本 | P50 ms | P95 ms | 最大 ms |
| ------------------------ | ---: | -----: | -----: | ------: |
| 移动999块组（总1000块）  | 1000 |  0.037 |  0.047 |   0.969 |
| 生成实际1000块           |   50 | 22.604 | 24.265 |  25.466 |
| 移动单块（1000独立组）   | 1000 |  0.050 |  0.058 |   0.799 |
| UNDO（1000组）           |  300 |  1.623 |  2.683 |   4.045 |
| 释放+吸附+双组合并       |  300 |  0.059 |  0.084 |   1.221 |
| 一次同偏移闭包合并1000块 |   30 |  1.822 |  2.643 |   3.384 |

所有时间均为核心逻辑采样，未把目标1000、实际992作为1000块证据。并发负载采样也保留：此前与浏览器/Gradle并行采样的原始结果保留在 [并发采样](evidence/M1-core-benchmark-concurrent.json)，其1000块闭包P95为7.727ms，说明系统负载会造成抖动，不能据此声称所有设备达到固定时延。

初版闭包逐次重建已合并块的缓存，1000块P95约111ms。已改为先按既定邻接/ID顺序解析闭包，精确模拟每次小到大合并的代表ID，再一次提交成员、外围缓存和正逆补丁；独立Golden及状态测试全部通过。

## 修复与限制

- 首轮极窄图测试使用了超出该图合法工作区的通用初始偏移；生成器本身完整覆盖，测试改为显式合法布局。当前拒绝非法世界坐标，包括托盘元数据。
- 修复类型专用导入、测试中的稀疏数组构造和 Kotlin 格式/函数长度检查失败；最终执行真实门禁通过，未关闭 lint/Detekt。
- Phaser POC 保留既有较大动态chunk提示；M1未引入新的浏览器规则或调整生产打包阈值。
- 本次只有 **M1 逻辑与最小协议**。Kotlin不校验权威初态、不运行SnapResolver/命令/撤销重放；摘要不是签名或成绩证明。完整规则/评分/服务端验证由M3/M7实现。
- M2的托盘命令/Phaser桥接、M3的其他切割和四种摆放、M4的IndexedDB/本地图片存档均未提前实现。初始偏移、吸附距离和工作区由调用者显式提供。
- 浏览器32项仍是M0兼容性回归，不是拼图操作E2E或移动真机1000块性能验收。M1逻辑采样只代表该主机及负载。

## 下一阶段

G1通过后从 M2-01 开始。优先建立 GameController 生命周期与Scene，再实现渲染注册表、拖动预览/释放命令、StatePatch增量应用和GameBridge；按M2门禁补齐托盘核心取放命令，遵守版本升级约定、保留v1兼容Fixtures并同步Schema。M2的相机和每帧渲染状态不进入Core哈希，React只接收低频汇总。M3前仍需确认完整规则比例、辅助矩阵与评分参数。
