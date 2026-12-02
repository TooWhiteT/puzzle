# 用户认证与 RBAC

## 身份与会话
游客生成本地 UUID（guestId、installationId），不创建服务端临时账户。登录后可在明确归属与授权下合并官方收藏、本地偏好及存档关联；本地图片和游戏不自动云上传，游客历史无正式积分。注册建议邮箱+密码、验证邮件、忘记密码；管理员独立建立账户，非玩家自助升级。账户状态 PENDING_VERIFICATION/ACTIVE/SUSPENDED/BANNED/DELETED，竞技限制单独管理。

| 参数（建议） | 玩家 | 管理员 |
|---|---|---|
| Access Token | JWT 15min | JWT 5min |
| Refresh 空闲有效期 | 7d | 30min |
| Session 最大时长 | 30d | 24h |
| 最大会话数 | 10 | 3 |
| Audience | puzzle-player | puzzle-admin |
| 签名密钥 | 独立 | 独立 |
| MFA | 后续 | TOTP 首版建议 |

JWT RS256 候选，claims: iss/aud/sub/sid/jti/token_use/client_type/security_version/iat/nbf/exp，kid 支持密钥轮换；验证签名算法、发行者、受众、时效及必需 claims。Refresh 为高熵不透明随机令牌，仅存哈希，HttpOnly+Secure+SameSite Cookie，独立 name/path、host-only。Access Token 仅内存；不得进入 LocalStorage/SessionStorage/IndexedDB。Cookie 接口校验 Origin/CSRF，CSP 防护 XSS。生产同源 API 反向代理优先。

轮换在 PostgreSQL 事务中锁定会话、消费旧 token、创建后继 token；每个会话最多一 ACTIVE，重复使用按策略撤销会话。多设备独立，退出/改密撤销相应会话；多标签页 Web Locks 协调。前端 RefreshCoordinator single-flight，只对可刷新的 401 重试，403 不刷新。网络失败不等于退出账户；正式会话资格独立判断。刷新响应丢失可能需要重新登录，不无条件重放旧令牌。

## RBAC
| 角色候选 | 主要职责 |
|---|---|
| SUPER_ADMIN | 系统初始化、角色与权限、关键业务 |
| OPERATION_ADMIN | 专题、首页、运营统计 |
| GALLERY_ADMIN | 图库、分类、标签、版权、发布 |
| EVENT_ADMIN | 官方竞技与挑战 |
| USER_ADMIN | 用户查询、限制、封禁 |
| SCORE_AUDITOR | 异常成绩审核及授权作废 |
| READ_ONLY_ADMIN | 授权范围只读 |

User↔Role↔Permission 多对多，有效权限并集 + 资源范围/业务校验。菜单及页面只用于展示；API 权威授权默认拒绝。权限编码 resource:action（image:publish、score:review、points:adjust、role:assign、audit:read 等），代码与迁移维护，角色可动态组合。保护最后一个超级管理员，限制授予超出自身可授权范围的权限。V1.0 不建设通用多租户 IAM。

Ktor 命名认证 player-jwt/admin-jwt，按路由隔离；自定义 requirePermission 扩展校验权限；用户资源归属从 Principal 获取，不信任请求 userId。Redis 会话和权限版本缓存，撤销/权限变更须可靠失效；管理端高风险接口直接查权威授权，缓存故障安全拒绝/回源。角色权限变化要覆盖所有受影响用户；不能只更新发起人版本。

## 安全参数
Argon2id 候选最低 19 MiB、2 iterations、p=1，压测后提高；独立随机盐、受控哈希并发。密码最少 15 字符建议，支持至少 64，检测弱/泄露密码，避免永久锁定导致拒绝服务。登录按 IP+账户退避；验证邮件建议 60 秒间隔，注册 10/IP/小时，密码重置 5/账户/小时。验证码/重置令牌一次性短期哈希保存，不泄露账户存在性。

审计记录 operator/session/action/resource/requestId/before/after/result/time；字段白名单，禁止密码、令牌、验证码、敏感原图。管理员登录、封禁、资源发布/撤销、成绩作废、积分调整、角色权限均审计。测试并发刷新、重放、Audience、撤销、CSRF、越权、缓存异常、游戏不中断。本轮邮箱/MFA/时长/算法及邮件供应商仍待实施确认。
