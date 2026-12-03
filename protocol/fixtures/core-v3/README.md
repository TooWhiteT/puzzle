# Core v3 independent fixtures

`golden.json`由`../tools/core_v3_reference.py`使用Python整数/Fraction/hashlib独立构造；不读取TS/Kotlin结果。

- 四种切割的手工网格/曲线表、T4/T6/T7、正向凹凸/高位种子双镜像及精确半平面几何，比较完整定义与摘要。
- 4×3×4=48组合，每组16个检查点：原子托盘/吸附/锁定/合并、UNDO、辅助允许/拒绝、普通暂停/挑战连续时间、完成冻结。
- 4个附加轨迹：整理及RNG撤销、精确截止、暂停后截止、逾期释放。合计785个快照检查点。
- 80个精确评分向量，含500片Voronoi专家2400秒=10075，及0/1ms、参考时间与长期时间。

根目录运行`bash scripts/check-core-fixtures.sh`，保留v1/v2并强制TS=Kotlin=Expected。正常检查只验证已有预期；`python3 protocol/fixtures/tools/core_v3_reference.py --write`仅供明确修改生成表/协议后的独立预期评审，不能从一端输出更新。

TS执行真实命令并验证补丁副本及完整快照；Kotlin读取新DTO、验证精确面积/摘要/成员/锁定/生命周期、计算进度和精确评分。Kotlin不执行M7完整命令重放，不据此授予正式成绩。
