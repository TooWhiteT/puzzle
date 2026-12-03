# 算法规范范围

M0 只建立契约检查管线和 `bootstrap/health-response.v1`，未发布游戏协议。
M1参数已由用户确认，唯一基线为 [Game Core v1](game-core-v1.md)，涵盖坐标精度、完整覆盖/近似数量、工作区、排序、随机源、命令、快照和哈希/版本约定。
M1已交付v1 Schema与独立预期；M2新增用户确认的 [Game Core v2](game-core-v2.md)，只扩展原子托盘事务及其历史/补丁/摘要，保留v1。实际执行两版本三方Fixtures的证据见M1/M2验收报告。M7完成正式重放与正式评分验证。

M3 P1–P6已由用户全部确认，参数基线为 [Game Core v3](game-core-v3.md)。仅冻结切割/摆放/规则/本地时间评分及版本兼容语义；v3具体字段、Schema、Golden与实现仍由M3交付，不能把参数确认视为三方Fixtures已通过。
