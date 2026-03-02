# Prompt Reel

一个 AI 驱动的抖音短视频自动生成应用，通过 AI 对话和自动化流程，帮助用户从创意到成品视频的一站式生成。

![Version](https://img.shields.io/badge/version-0.1.0-blue.svg)
![Next.js](https://img.shields.io/badge/Next.js-16.1.1-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?logo=typescript)
![pnpm](https://img.shields.io/badge/pnpm-9.0.0-orange?logo=pnpm)

## 功能特性

- **AI 脚本生成**: 输入主题，AI 自动生成完整的分镜头脚本
- **智能主题推荐**: 基于抖音短视频特点，推荐高吸引力的主题
- **AI 对话修改**: 与 AI 助手对话，轻松修改脚本内容
- **视频自动生成**: 集成豆包 Seedance 模型，自动生成分镜视频
- **9:16 竖屏格式**: 专为抖音等短视频平台优化
- **提示词优化**: 自动生成中英文视频生成提示词

## 四步生成流程

```
┌─────────────┐    ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
│  1. 生成脚本  │ →  │ 2. 确认提示词 │ →  │ 3. 生成视频  │ →  │ 4. 导出结算  │
└─────────────┘    └─────────────┘    └─────────────┘    └─────────────┘
```

## 快速开始

### 环境要求

- Node.js 20+
- pnpm 9.0.0+
- Coze 平台 API 访问权限

### 安装依赖

```bash
pnpm install
```

### 启动开发服务器

```bash
pnpm dev
# 或
coze dev
```

启动后访问 [http://localhost:5000](http://localhost:5000)

### 构建生产版本

```bash
pnpm build
```

### 启动生产服务器

```bash
pnpm start
```

## 项目结构

```
prompt-reel/
├── src/
│   ├── app/                     # Next.js App Router
│   │   ├── api/                 # API 路由
│   │   │   ├── chat/            # AI 对话接口
│   │   │   ├── generate-script/ # 脚本生成接口
│   │   │   └── generate-video/  # 视频生成接口
│   │   ├── generate-script/     # 脚本生成页面
│   │   ├── confirm-prompt/      # 确认提示词页面
│   │   ├── generate-video/      # 生成视频页面
│   │   └── export/              # 导出页面
│   ├── components/
│   │   └── ui/                  # shadcn/ui 组件
│   ├── hooks/                   # 自定义 Hooks
│   ├── lib/                     # 工具函数
│   └── types/                   # TypeScript 类型定义
├── scripts/                     # 构建脚本
├── public/                      # 静态资源
└── assets/                      # 项目资源文件
```

## 技术栈

| 类别 | 技术 |
|------|------|
| 框架 | Next.js 16.1.1 (App Router) |
| UI | shadcn/ui + Radix UI |
| 样式 | Tailwind CSS v4 |
| 语言 | TypeScript 5.x + React 19 |
| AI SDK | coze-coding-dev-sdk |
| 视频生成 | Doubao Seedance 模型 |
| 包管理 | pnpm 9+ |

## API 端点

| 端点 | 功能 |
|------|------|
| `POST /api/chat` | AI 对话/脚本修改 |
| `POST /api/generate-script` | 生成视频脚本 |
| `POST /api/generate-video` | 生成分镜视频 |

## 开发规范

### 包管理器

必须使用 pnpm：

```bash
pnpm install        # 安装依赖
pnpm add <package>  # 添加依赖
pnpm add -D <package>  # 添加开发依赖
```

### 组件开发

优先使用 shadcn/ui 基础组件：

```tsx
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
```

## 版本历史

详见 [CHANGELOG.md](./CHANGELOG.md)

## License

MIT
