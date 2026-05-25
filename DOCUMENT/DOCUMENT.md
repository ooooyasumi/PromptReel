# 灵感卷轴 (Prompt Reel) 开发文档

本文档记录项目的开发要点、注意事项和 VibeCoding 技巧，帮助开发者快速上手和规范开发。

## 目录

- [项目概述](#项目概述)
- [版本管理规范](#版本管理规范)
- [开发环境配置](#开发环境配置)
- [技术栈详解](#技术栈详解)
- [项目结构](#项目结构)
- [核心功能开发要点](#核心功能开发要点)
- [数据流与状态管理](#数据流与状态管理)
- [API 开发规范](#api-开发规范)
- [组件开发规范](#组件开发规范)
- [样式开发规范](#样式开发规范)
- [VibeCoding 技巧](#vibecoding-技巧)
- [常见问题与解决方案](#常见问题与解决方案)
- [部署注意事项](#部署注意事项)

---

## 项目概述

**灵感卷轴 (Prompt Reel)** 是一款基于 AI 的短视频脚本生成工具，帮助创作者快速生成专业的短视频分镜头脚本。

### 核心功能

1. **AI 脚本生成**：输入主题自动生成分镜头脚本
2. **多风格智能体**：支持自定义创作风格
3. **AI 创作助手**：实时对话优化脚本
4. **历史记录管理**：自动保存和管理创作历史
5. **多格式导出**：支持纯文本和带提示词导出

### 技术特点

- 前后端一体化架构（Next.js App Router）
- 流式 AI 输出（SSE）
- SQLite 本地数据持久化
- shadcn/ui 组件库
- OpenAI 兼容协议，支持多种 LLM 提供商

---

## 版本管理规范

### 重要原则

**禁止主动推版本**：只有在用户明确说"推版本"或"发布版本"时，才执行版本更新操作。

### 版本更新流程

当用户明确要求推版本时，需要同时修改以下三处：

#### 1. CHANGELOG.md

在 `CHANGELOG.md` 文件顶部添加新版本记录：

```markdown
## [x.y.z] - YYYY-MM-DD

### Added
- 新增功能描述

### Changed
- 变更内容描述

### Fixed
- 修复问题描述

### Removed
- 移除功能描述
```

#### 2. README.md

更新 README.md 中的版本徽章（如有）和相关信息。

#### 3. Web 端设置中的版本信息

修改 `src/components/VersionHistoryDialog.tsx` 中的 `versions` 数组：

```typescript
const versions = [
  {
    version: 'x.y.z',  // 新版本号
    date: 'YYYY-MM-DD',
    description: '版本简介',
    features: [
      '功能1',
      '功能2',
      // ...
    ],
  },
  // ... 旧版本
];
```

同时修改 `src/components/SettingsDialog.tsx` 中显示的版本号：

```typescript
<Button ...>
  v x.y.z  // 更新版本号
  <ChevronRight ... />
</Button>
```

### 版本号规则

遵循 [Semantic Versioning](https://semver.org/) 语义化版本规范：

- **主版本号（MAJOR）**：不兼容的 API 变更
- **次版本号（MINOR）**：向后兼容的功能新增
- **修订号（PATCH）**：向后兼容的问题修复

示例：
- `0.6.0` → `0.6.1`：修复 bug
- `0.6.0` → `0.7.0`：新增功能
- `0.6.0` → `1.0.0`：重大更新

### 注意事项

1. **不要主动推版本**：即使完成了重大功能，也要等待用户明确指示
2. **三处同步更新**：推版本时必须同时更新三处，保持一致
3. **新版本在上**：CHANGELOG 和 Web 端都是新版本显示在最上面
4. **记录完整**：CHANGELOG 中详细记录所有变更

---

## 开发环境配置

### 初始化项目

```bash
# 安装依赖
pnpm install

# 启动开发服务器
pnpm next dev --port 5001

# 访问 http://localhost:5001
```

### 环境变量

项目不再依赖 `.env` 文件。API 配置完全由数据库管理，通过后台界面（`/admin`）进行配置。

唯一需要的环境变量（可选）：

```env
# 后台管理密码（默认 admin）
ADMIN_PASSWORD=your_secure_password
```

### 常用命令

```bash
# 开发
pnpm next dev --port 5001

# TypeScript 类型检查
pnpm run ts-check

# 重新加载参考数据
npx tsx scripts/seed.ts
```

---

## 技术栈详解

### 前端技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Next.js | 16.1.1 | 全栈框架（App Router） |
| React | 19.2.3 | UI 库 |
| TypeScript | 5 | 类型系统 |
| Tailwind CSS | 4 | 样式框架 |
| shadcn/ui | latest | UI 组件库 |
| lucide-react | latest | 图标库 |
| date-fns | 4.1.0 | 日期处理 |

### 后端技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| Next.js API Routes | 16.1.1 | API 框架 |
| better-sqlite3 | 11.x | SQLite 数据库驱动 |
| SQLite | 3.x | 关系型数据库（本地文件） |

### 关键依赖说明

#### LLM 调用（`src/lib/llm.ts`）

直接 HTTP fetch 调用，OpenAI 兼容协议，支持 DeepSeek、火山方舟、OpenAI、Groq 等所有兼容 API：

```typescript
import { invoke, stream } from '@/lib/llm';

const response = await invoke(messages, { temperature: 0.8 });
```

每次调用实时从数据库读取激活的 API 配置，无需重启。

#### SQLite 数据库（`src/storage/database/client.ts`）

本地 SQLite 数据库，文件存储在 `data/promptreel.db`：

```typescript
import { getDatabase } from '@/storage/database/client';

const db = getDatabase();
const agents = db.prepare('SELECT * FROM agents').all();
```

---

## 项目结构

```
src/
├── app/                          # Next.js App Router
│   ├── admin/                    # API 管理后台页面
│   │   └── page.tsx
│   ├── api/                      # API 路由
│   │   ├── admin/               # 管理后台 API
│   │   │   ├── auth/            # 登录认证
│   │   │   └── configs/         # API 配置 CRUD + 测试/激活
│   │   ├── agents/              # 智能体管理 API
│   │   ├── chat/                # AI 对话 API（流式）
│   │   ├── generate-script/     # 脚本生成 API
│   │   ├── history/             # 历史记录 API
│   │   ├── script/chat/         # 脚本对话 API（Agent/QA 模式）
│   │   ├── snapshots/           # 快照 API
│   │   └── versions/            # 版本管理 API
│   ├── confirm-prompt/          # 确认提示词页面
│   ├── export/                  # 导出脚本页面
│   ├── generate-script/         # 生成脚本页面
│   ├── layout.tsx               # 根布局
│   ├── page.tsx                 # 首页（重定向）
│   └── globals.css              # 全局样式
│
├── components/                   # React 组件
│   ├── ui/                      # shadcn/ui 基础组件
│   ├── AgentDialog.tsx          # 智能体对话框
│   ├── AgentSelector.tsx        # 智能体选择器
│   ├── CreateAgentDialog.tsx    # 创建智能体对话框
│   ├── EditAgentDialog.tsx      # 编辑智能体对话框
│   ├── HistoryDialog.tsx        # 历史记录对话框
│   ├── MarkdownRenderer.tsx     # Markdown 渲染组件
│   ├── SettingsDialog.tsx       # 设置对话框
│   ├── Toast.tsx                # 自定义 Toast 组件
│   ├── VersionControlDialog.tsx # 版本控制对话框
│   ├── VersionHistoryDialog.tsx # 版本历史对话框
│   └── scene-tag.tsx            # 分镜标签组件
│
├── config/                       # 配置文件
│   ├── prompt_config.ts         # AI 提示词配置
│   └── README.md                # 提示词配置说明
│
├── hooks/                        # React Hooks
│   ├── use-auto-save.ts         # 自动保存 Hook
│   └── use-mobile.ts            # 移动端检测 Hook
│
├── lib/                          # 工具函数
│   ├── auto-save.ts             # 自动保存逻辑
│   ├── format.ts                # 格式化工具
│   ├── llm.ts                   # LLM 客户端（直接 HTTP fetch）
│   ├── script-harness.ts        # 脚本处理工具
│   └── utils.ts                 # 通用工具函数
│
├── storage/                      # 存储层
│   └── database/
│       └── client.ts            # SQLite 数据库客户端
│
└── types/                        # TypeScript 类型定义
    ├── agent.ts                 # 智能体类型
    ├── history.ts               # 历史记录类型
    ├── snapshot.ts              # 快照类型
    ├── version.ts               # 版本类型
    └── video.ts                 # 视频脚本类型
```

### 目录职责

| 目录 | 职责 | 注意事项 |
|------|------|----------|
| `app/` | 路由和页面 | 使用 App Router，每个路由一个文件夹 |
| `components/` | 可复用组件 | 优先使用 `ui/` 中的基础组件 |
| `config/` | 配置文件 | 提示词等配置集中管理 |
| `hooks/` | React Hooks | 封装可复用的状态逻辑 |
| `lib/` | 工具函数 | 纯函数，无副作用 |
| `storage/` | 数据层封装 | 封装数据库操作 |
| `types/` | 类型定义 | 保持类型定义集中和同步 |

---

## 核心功能开发要点

### 1. AI 脚本生成

**文件位置**：`src/app/api/generate-script/route.ts`

**核心流程**：

```typescript
// 1. 组合提示词
let systemPrompt = PROMPT_CONFIG.generateScript.base;

if (agentStylePrompt) {
  systemPrompt += `\n\n## 智能体风格要求\n${agentStylePrompt}`;
} else {
  systemPrompt += `\n\n${PROMPT_CONFIG.generateScript.defaultStyle}`;
}

// 2. 调用 AI（直接 HTTP fetch，OpenAI 兼容协议）
const response = await invoke(messages, { temperature: 0.8 });

// 3. 解析 JSON
const jsonMatch = response.content.match(/\{[\s\S]*\}/);
const scriptData = JSON.parse(jsonMatch[0]);

// 4. 返回结果
return NextResponse.json(scriptData);
```

**注意事项**：

- 提示词组合：`BASE_PROMPT` + `风格提示词`
- JSON 解析需要容错处理
- LLM 调用每次实时从数据库读取 API 配置

### 2. AI 对话助手

**文件位置**：`src/app/api/chat/route.ts`、`src/app/api/script/chat/route.ts`

**流式输出实现**：

```typescript
// 使用 ReadableStream 实现 SSE
const encoder = new TextEncoder();
const stream = new ReadableStream({
  async start(controller) {
    // 发送数据块
    controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
    
    // 结束时
    controller.close();
  },
});

return new Response(stream, {
  headers: {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  },
});
```

**前端消费流**：

```typescript
const response = await fetch('/api/chat', { ... });
const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  
  const chunk = decoder.decode(value);
  // 解析 SSE 数据
  const lines = chunk.split('\n');
  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const data = JSON.parse(line.slice(6));
      // 处理数据
    }
  }
}
```

### 3. 历史记录管理

**文件位置**：`src/app/api/history/route.ts`

**数据结构**：

```typescript
interface HistoryRecord {
  id: string;
  title: string;
  theme: string;
  script: VideoScript;
  chatMessages?: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}
```

**保存逻辑**：

```typescript
// 1. 有 ID → 更新
// 2. 无 ID + 存在相同 title → 更新
// 3. 无 ID + 不存在 → 创建
```

**注意事项**：

- 使用 `JSON.stringify` 序列化 `chatMessages`
- 读取时用 `JSON.parse` 反序列化

### 4. 智能体系统

**文件位置**：`src/app/api/agents/route.ts`

**智能体数据结构**：

```typescript
interface Agent {
  id: string;
  name: string;
  description?: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}
```

**提示词组合原则**：

- 智能体的 `prompt` 只包含风格描述
- `BASE_PROMPT` 包含格式要求，始终生效
- 组合顺序：`BASE_PROMPT` + `智能体 prompt`

### 5. API 配置管理

**文件位置**：`src/app/admin/page.tsx`、`src/app/api/admin/configs/`

**功能**：
- 管理多个 LLM API 配置（名称、Key、完整 API 地址、Model）
- 星标切换激活的 API 配置
- 测试连接按钮，实际调用 API 验证连通性
- 配置持久化在 SQLite，重启不丢失
- 所有 LLM 请求实时从数据库读取激活配置

---

## 数据流与状态管理

### 当前架构

```
用户操作 → React State → sessionStorage (页面间共享)
                        ↓
                    API 调用 → SQLite (持久化)
```

### sessionStorage 使用

**存储内容**：

| Key | 类型 | 用途 |
|-----|------|------|
| `videoScript` | JSON | 当前编辑的脚本 |
| `currentHistoryId` | String | 当前脚本 ID |
| `currentAgentId` | String | 当前智能体 ID |
| `chatMessages` | JSON Array | 对话记录 |

**使用示例**：

```typescript
// 读取
const savedScript = sessionStorage.getItem('videoScript');
if (savedScript) {
  setScript(JSON.parse(savedScript));
}

// 保存
sessionStorage.setItem('videoScript', JSON.stringify(script));

// 自动同步
useEffect(() => {
  sessionStorage.setItem('chatMessages', JSON.stringify(chatMessages));
}, [chatMessages]);
```

### 数据同步策略

1. **页面内**：React State
2. **页面间**：sessionStorage
3. **持久化**：自动保存到 SQLite（debounce 1.5s）

**自动保存时机**：

- 生成脚本后
- 切换页面前
- Ctrl+S / Cmd+S 快捷键

---

## API 开发规范

### 路由结构

```
src/app/api/
├── admin/
│   ├── auth/route.ts              # POST 管理后台登录
│   └── configs/
│       ├── route.ts               # GET 列表, POST 创建
│       ├── [id]/route.ts          # PUT 更新, DELETE 删除
│       ├── [id]/activate/route.ts # PUT 激活配置
│       └── [id]/test/route.ts     # POST 测试连接
├── agents/
│   ├── route.ts                   # GET 列表, POST 创建
│   └── [id]/route.ts              # GET 详情, PUT 更新, DELETE 删除
├── chat/
│   └── route.ts                   # POST 对话（流式）
├── generate-script/
│   └── route.ts                   # POST 生成脚本
├── history/
│   ├── route.ts                   # GET 列表, POST 保存/更新
│   └── [id]/route.ts              # DELETE 删除
├── script/chat/
│   ├── route.ts                   # POST 脚本对话（Agent/QA 模式）
│   └── stream/route.ts            # POST 流式脚本对话
├── snapshots/
│   ├── route.ts                   # GET 列表
│   └── [id]/route.ts              # GET 详情
└── versions/
    ├── route.ts                   # GET 列表, POST 创建
    └── [id]/revert/route.ts       # POST 回退版本
```

### 返回格式

**成功响应**：

```typescript
// 单条记录
return NextResponse.json({ record });

// 列表
return NextResponse.json({ records });

// 操作成功
return NextResponse.json({ success: true });
```

**错误响应**：

```typescript
return NextResponse.json(
  { error: '错误信息' },
  { status: 400 } // 或其他 HTTP 状态码
);
```

---

## 组件开发规范

### 组件结构

```typescript
// 1. 导入
import { useState } from 'react';
import { Button } from '@/components/ui/button';

// 2. 类型定义
interface MyComponentProps {
  title: string;
  onSubmit?: () => void;
}

// 3. 组件定义
export function MyComponent({ title, onSubmit }: MyComponentProps) {
  // 3.1 State
  const [isOpen, setIsOpen] = useState(false);
  
  // 3.2 Effects
  useEffect(() => {
    // ...
  }, []);
  
  // 3.3 Handlers
  const handleClick = () => {
    setIsOpen(true);
    onSubmit?.();
  };
  
  // 3.4 Render
  return (
    <div className="...">
      <h1>{title}</h1>
      <Button onClick={handleClick}>打开</Button>
    </div>
  );
}
```

### 使用 shadcn/ui 组件

**优先使用基础组件**：

```typescript
// ✅ 推荐
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Dialog, DialogContent } from '@/components/ui/dialog';

// ❌ 避免
// 不要自己实现 Dialog、Button 等基础组件
```

**可用组件**：

- 表单：`Button`, `Input`, `Textarea`, `Select`, `Checkbox`
- 布局：`Card`, `Separator`, `Tabs`, `ScrollArea`
- 反馈：`Dialog`, `AlertDialog`, `Toast`
- 导航：`DropdownMenu`, `Popover`, `Tooltip`

### 客户端组件标记

```typescript
// 必须在文件顶部添加 'use client'
'use client';

import { useState } from 'react';
// ...
```

**何时需要**：

- 使用 React Hooks（useState, useEffect 等）
- 使用浏览器 API（window, localStorage 等）
- 绑定事件处理器（onClick, onChange 等）

---

## 样式开发规范

### Tailwind CSS 使用

**基础用法**：

```typescript
<div className="flex items-center gap-4 p-4 rounded-lg bg-background">
  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
    内容
  </span>
</div>
```

**主题变量**：

```css
/* 背景 */
bg-background
bg-card
bg-popover

/* 文字 */
text-foreground
text-muted-foreground

/* 边框 */
border-border
border-input

/* 主色 */
bg-primary
text-primary-foreground
```

### cn() 工具函数

```typescript
import { cn } from '@/lib/utils';

<div className={cn(
  "base-class",
  condition && "conditional-class",
  className
)}>
```

### ScrollArea 自适应高度

使用 absolute 定位让 ScrollArea 自适应父容器高度：

```typescript
<Card className="flex flex-col h-full">
  <CardHeader>...</CardHeader>
  <CardContent className="flex-1 min-h-0 relative">
    <ScrollArea className="absolute inset-0 w-full pr-4">
      {/* 可滚动内容 */}
    </ScrollArea>
  </CardContent>
</Card>
```

### 渐变效果

```typescript
// 背景渐变
className="bg-gradient-to-r from-purple-600 to-pink-600"

// 文字渐变
className="bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent"
```

---

## VibeCoding 技巧

### 1. 流式输出优先

**原则**：凡是涉及 LLM 的功能，必须支持流式输出。

**实现要点**：

- 后端使用 `ReadableStream`
- 前端使用 `body.getReader()`
- 逐字/逐块渲染，打字机效果

**代码模板**：

```typescript
// 后端
const stream = new ReadableStream({
  async start(controller) {
    for (const chunk of chunks) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
    }
    controller.close();
  },
});

// 前端
const reader = response.body.getReader();
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  // 处理 chunk
}
```

### 2. 组件复用

**原则**：优先使用 shadcn/ui 组件，避免重复造轮子。

**技巧**：

- 查看 `src/components/ui/` 目录了解可用组件
- 参考 [shadcn/ui 文档](https://ui.shadcn.com/)
- 组合基础组件实现复杂功能

### 3. 错误边界

**原则**：关键功能必须有错误处理，避免整个页面崩溃。

**示例**：

```typescript
try {
  const response = await fetch('/api/xxx');
  const data = await response.json();
  // 处理数据
} catch (error) {
  console.error('操作失败:', error);
  // 显示错误提示
  toast({ title: '操作失败', description: error.message });
}
```

### 4. 类型安全

**原则**：充分利用 TypeScript 类型系统，避免 `any`。

**技巧**：

```typescript
// 定义类型
interface VideoScript {
  title: string;
  scenes: Scene[];
}

// 使用泛型
async function fetchData<T>(url: string): Promise<T> {
  const response = await fetch(url);
  return response.json();
}

// 类型守卫
function isVideoScript(data: unknown): data is VideoScript {
  return typeof data === 'object' && 'title' in data && 'scenes' in data;
}
```

### 5. 提示词管理

**原则**：所有 AI 提示词集中在 `src/config/prompt_config.ts` 管理。

**结构**：

```typescript
// 基础提示词（固定格式要求）
export const BASE_PROMPT = `...`;

// 风格提示词（可自定义）
export const DEFAULT_STYLE_PROMPT = `...`;

// 组合使用
const systemPrompt = BASE_PROMPT + '\n' + stylePrompt;
```

### 6. LLM API 配置

**原则**：API 配置由数据库统一管理，不写在环境变量或代码中。

**要点**：

- 所有配置存储在 `api_configs` 表
- 使用 `/admin` 后台界面管理
- `src/lib/llm.ts` 每次调用实时从 DB 读取激活配置
- 支持多个 API 提供商，一键切换

---

## 常见问题与解决方案

### Q1: 页面刷新后数据丢失

**原因**：sessionStorage 是会话级存储，刷新不会丢失，但关闭浏览器会。

**解决**：确保数据已自动保存到 SQLite（页面底部显示保存状态）。

### Q2: AI 返回的 JSON 解析失败

**原因**：AI 返回内容可能包含 Markdown 代码块标记。

**解决**：

```typescript
// 提取 JSON 部分
const jsonMatch = response.match(/\{[\s\S]*\}/);
if (jsonMatch) {
  const data = JSON.parse(jsonMatch[0]);
}
```

### Q3: 流式输出中断

**原因**：网络问题或后端超时。

**解决**：

- 前端添加重连机制
- 后端设置合理的超时时间
- 使用心跳保活

### Q4: 数据库操作失败

**原因**：SQLite 文件权限问题或数据库文件损坏。

**解决**：

```bash
# 检查数据库文件
ls -la data/promptreel.db

# 重新初始化数据库
npx tsx scripts/seed.ts
```

### Q5: 组件样式不生效

**原因**：Tailwind 类名拼写错误或未包含在配置中。

**解决**：

- 检查类名拼写
- 确保使用的是 Tailwind 支持的类名

### Q6: TypeScript 类型错误

**原因**：类型定义不匹配或缺失。

**解决**：

```bash
# 运行类型检查
pnpm run ts-check
```

### Q7: LLM API 连接失败

**原因**：API 配置错误或 Key 无效。

**解决**：

- 访问 `/admin` 后台，使用「测试连接」按钮验证连通性
- 检查 API 地址是否为完整的端点 URL（如 `https://api.deepseek.com/v1/chat/completions`）
- 确认 API Key 有效

---

## 部署注意事项

### 构建前检查

```bash
# 1. 类型检查
pnpm run ts-check

# 2. 构建生产版本
pnpm next build

# 3. 本地运行测试
pnpm next start --port 5001
```

### 环境变量

生产环境建议设置管理后台密码：

```env
ADMIN_PASSWORD=your_secure_password
```

### 数据库

SQLite 数据库文件位于 `data/promptreel.db`，确保该目录有写入权限。

API 配置通过后台管理，不需环境变量。

### 性能优化

1. **启用压缩**：Next.js 默认启用 gzip
2. **图片优化**：使用 Next.js Image 组件
3. **代码分割**：动态导入大组件

### 监控与日志

- 配置错误监控（如 Sentry）
- 记录关键操作日志
- 监控 API 响应时间

---

## 附录

### 相关文档

- [README.md](../README.md) - 项目介绍
- [CHANGELOG.md](../CHANGELOG.md) - 版本更新记录
- [src/config/README.md](../src/config/README.md) - 提示词配置说明

### 外部资源

- [Next.js 文档](https://nextjs.org/docs)
- [shadcn/ui 文档](https://ui.shadcn.com/)
- [Tailwind CSS 文档](https://tailwindcss.com/docs)
- [better-sqlite3 文档](https://github.com/WiseLibs/better-sqlite3)

---

**最后更新**：2026-05-25  
**维护者**：灵感卷轴开发团队
