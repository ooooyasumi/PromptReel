# 灵感卷轴 (Prompt Reel)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Next.js](https://img.shields.io/badge/Next.js-16.1.1-black)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2.3-61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4.0-38BDF8)](https://tailwindcss.com/)
[![shadcn/ui](https://img.shields.io/badge/shadcn--ui-1.0.0-black)](https://ui.shadcn.com/)

灵感卷轴是一款基于 AI 的短视频脚本生成工具，帮助创作者快速生成专业的短视频分镜头脚本。

## 功能特性

- **AI 智能生成**：基于大语言模型，输入主题即可自动生成专业脚本
- **多风格智能体**：内置多种风格智能体，支持自定义创作风格
- **AI 创作助手**：实时对话系统，提供主题推荐和脚本优化建议
- **拟人化角色设定**：支持拟人化角色创作，增强视频趣味性
- **自动分镜头生成**：智能生成分镜头脚本，包含详细视觉描述和台词
- **中英文提示词生成**：自动生成专业的视频生成提示词
- **历史记录管理**：自动保存创作历史，支持随时查看和编辑
- **多平台适配**：9:16 竖屏格式，适用于主流短视频平台

## 快速开始

### 环境要求

- Node.js >= 24
- pnpm >= 9.0.0

### 安装

```bash
git clone https://github.com/your-username/prompt-reel.git
cd prompt-reel
pnpm install
```

### 开发

```bash
coze dev
```

访问 http://localhost:5000 查看应用。开发服务器支持热更新。

### 构建

```bash
coze build
```

### 生产环境运行

```bash
coze start
```

## 技术栈

### 前端

- Next.js 16.1.1 (App Router)
- React 19.2.3
- TypeScript 5
- Tailwind CSS 4
- shadcn/ui (基于 Radix UI)
- lucide-react
- date-fns

### 后端

- Node.js 24
- Next.js API Routes
- coze-coding-dev-sdk (大语言模型集成)
- Supabase + PostgreSQL
- Drizzle ORM

### 开发工具

- pnpm 9.0.0
- AWS S3 SDK
- react-hook-form + zod

## 项目结构

```
src/
├── app/                      # Next.js App Router
│   ├── api/                  # API Routes
│   ├── confirm-prompt/       # 确认提示词页面
│   ├── export/               # 导出脚本页面
│   ├── generate-script/      # 生成脚本页面
│   ├── layout.tsx            # 根布局
│   └── page.tsx              # 首页
├── components/               # React 组件
│   ├── ui/                   # shadcn/ui 基础组件
│   ├── AgentDialog.tsx       # 智能体对话框
│   ├── AgentSelector.tsx     # 智能体选择器
│   ├── HistoryDialog.tsx     # 历史记录对话框
│   └── Toast.tsx             # 提示组件
├── config/                   # 配置文件
│   ├── prompt_config.ts      # AI 提示词配置
│   └── README.md             # 提示词说明
├── storage/                  # 存储相关
│   ├── database/             # 数据库
│   └── s3/                   # 对象存储
├── types/                    # TypeScript 类型定义
└── lib/                      # 工具函数
```

## 核心功能

### 智能体系统

- 默认智能体：拟人化角色风格
- 自定义智能体：用户可创建专属智能体
- 风格定制：每个智能体可设置独特的提示词风格

### AI 对话助手

- 主题推荐：根据需求推荐短视频主题
- 脚本优化：帮助优化脚本内容和提示词
- 实时对话：流式输出，实时响应

### 脚本生成

- 自动分镜：生成 3-6 个分镜头
- 时长控制：总时长 20-40 秒，每个镜头 5-10 秒
- 视觉描述：包含光影、质感等详细信息
- 提示词生成：自动生成中英文视频生成提示词

## 配置

### 环境变量

在项目根目录创建 `.env` 文件：

```env
DATABASE_URL=your_supabase_database_url
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
S3_ACCESS_KEY_ID=your_s3_access_key
S3_SECRET_ACCESS_KEY=your_s3_secret_key
S3_REGION=your_s3_region
S3_BUCKET=your_s3_bucket
```

### 数据库初始化

在 Supabase SQL Editor 中执行以下 SQL：

```sql
CREATE TABLE IF NOT EXISTS script_history (
  id VARCHAR(255) PRIMARY KEY,
  title VARCHAR(500) NOT NULL,
  theme VARCHAR(500) NOT NULL,
  script TEXT NOT NULL,
  chat_messages TEXT,
  created_at TIMESTAMP NOT NULL,
  updated_at TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS agents (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  prompt TEXT,
  created_at TIMESTAMP NOT NULL,
  updated_at TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_script_history_updated_at ON script_history(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_script_history_theme ON script_history(theme);
CREATE INDEX IF NOT EXISTS idx_agents_updated_at ON agents(updated_at DESC);
```

## 开发指南

### 自定义智能体风格

编辑 `src/config/prompt_config.ts`，在 `DEFAULT_STYLE_PROMPT` 中定义新风格。

### 自定义 AI 提示词

所有 AI 提示词在 `src/config/prompt_config.ts` 中配置：

- BASE_PROMPT：基础提示词
- DEFAULT_STYLE_PROMPT：默认风格提示词
- CHAT_SYSTEM_PROMPT：对话助手提示词
- THEME_SUGGESTION_PROMPT：主题推荐提示词

详见 [提示词配置说明](./src/config/README.md)

## 部署

### Vercel 部署

```bash
npm install -g vercel
vercel login
vercel
```

### Docker 部署

```bash
docker build -t prompt-reel .
docker run -d -p 5000:5000 prompt-reel
```

### 云服务器部署

使用 PM2 管理进程：

```bash
npm install -g pm2
pm2 start pnpm --name "prompt-reel" -- run start
pm2 startup
pm2 save
```

## 贡献指南

欢迎贡献代码、报告问题或提出新功能建议。

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交修改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

## 许可证

本项目采用 MIT 许可证。详见 [LICENSE](LICENSE) 文件。
