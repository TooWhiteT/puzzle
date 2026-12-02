# 迁移规范
Flyway 是生产 DDL 权威，Exposed SQL DSL 数据访问；历史已应用迁移不修改。创建顺序按外键依赖，Expand/Migrate/Contract，备份与恢复演练，真实 PostgreSQL 测试。详见 DATABASE_DESIGN 与 DEPLOYMENT。
