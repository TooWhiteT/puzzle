# M2 托盘 v2 Golden Fixtures

`golden.json` 来自 `../tools/core_v2_reference.py` 的人工2×2轨迹和Python标准库JSON/整数/hashlib，复用独立v1参考工具的固定几何。它不导入TS/Kotlin，不读取两端生成的报告，不用产品实现反推Expected。

默认 `python3 protocol/fixtures/tools/core_v2_reference.py` 只校验已提交预期；显式 `--write` 仅用于经审查的协议维护，禁止为修复某一端失败而自动重写。

15个检查点涵盖初态、7次正向事务、3次UNDO、1次NO_OP和3次拒绝；有11个不同的有效序号状态。验证非ID顺序托盘 `[3,1,4,2]`、取出后的吸附合并、合并组禁止返回、末尾追加、精确原顺序撤销、负坐标工作区扩展与恢复、完成冻结。配置/历史/状态使用v2域，定义继续使用v1域。

`bash scripts/check-core-fixtures.sh`：TS真实执行命令、比较完整快照及增量副本；Kotlin读取同一DTO并独立计算JCS/四域摘要及基础成员/进度；最后两端报告分别与独立Expected比较。产物为 `.cache/fixtures/{typescript-v2,kotlin-v2}.json`。v1预期及全部检查继续执行。

Kotlin当前不执行完整命令重放，不能据此判定正式成绩；M7再交付权威初态、几何、吸附/历史重放与随机日志验证。
