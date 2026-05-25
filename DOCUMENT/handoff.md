# Handoff: 灵感卷轴 (Prompt Reel) 项目会话摘要

## 当前架构

| 组件 | 之前 | 现在 |
|------|------|------|
| LLM 调用 | Coze SDK | 直接 HTTP fetch，OpenAI 兼容协议 |
| 数据库 | Supabase (PostgreSQL 云服务) | SQLite (`better-sqlite3`)，本地文件 `data/promptreel.db` |
| API 配置 | `.env` 文件 | 数据库 `api_configs` 表 + 后台管理界面 |
| 启动命令 | `coze dev` | `pnpm next dev --port 5001` |

## 已完成的变更

### 1. 脱离 Coze
- 删除 `coze-coding-dev-sdk`、`@supabase/supabase-js`
- 新增 `better-sqlite3`
- `src/lib/llm.ts`：纯 fetch 调用，支持 `invoke()` 和 `stream()`，每次调用实时从 DB 读配置
- 所有 API 路由不再依赖 Coze / Supabase

### 2. SQLite 数据库
- `src/storage/database/client.ts` — 数据库客户端，含 5 个表：
  - `agents`（智能体）
  - `script_history`（历史记录）
  - `script_snapshots`（快照）
  - `version_snapshots`（版本）
  - `api_configs`（API 配置）
- 参考数据已加载：3 个 Agent + 60 条历史记录
- 重新加载：`npx tsx scripts/seed.ts`
- 种子脚本会读取 `.env`（如有），并自动创建默认 API 配置

### 3. API 管理后台
- 入口：任意页面 ⚙️ 设置 → API 管理 → 进入后台
- 地址：`/admin`，默认密码 `admin`（可通过 `ADMIN_PASSWORD` 环境变量覆盖）
- 功能：增删改 API 配置（名称、Key、完整 API 地址、Model），点击星标切换
- 每张配置卡片有「测试」按钮，点击后实际调用 API 验证连通性，显示延迟和回复
- 切换后所有新 LLM 请求即时生效
- 配置持久化在 SQLite，重启不丢失

### 4. LLM API 地址
- **直接使用完整端点 URL**，不拼接任何路径
- 兼容所有 OpenAI 格式 API：DeepSeek、火山方舟、OpenAI、Groq 等
- DeepSeek：`https://api.deepseek.com/v1/chat/completions`
- 火山方舟：`https://ark.cn-beijing.volces.com/api/v3/chat/completions`

### 5. `.env` 已删除
- `.env` 不再需要，API 配置完全由数据库管理
- `.env.example` 仅保留 `ADMIN_PASSWORD` 参考

### 6. UI 修复（confirm-prompt）
- Grid `items-stretch` 左右面板底部齐平
- ScrollArea `absolute inset-0` 自适应高度，内容滚动不撑开外框

### 7. DOCUMENT/DOCUMENT.md 已更新
- 移除所有 Coze、Supabase、Drizzle 引用
- 更新为 SQLite + 直接 HTTP fetch 架构
- 补充 API 管理后台和 LLM 配置相关章节
- 更新项目结构、技术栈、FAQ

## Git 提交记录

```
ee19eca LLM 客户端不再拼接 /v1/chat/completions，直接使用完整 API 地址
90066a3 后台 API 配置卡片新增测试连接按钮
2b168fd LLM 客户端直接从数据库读取激活的 API 配置
b37fd00 启动时从数据库恢复激活的 API 配置到环境变量
6d40c39 新增 API 管理后台
df89d88 修复分镜列表 ScrollArea 高度不自适应的问题
e4e9d82 修复确认提示词页面分镜列表滚动区域未填满可用空间的问题
ae865a8 修复确认提示词和导出页面左右面板底部不对齐的问题
4f4fc30 替换 Supabase 为 SQLite，加载参考数据
964f5c6 更新 pnpm-lock.yaml，移除 coze-coding-dev-sdk 锁文件条目
b29c442 初始化：移除 Coze 依赖，迁移至 DeepSeek API
```

## 运行

```bash
pnpm next dev --port 5001    # http://localhost:5001
pnpm run ts-check             # TypeScript 检查
npx tsx scripts/seed.ts      # 重新加载参考数据
```

## 遗留事项

（暂无）
