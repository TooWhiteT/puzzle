# Kotlin Puzzle Verifier 与正式结算

M1 已建立 `backend/modules/puzzle-verifier-core` 最小纯 Kotlin 模块：严格整数JSON、版本/字段读取、PRNG、JCS/四域摘要、基础成员/进度与独立Fixtures。它不执行生成器、权威初态、几何发布验证、吸附或命令/撤销重放；下述完整Verifier仍属于M7。M1的 `CoreProtocol.snapshot` 兼容通过不能作为正式成绩证明，实际范围见 [M1验收](../milestones/M1-VALIDATION.md)。

M2同步增加Core v2 DTO、必填有序tray增量、配置/快照标签及v2摘要域；不可变definition继续v1，旧协议全部保留。`CoreProtocol.command(value, protocol=1)`默认仍拒绝新托盘命令，显式2才读取。v1/v2独立Fixtures都执行TS=Kotlin=Expected，M2增加2项JUnit兼容测试；这些仍不执行完整权威重放，范围见M2-VALIDATION。

M3已确认 [Core v3参数基线](../../protocol/specifications/game-core-v3.md)：已配套读取新通用定义/规则/时间字段，验证新域摘要和精确本地评分算术，并保留v1/v2独立Fixtures。CoreProtocolV3/GeometryV2执行最小DTO/几何面积/摘要/进度与评分兼容；不复制生成器，完整重放继续属于M7。

## 独立验证核心

`puzzle-verifier-core` 纯 Kotlin：model/protocol/geometry/topology/state/command/replay/snap/group/tray/workspace/history/rules/progress/scoring/hashing/validation。`puzzle-verifier` 外层负责日志读取、任务及风险。Kotlin 不重复四种几何生成器、不加载图片/GPU；从权威定义重放。官方定义由可信 TS Definition Builder 生成、几何发布检查后写入 PostgreSQL。发布检查复杂几何，验证前检查结构、哈希、拓扑、初始独立组/托盘/坐标。200 图×7 预设×4 策略×1 种子=5600 定义候选；按需生成与热门预生成，复用几何而非为所有规则重复创建。

## 确定性协议

固定整数、种子算法及排序，不依赖HashMap/Map/Set默认顺序。M1基础约定已确认，见 [Game Core v1](../../protocol/specifications/game-core-v1.md)。最大坐标±2^24定点单位，dx最大2^25，距离平方和最大2^51，处于JS安全整数范围；其它乘积/加法另校验。配置保存显式定点整数吸附距离，避免两端浮点sqrt差异。M1覆盖基础组ID、合并次序、随机种子、工作区、无效/无操作、撤销与序列化约定；整理随机源和评分等完整业务语义在对应阶段补充并版本化。

```kotlin
interface PuzzleVerifier {
    fun verify(input: VerificationInput): VerificationResult
}
```

VerificationInput 含定义、初始状态、rule/scoring policy、按序 operations、期望最终哈希、外部可信 timing；Success 返回 hash/statistics/completed/score；Rejected 返回原因和失败序号。每局独立可变状态，不共享 GroupRegistry/History。逐条校验命令并执行、更新历史统计、验证不变量；非法操作立即拒绝。最终判断完成、计算哈希、权威评分。命令只为意图，不允许客户端直接 SET_SCORE、MERGE、SET_PROGRESS。

状态不变量：碎片数恒定、每块唯一归属、membership/groups 一致、组内连通且 offset 统一、托盘仅未锁定单块、合法锁定与边界、50 步上限、进度与状态一致。固定/混合全部上板才完成，自由全部一个组且托盘空；撤销不重新吸附，不回退时间/累计统计，终态禁止。生产用增量检查+最终全量检查，测试逐步检查。

## 哈希规范（M1基础已确认）

