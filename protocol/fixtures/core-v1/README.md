# M1 基础 Golden Fixtures

`golden.json` 的几何标签、7 条有效命令及 8 个状态来自人工推导的 2×2 方块；Python 整数、标准 JSON 和 hashlib 提供独立取整、PRNG、JCS 子集及四域摘要。源为 `../tools/core_v1_reference.py`，不导入 TS/Kotlin、不读取两端报告来生成预期。

默认检查不可覆盖预期：`python3 protocol/fixtures/tools/core_v1_reference.py`。`--write` 只用于显式维护协议预期，必须审查语义变化，不可为修复某一端失败而自动重写 Golden。

根目录运行 `bash scripts/check-core-fixtures.sh`：

- TypeScript 实际执行移动/吸附/合并/UNDO/完成，逐个完整快照比较人工预期；读取并验证所有保留历史。
- Kotlin 读取相同配置、权威定义、命令 DTO 和快照，独立验证整数/PRNG/JCS/摘要/集合规范化及基础成员/进度约束。
- 两端报告分别与 Expected 比较，最后显式检查 `TS = Kotlin = Expected`。报告在 `.cache/fixtures/`，CI 保存为构建产物。

9 个正负整数取整向量、16 个 PRNG 连续输出及末态、12 个 JSON/JCS/Unicode/哈希用例（含重复键、丢精度小数、超安全整数、非法 JSON、孤立代理项），加上 8 个状态的 definition/config/history/state 域验证。Schema 检查另覆盖 10 个非法消息结构和 7 个 StatePatch。

M1 Kotlin **不执行命令或重放撤销链**，也不复制 SquareGenerator。M7 才实现权威初态、完整几何与重放、规则/评分和大规模跨语言随机日志；M1 兼容通过不能用作正式成绩判定。
