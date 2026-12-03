# 算法规范范围

M0 只建立契约检查管线和 `bootstrap/health-response.v1`，未发布游戏协议。
M1参数已由用户确认，唯一基线为 [Game Core v1](game-core-v1.md)，涵盖坐标精度、完整覆盖/近似数量、工作区、排序、随机源、命令、快照和哈希/版本约定。
M1已交付v1 Schema与独立预期；M2新增用户确认的 [Game Core v2](game-core-v2.md)，只扩展原子托盘事务及其历史/补丁/摘要，保留v1。实际执行两版本三方Fixtures的证据见M1/M2验收报告。M7完成正式重放与正式评分验证。

M3 P1–P6已由用户全部确认，参数基线为 [Game Core v3](game-core-v3.md)。切割/摆放/规则/本地时间评分及兼容语义由该基线锁定；M3精确字段/生成表见线格式，Schema与Golden已配套，真实门禁见M3-VALIDATION。

- [Game Core v3 实施线格式](game-core-v3-wire.md)：M3精确字段、曲线控制点、模板、排序、RNG、状态及摘要；与确认基线配套。
