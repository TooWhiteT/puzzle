# Minimal Core Protocol Compatibility · M1/M2

纯Kotlin，不依赖Ktor、DB或Redis。当前提供精确整数JSON、xoshiro128**、JCS/SHA-256、v1/v2配置/定义/命令DTO/快照读取，以及基础成员与进度兼容；不执行几何生成、命令吸附、撤销链或正式重放/评分（M7）。

`CoreProtocol.command(value)`默认按v1处理；托盘DTO需显式传2。v2配置/快照标签严格配对，config/history/state使用v2哈希域，definition仍使用原v1定义。v1 Schema、规范和Golden保留，未知字段/混合版本拒绝。

仓库根目录 `bash scripts/check-core-fixtures.sh` 独立比较v1/v2的TS、Kotlin与Python Expected，保存四份报告；backend下 `./gradlew check test assemble --dependency-verification strict` 执行7项协议JUnit及既有Ktor回归。只对照两端相同不能替代独立预期，也不能用最小兼容通过判定正式成绩。
