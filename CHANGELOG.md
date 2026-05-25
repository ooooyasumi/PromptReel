# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.7.1] - 2026-05-25

### Added

- **@ 分镜引用功能**
  - 输入框输入 @ 弹出分镜列表，选中插入 @分镜N
  - 发送时 @分镜N 自动转换为 [scene:uuid]，AI 精准定位分镜
  - AI 提示词附带分镜 uuid 映射表，确保语义理解准确
  - 分镜卡片复制引用按钮，一键插入对话框

- **API 管理后台**
  - 新增 /admin 管理页面，支持 API 配置增删改
  - 每张配置卡片有测试连接按钮，验证连通性
  - 星标一键切换激活的 API 配置，即时生效

- **commit skill**
  - 新增 .claude/skills/commit.md，规范提交、发版、Tag 流程

### Changed

- **架构迁移：脱离 Coze SDK**
  - 删除 coze-coding-dev-sdk、@supabase/supabase-js 依赖
  - LLM 调用改为直接 HTTP fetch，OpenAI 兼容协议
  - 数据库从 Supabase (PostgreSQL) 迁移到 SQLite (better-sqlite3)
  - 启动命令改为 pnpm next dev --port 5001
  - API 地址直接使用完整端点 URL，兼容 DeepSeek、火山方舟、OpenAI 等

- **API 配置管理**
  - 从 .env 文件迁移到数据库 api_configs 表
  - .env 不再需要，仅保留 ADMIN_PASSWORD 可选环境变量
  - 启动时从数据库恢复激活的 API 配置

- **后台密码安全**
  - 默认密码 admin，支持 ADMIN_PASSWORD 环境变量覆盖

- **UI 优化**
  - 确认提示词页左侧面板 sticky top-4 跟随滚动
  - .env.example 精简为仅保留 ADMIN_PASSWORD

### Fixed

- **分镜 UUID 生成缺失**
  - parseScriptResponse 和分批生成映射中补上 uuid 生成
  - 页面加载时 ensureSceneUuids 给老数据自动补上 UUID

- **DOCUMENT.md 过时**
  - 全文重写，移除所有 Coze、Supabase 引用
  - 更新技术栈、项目结构、API 路由、FAQ

## [0.7.0] - 2026-04-06

### Added

- **版本控制系统**
  - 新增版本快照增量存储，自动计算字数差异和分镜变化
  - 版本列表展示：版本号、更改摘要、字数/分镜变化、时间
  - 版本回退功能：一键回退到任意历史版本
  - AI 自动生成版本更改摘要
  - 版本回退后，后续版本自动标记为非激活状态（变灰）
  - 版本创建触发时机：用户手动保存（Ctrl+S）、AI 修改脚本

- **对话记录完整存储**
  - 用户消息和 AI 回复完整保存到数据库
  - 历史记录加载时正确恢复对话记录
  - 版本回退时同步恢复对话记录
  - 第二、第三阶段共享同一份对话记录（通过 sessionStorage）

### Changed

- **UI 布局优化**
  - 删除第二阶段底部的"前往导出"按钮
  - 删除第三阶段底部的"开始新项目"大板块
  - 两栏布局底部对齐
  - 页面更加简洁，用户通过顶部进度指示器导航

- **AI 对话框优化**
  - 输入框支持多行自动换行
  - Enter 发送消息，Shift+Enter 换行
  - 最小高度 40px，最大高度 120px（约 3 行）

### Technical

- 新增 `version_snapshots` 数据库表
- 新增 `/api/versions` API（GET/POST）
- 新增 `/api/versions/[id]/revert` API（PUT）
- 新增 `VersionControlDialog` 组件

## [0.6.1] - 2026-03-28

### Added

- **自动保存系统**
  - 实现完全自动保存功能，脚本修改实时同步
  - 防抖机制（1.5秒延迟），避免频繁请求
  - 网络异常自动重试（指数退避策略）
  - 离线队列，断网时缓存待保存数据
  - 页面关闭确认，有未保存内容时提示用户

- **版本快照系统**
  - 新增版本快照 API，为版本回退功能做铺垫
  - 每个脚本最多保留 50 个历史快照

### Changed

- **UI 优化**
  - 移除手动保存按钮，完全自动化保存
  - 保存状态移至进度指示器左侧
  - 优化保存状态配色：已同步（黑色）、保存中（蓝色）、待保存（琥珀色）
  - 状态持续显示，不再自动消失

### Fixed

- 修复 Next.js 多 lockfile 警告
- 优化 TypeScript 类型定义

## [0.6.0] - 2026-03-09

### Added

- **AI 脚本生成**
  - 输入主题自动生成专业的短视频分镜头脚本
  - 支持自定义视频风格和其他需求
  - 自动生成中英文视频生成提示词
  - 9:16 竖屏格式，适用于主流短视频平台
- **多风格智能体系统**
  - 内置默认智能体（拟人化角色风格）
  - 支持创建自定义智能体
  - 每个智能体可设置独特的创作风格
- **AI 创作助手**
  - 实时对话系统，流式输出
  - 主题推荐功能
  - 脚本优化建议
- **脚本管理**
  - 分镜头脚本自动生成（3-6 个镜头）
  - 时长控制：总时长 20-40 秒，每个镜头 5-10 秒
  - 视觉描述包含光影、质感等详细信息
  - 支持在线编辑脚本内容
- **历史记录**
  - 自动保存创作历史
  - 支持查看、编辑、删除历史记录
  - 对话记录与脚本绑定保存
- **导出功能**
  - 支持纯文本导出
  - 支持带提示词导出
  - 一键复制和下载
- **设置功能**
  - 版本信息展示
  - 版本历史查看

### Changed

- **项目命名**
  - 确定项目中文名为"灵感卷轴"
  - 确定项目英文名为"Prompt Reel"
- **UI 优化**
  - 页面标题使用渐变色效果
  - 中英文双语标题展示
  - 删除流程步骤字样，界面更简洁
  - 标题与 Logo 垂直居中对齐
- **文档重构**
  - README 重写为专业开源项目风格
  - 移除所有装饰性 Emoji
  - 添加技术栈徽章（License、Next.js、React、TypeScript、Tailwind、shadcn/ui）
  - 删除致谢章节和联系方式

### Fixed

- **提示词系统重构**
  - 将系统提示词拆分为基础提示词（BASE_PROMPT）和风格提示词（DEFAULT_STYLE_PROMPT）
  - 修复因智能体提示词缺失字段导致的页面崩溃问题
  - 确保所有智能体都能生成符合格式要求的 JSON 数据
- **对话记录持久化**
  - 修复 AI 助手对话记录未正确保存的问题
  - 实现对话记录与脚本绑定存储
  - 支持跨页面对话记录同步
  - 新建/加载脚本时正确清空/恢复对话记录

### Technical

- **前端**: Next.js 16.1.1 + React 19 + TypeScript 5
- **样式**: Tailwind CSS 4 + shadcn/ui
- **后端**: Next.js API Routes
- **AI SDK**: coze-coding-dev-sdk
- **数据库**: Supabase + PostgreSQL
- **ORM**: Drizzle ORM

### Project Structure

```
prompt-reel/
├── src/
│   ├── app/                 # Next.js App Router
│   │   ├── api/            # API Routes
│   │   ├── generate-script/
│   │   ├── confirm-prompt/
│   │   └── export/
│   ├── components/         # React 组件
│   ├── config/            # 配置文件
│   ├── storage/           # 存储层
│   ├── types/             # TypeScript 类型
│   └── lib/               # 工具函数
├── public/                # 静态资源
└── .coze                  # Coze CLI 配置
```
