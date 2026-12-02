# ADR-004 · 跨语言确定性

状态：核心方向已确认；实现参数见 DECISIONS。

纯TS Core与纯Kotlin Verifier，权威定义、共享命令和Golden Fixtures。2026-12-02用户已确认M1参数，具体精度/哈希/算法版本见 [Game Core v1](../../protocol/specifications/game-core-v1.md) 与DECISIONS；M7正式重放扩展仍须版本化定版。

后果：变更需明确记录原因、影响与验证结果，禁止未经确认替换核心方向。
