# 前端规则

遵循根 AGENTS。apps/web 与 apps/admin 独立认证和构建；共享 UI/API 不反向依赖应用。Puzzle Core 为权威，Phaser 高频状态仅渲染，Zustand低频摘要，TanStack Query远程，IndexedDB持久化。严禁本地图上传；禁止令牌持久化。读 FRONTEND_ARCHITECTURE/PHASER_ENGINE/LOCAL_STORAGE/UI_UX。执行真实前端 lint/typecheck/test/build/E2E。
