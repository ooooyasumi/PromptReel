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
- `src/storage/database/client.ts` — 数据库客户端，含 5 个表
- 参考数据已加载：3 个 Agent + 60 条历史记录
- 重新加载：`npx tsx scripts/seed.ts`

### 3. API 管理后台
- 地址：`/admin`，默认密码 `admin`（可通过 `ADMIN_PASSWORD` 环境变量覆盖）
- 增删改 API 配置，星标切换，测试连接按钮
- 配置持久化在 SQLite，重启不丢失

### 4. LLM API 地址
- 直接使用完整端点 URL，不拼接路径
- 兼容 DeepSeek、火山方舟、OpenAI、Groq 等

### 5. 后台密码
- `ADMIN_PASSWORD` 环境变量控制，默认 `admin`
- `.env.example` 仅保留此变量

### 6. UI 修复
- confirm-prompt：Grid `items-stretch` 左右对齐，ScrollArea `absolute inset-0` 自适应
- confirm-prompt 左侧面板 `sticky top-4 self-start`，滚动时跟随

### 7. DOCUMENT/DOCUMENT.md 全面更新
- 移除所有 Coze、Supabase、Drizzle 引用，更新技术栈、项目结构、FAQ

### 8. @ 分镜引用功能（本会话核心新增）
- **MentionInput** (`src/components/MentionInput.tsx`) — 纯 textarea 实现
  - 输入 `@` 触发分镜下拉列表，支持键盘导航（↑↓ Enter Escape）
  - 选中后插入 `@分镜N` 短文本格式
  - 输入框自动撑高（min 40px → max 200px），超限出滚动条
  - 下拉弹窗自适应方向（下方空间不够时往上弹）
- **发送转换**：`convertMentionsToSceneRefs()` 将 `@分镜N` → `[scene:uuid]`（根据 scenes 数组查 uuid）
- **AI 提示词更新** (`script/chat/route.ts`)：
  - 每个分镜行附带 `uuid:xxx`
  - 系统提示词新增场景引用说明
- **分镜 UUID 修复**：
  - `generate-script/route.ts` 的 `parseScriptResponse` 和分批生成映射补上 `generateSceneUuid()`
  - confirm-prompt 和 export 页面加载时调 `ensureSceneUuids()` 给老数据补 UUID
- **复制引用**：分镜卡片的复制按钮 → 复制 `@分镜N` + 自动追加到输入框

### 9. commit skill
- `.claude/skills/commit.md` — 规范提交、发版同步 4 文件、Tag 确认、推送流程

### 10. 版本发布
- 已发布 **v0.7.1**（tag: `v0.7.1`），同步更新 SettingsDialog、VersionHistoryDialog、CHANGELOG

## Git 提交记录（最近）

```
389f30a 发布 v0.7.1
35eb4c8 新增 commit skill，规范项目提交、版本号同步与 Tag 流程
09942f5 更新项目文档、消除密码硬编码、确认提示词页左侧固定跟随
ee19eca LLM 客户端不再拼接 /v1/chat/completions，直接使用完整 API 地址
90066a3 后台 API 配置卡片新增测试连接按钮
2b168fd LLM 客户端直接从数据库读取激活的 API 配置
b37fd00 启动时从数据库恢复激活的 API 配置到环境变量
6d40c39 新增 API 管理后台
```

## 运行

```bash
pnpm next dev --port 5001    # http://localhost:5001
pnpm run ts-check             # TypeScript 检查
npx tsx scripts/seed.ts      # 重新加载参考数据
```

## 关键文件索引

| 文件 | 用途 |
|------|------|
| `src/components/MentionInput.tsx` | @ 分镜引用输入框组件，零依赖纯原生实现 |
| `src/lib/llm.ts` | LLM 客户端，直接 HTTP fetch |
| `src/storage/database/client.ts` | SQLite 数据库客户端 |
| `src/app/api/generate-script/route.ts` | 脚本生成（含 UUID 生成修复） |
| `src/app/api/script/chat/route.ts` | Agent/QA 对话（含 UUID 映射） |
| `src/app/confirm-prompt/page.tsx` | 确认提示词页（含 MentionInput 集成） |
| `.claude/skills/commit.md` | commit skill 规范 |

## 遗留事项

- 分镜拖拽排序功能尚未实现（调研已完成，推荐用 `@dnd-kit`）
- 远程仓库尚未配置，推送功能待定
