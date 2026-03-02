# 更新日志 (Changelog)

## [0.1.0] - 2026-03-02

### 新增

- **项目初始化**
  - 基于 Next.js 16.1.1 + TypeScript 5.x 创建项目
  - 集成 shadcn/ui 组件库
  - 配置 Tailwind CSS v4 样式系统

- **核心功能**
  - AI 视频脚本生成 (`/api/generate-script`)
  - AI 对话修改脚本 (`/api/chat`)
  - 豆包 Seedance 视频生成 (`/api/generate-video`)
  - 主题推荐模式 (`suggest-themes`)

- **用户界面**
  - 四步生成流程页面
    - `/generate-script` - 生成脚本页面
    - `/confirm-prompt` - 确认提示词页面
    - `/generate-video` - 生成视频页面
    - `/export` - 导出与结算页面
  - 响应式设计，支持亮/暗色模式
  - 进度指示器与加载状态

- **AI 功能**
  - 抖音短视频脚本创作助手 System Prompt
  - 主题推荐专家 System Prompt
  - 支持脚本增删改查对话
  - 自动优化中英文提示词

- **数据管理**
  - sessionStorage 跨页面状态保存
  - 脚本数据结构定义 (`src/types/video.ts`)
  - 视频生成重试机制（指数退避）

- **工程化**
  - Git 版本控制初始化
  - ESLint + TypeScript 代码检查
  - pnpm 包管理器配置
  - 构建/开发/启动脚本

### 技术细节

- 使用 `coze-coding-dev-sdk` 的 `LLMClient` 进行 AI 对话
- 使用 `VideoGenerationClient` 调用豆包视频生成 API
- 9:16 竖屏视频格式，每镜头 5 秒或 10 秒
- 总时长控制在 20-40 秒

### 已知问题

- 首次发布版本

---

## 版本说明

- **0.1.0**: 初始发布版本，包含完整的四步视频生成流程