RFC 8785 JCS + SHA-256。规范化对象属性，数组顺序由项目规范：组按 ID，成员按 Piece ID，无序边固定排序，托盘和撤销保留真实顺序。大整数以字符串；明确 UTF-8、域分隔与版本，哈希不包含自身。definitionHash/configHash/initialStateHash/chunkHash/historyHash/finalStateHash 分域。核心哈希含配置/规则、操作序号、组/成员/offset/锁定、托盘、工作区、撤销栈摘要、随机状态；排除 Camera、DPR、纹理、动画、系统时间。协议必须说明派生缓存是否排除，并由两端一致重建。哈希不是防伪签名。

M1先落实definition/config/history/state四个基础域及基线字段范围；initialState/chunk/finalState等正式日志扩展随M7/M8定版，新增内容不得静默改变M1的v1摘要行为。M1最小Kotlin协议兼容不等于完整Verifier已经实现。

## 服务端计时与资格

普通有效时长为服务端确认的 START/RESUME 至 PAUSE/FINISH 区间之和；时间事件绑定日志序号，暂停期禁止正式操作。挑战 deadline=startedAt+timeLimit，后台/退出/断网连续倒计时；完整 finish 的服务端受理时间判定，验证完成时间无关。候选 heartbeat=15s，45s 异常阈值。客户端时钟只参考。初始化资源完成才 start，不能重试重置截止。

断网政策待定：LOCAL 继续；REWARD 若重放合法但时间不可信，候选仅评估首次积分资格；RANKED 若无法证明可信时间不入公共榜；CHALLENGE 截止继续。服务端无法仅凭暂停事件、心跳或日志证明用户真实操作时长；允许继续本地游戏，不保证正式资格。

## 精确评分

Kt=0.7+0.6×Tref/(Tref+T)=(13Tref+7T)/(10(Tref+T))。系数万分比整数 c,r；B=N×basePerPiece。分子 B×c×r×(13Tref+7T)，分母 10000²×10×(Tref+T)。非负 HALF_UP = floor((2num+den)/(2den))；Kotlin BigInteger 与 TS BigInt 精确中间值，最后检查 Long 范围。M3本地系数和Tref=max(60,6N)秒已确认，运算统一毫秒单位，最后一次HALF_UP；正式参数仍需M8确认。保存参考时间、策略版本、实际时长、评分依据，未来校准须升版。撤销/允许辅助不扣分。

## 反作弊边界与审核

| 层     | 处理                                                   |
| ------ | ------------------------------------------------------ |
| 协议   | 认证、会话归属、版本、序列、哈希、幂等、大小上限       |
| 确定性 | 合法位置、真实邻接、分组、撤销、完成、服务端评分       |
| 风险   | 异常速度、频率、相似行为、批量账户、计时异常；人工复核 |

非法操作/定义/哈希/超时直接拒绝；速度异常等信号仅标记，不把高水平玩家自动定性。浏览器拥有几何定义，合法操作可被自动化伪造，重放不能证明真人。验证状态 PENDING/VERIFYING/VERIFIED/REJECTED，与审核/结算状态 REVIEW_REQUIRED/APPROVED/INVALIDATED 分离；无风险通过后自动 APPROVED，风险待审，审核通过才发积分/榜单；已生效作废进行冲正与重算。数据库/API 最终枚举在 M8 对齐，避免把 VERIFIED 与 APPROVED 混用。

## 异步执行与验收

Finish 事务冻结日志并建 verification_job。Worker 领取租约，流式读取批次，在事务外 CPU 线程池重放，短事务用执行版本防旧任务写入。资源预算限制命令数、解压大小、CPU 超时、并发；基础设施异常可重试。结算唯一 session_id，首次奖励唯一用户/图/预设，流水/余额/Outbox 同事务。候选 Worker 2–4 并发。

Golden Fixtures：48 组合（4×3×4），再覆盖边界、负数、排序、历史耗尽、随机命令、非法输入及独立预期；A=B=Expected，而非仅两端相同。Vitest/fast-check + JUnit/Kotest。protocol/generator/rule/scoring/hash/verifier 版本独立；保留复核所需实现和日志归档。纯引擎候选 P95：100块/1000命令<100ms，500块/3000<300ms，1000块/10000≤1s；5000块专项。上述完整M7重放及性能尚未实施；M1已通过最小协议兼容，不把其结果宣称为这些重放指标的实测。
