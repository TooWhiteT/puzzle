# ADR-007 · M3 v3玩法与通用几何实现

日期：2026-12-03（Asia/Shanghai）。状态：Accepted；依据用户完整确认P1–P6，不替换架构。

M2只支持v2自由方块和托盘；M3需要曲线/有理面积、锁定、四规则、初始摆放及显式时钟。将新协议作为Core v3独立入口，通用definition单独升v2，方块继续使用definition v1。旧reader/hash/Schema/Golden保持兼容并持续执行。

玩家端与四个游戏私有包标记0.3.0，不改变已冻结的协议/生成器版本。实现采用同一个纯TS包内的v3模块，Phaser/GameBridge继续传命令和补丁。时钟由浏览器适配器提供，Zustand只保存低频摘要。时钟补丁不含几何，不能中断拖动。Kotlin同一独立Verifier模块新增严格DTO/精确面积与评分，完整权威重放仍是M7。

资源预算、Phaser4.2.1、React/TS与Kotlin/Ktor及既有Gradle工具链不变；没有Node后端和新第三方运行时依赖。game-worker现有模块增加切割Worker，失败在开始前回退主线程。图集与命中均消费相同共享曲线定义。

精确控制点/模板、ID/舍入、初态RNG消费、状态/补丁及摘要范围见 [线格式](../../protocol/specifications/game-core-v3-wire.md)。参数基线见 [已确认规范](../../protocol/specifications/game-core-v3.md)。M3本地评分不授予积分、不作正式成绩。

验证要求：保留v1/v2，48组合、独立三方Fixtures、浏览器输入/状态机、实际1000块生成/渲染；最终证据与环境限制见M3-VALIDATION。动态画质、持久化、真机性能及M7完整Verifier不在本ADR交付范围。
