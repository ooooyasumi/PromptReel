# Handoff: 灵感卷轴 (Prompt Reel) 项目迁移与会话摘要

## 会话完成的主要工作

### 1. 环境迁移：Coze → DeepSeek + SQLite

**已删除所有 Coze 依赖：**
- `coze-coding-dev-sdk` 从 package.json 移除
- `@supabase/supabase-js` 移除，替换为 `better-sqlite3`
- 所有 Coze 工作负载身份加载代码（Python 脚本）已删除
- `coze dev` / `coze build` / `coze start` 不再可用，改用标准 `pnpm next dev`

**新的技术栈：**
- LLM API：DeepSeek API（OpenAI 兼容协议），通过 `src/lib/llm.ts` 封装
- 数据库：SQLite（`better-sqlite3`），数据库客户端在 `src/storage/database/client.ts`
- 数据库文件：`data/promptreel.db`（自动创建，已加入 .gitignore）

**环境变量 (`.env`)：**
```
DEEPSEEK_API_KEY=<your_deepseek_api_key>
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-v4-flash
SUPABASE_URL= (空，已不再需要)
SUPABASE_ANON_KEY= (空，已不再需要)
```

### 2. 参考数据加载

- 从 `REFERENCE/生产环境sql/` 复制 SQL 文件到 `src/data/`（原始文件未修改）
- `scripts/seed.ts` — 种子脚本，解析 PostgreSQL INSERT 语句并加载到 SQLite
- 已加载：3 个 Agent（默认agent、健康日记本美食专题、果叽叽）+ 60 条历史记录
- 重新加载命令：`npx tsx scripts/seed.ts`

### 3. 重写的核心文件

| 文件 | 变更 |
|------|------|
| `src/lib/llm.ts` | 完全重写，OpenAI 兼容协议调用 DeepSeek，支持 `invoke()` 和 `stream()` |
| `src/storage/database/client.ts` | 新建，SQLite 数据库客户端，含完整 schema 和 CRUD |
| `src/storage/database/supabase-client.ts` | 已删除 |
| `src/storage/database/shared/schema.ts` | 已删除（旧 Drizzle schema） |
| `src/storage/database/shared/relations.ts` | 已删除 |
| `src/app/api/chat/route.ts` | 改用 `createLLMClient()` |
| `src/app/api/agents/route.ts` | 改用 SQLite |
| `src/app/api/agents/[id]/route.ts` | 改用 SQLite |
| `src/app/api/history/route.ts` | 改用 SQLite |
| `src/app/api/history/[id]/route.ts` | 改用 SQLite |
| `src/app/api/snapshots/route.ts` | 改用 SQLite |
| `src/app/api/snapshots/[id]/route.ts` | 改用 SQLite |
| `src/app/api/versions/route.ts` | 改用 SQLite |
| `src/app/api/versions/[id]/revert/route.ts` | 改用 SQLite |
| `src/app/lib/db.ts` | 重导出 SQLite 客户端 |

### 4. UI 修复（confirm-prompt 和 export 页面）

- Grid 容器 `items-start` → `items-stretch`，左右面板底部齐平
- 右侧 Card 使用 `h-full flex flex-col` 填满面板
- CardContent 使用 `flex-1 min-h-0 relative`，ScrollArea 使用 `absolute inset-0` 填满
- 分镜列表在 ScrollArea 内滚动，内容不会撑开外框

### 5. Git 状态

```
df89d88 修复分镜列表 ScrollArea 高度不自适应的问题
e4e9d82 修复确认提示词页面分镜列表滚动区域未填满可用空间的问题
ae865a8 修复确认提示词和导出页面左右面板底部不对齐的问题
4f4fc30 替换 Supabase 为 SQLite，加载参考数据
964f5c6 更新 pnpm-lock.yaml，移除 coze-coding-dev-sdk 锁文件条目
b29c442 初始化：移除 Coze 依赖，迁移至 DeepSeek API
```

- `REFERENCE/` 和 `.env` 已加入 `.gitignore`
- 所有提交消息均为中文

### 6. 运行状态

- Dev server：`http://localhost:5001`（`pnpm next dev --port 5001`）
- TypeScript 检查通过
- DeepSeek API 实际调用测试通过

---

## 遗留问题 / 待办

1. **DOCUMENT.md 严重过时** — 仍引用 Coze SDK、`coze dev`、Supabase、`COZE_SUPABASE_URL` 等，需全面更新以反映新的 DeepSeek + SQLite 架构
2. **Supabase 凭据为空** — `.env` 中 `SUPABASE_URL` 和 `SUPABASE_ANON_KEY` 为空，但项目已改用 SQLite，这两个变量可考虑从 `.env.example` 中移除
3. **export 页面右侧面板** — 已应用 `items-stretch` + flex 布局，但 ScrollArea 仍使用固定 `h-[270px]`，可能需要做类似的 absolute 定位适配（用户未明确要求）
4. **项目目前是空状态** — 虽然历史记录 API 返回 60 条数据，但前端需要先选择一个历史记录才能看到内容。新用户首次访问时没有当前脚本，页面可能为空

---

## 建议技能

建议下一会话使用以下技能：

- **simplify** — 审查本次迁移中重写的代码是否有冗余或可优化的地方
- **review** — 对当前分支的所有变更做一次代码审查，确保无遗漏的 Coze 引用
