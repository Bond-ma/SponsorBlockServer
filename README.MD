# Bilibili Sponsor Block 服务端（Cloudflare Workers + D1 版）

本项目是 BilibiliSponsorBlock 浏览器插件的服务端，已从原 Node.js + Express + PostgreSQL/SQLite + Redis 架构迁移为 **Cloudflare Workers + Hono + D1** 无服务器架构，完整保留对外 `/api/*` 接口契约。

## 架构说明

- **运行时**：Cloudflare Workers（`Hono` 路由 + Express 兼容层，无本地磁盘/原生二进制依赖）
- **数据库**：双 Cloudflare D1 数据库（`DB` 存储公开片段与视频元数据，`PRIVATE_DB` 存储私有投票、每日统计、锁与键值缓存）
- **缓存与锁**：高频只读查询缓存走实例内 `LRUCache`；持久化键值与分布式锁使用 `PRIVATE_DB`（无需额外绑定 Cloudflare KV）
- **定时任务**：通过 Workers `scheduled()` Cron Triggers 自动归档低分片段并清理过期锁/缓存行

## 本地开发与测试

```bash
npm install
npm run d1:migrate:local
npm test        # TypeScript 检查 + 本地 wrangler dev + D1 集成测试
npm run dev     # 启动本地 Worker 开发服务
```

## 云端部署（Cloudflare Workers + D1）

1. 登录 Cloudflare 并创建两个 D1 数据库：
   ```bash
   npx wrangler login
   npx wrangler d1 create sponsorblock-public
   npx wrangler d1 create sponsorblock-private
   ```
2. 将生成的真实 `database_id` 填入 `wrangler.jsonc` 中对应的 `DB` 与 `PRIVATE_DB` 绑定。
3. 执行远程表结构迁移并配置密钥：
   ```bash
   npm run d1:migrate:remote
   npx wrangler secret put GLOBAL_SALT
   # 可选：管理员密钥（需先做 5000 次 SHA-256）
   npx wrangler secret put ADMIN_USER_ID
   ```
4. 部署 Worker：
   ```bash
   npm run deploy
   ```

### 常用环境变量

- `MODE`：运行模式（默认 `"production"`）
- `READ_ONLY`：是否开启只读模式（默认 `"false"`）
- `ALLOW_CLIENT_VIDEO_FALLBACK`：设为 `"true"` 时，当 Cloudflare 节点请求 B 站接口受限且客户端提供了合法 `cid` 与 `videoDuration` 时，允许采信客户端视频信息完成投稿校验
- `BILIBILI_API_URL` / `BILIBILI_FALLBACK_API_URL`：可选，用于指定 B 站接口反代地址
- `CONTRIBUTION_STATS_ENABLED` / `CONTRIBUTION_STATS_STARTED_AT`：贡献统计开关与起始 ISO 时间

## 协议

本项目遵循 AGPL-3.0 开源协议。
