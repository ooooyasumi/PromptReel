# 提示词配置文件说明

## 概述

本项目将所有 AI 系统提示词和预制提示词统一管理在 `prompt_config.ts` 配置文件中，方便集中维护和修改。

## 文件结构

```
src/config/
├── prompt_config.ts  # 提示词配置文件
└── README.md        # 本说明文档
```

## 提示词分类

### 1. Chat API 提示词

#### CHAT_SYSTEM_PROMPT
- **用途**：AI对话助手系统提示
- **使用场景**：聊天对话，帮助用户修改脚本
- **位置**：`src/app/api/chat/route.ts`
- **配置路径**：`PROMPT_CONFIG.chat.system`

#### THEME_SUGGESTION_PROMPT
- **用途**：主题推荐提示
- **使用场景**：根据用户需求推荐短视频主题
- **位置**：`src/app/api/chat/route.ts`
- **配置路径**：`PROMPT_CONFIG.chat.themeSuggestion`

### 2. Generate Script API 提示词

#### GENERATE_SCRIPT_SYSTEM_PROMPT
- **用途**：生成视频脚本系统提示
- **使用场景**：根据用户输入的主题、风格等生成视频脚本
- **位置**：`src/app/api/generate-script/route.ts`
- **配置路径**：`PROMPT_CONFIG.generateScript.system`

#### OPTIMIZE_PROMPT_SYSTEM_PROMPT
- **用途**：优化提示词系统提示
- **使用场景**：优化已生成的视频提示词，使其更专业、连贯和美观
- **位置**：`src/app/api/generate-script/route.ts`
- **配置路径**：`PROMPT_CONFIG.generateScript.optimize`

## 如何修改提示词

### 步骤

1. 打开 `src/config/prompt_config.ts` 文件
2. 找到需要修改的提示词常量
3. 编辑提示词内容
4. 保存文件
5. 重启开发服务器（如果正在运行）

### 示例

例如，修改生成脚本的提示词，要求视频时长改为 30-60 秒：

```typescript
export const GENERATE_SCRIPT_SYSTEM_PROMPT = `你是一个专业的短视频脚本创作专家。你需要根据用户提供的主题、风格和其他需求，创作出一个符合短视频特征的视频脚本。

视频必须符合以下要求：
1. 总长度：30-60秒  // 修改这里
2. 每个镜头：5秒或10秒
3. 格式：9:16竖屏
...
```

## 在代码中使用提示词

### 方式一：使用单个提示词常量

```typescript
import { CHAT_SYSTEM_PROMPT } from '@/config/prompt_config';

const messages = [
  { role: 'system' as const, content: CHAT_SYSTEM_PROMPT },
  // ... 其他消息
];
```

### 方式二：使用配置对象

```typescript
import { PROMPT_CONFIG } from '@/config/prompt_config';

const systemPrompt = PROMPT_CONFIG.chat.system;
const themePrompt = PROMPT_CONFIG.chat.themeSuggestion;
```

## 注意事项

1. **保持格式一致**：修改提示词时，注意保持 JSON 格式的正确性
2. **测试验证**：修改提示词后，建议充分测试，确保 AI 生成效果符合预期
3. **版本控制**：提示词修改会被 Git 跟踪，方便回滚和对比
4. **文档更新**：如果添加新的提示词，请更新本文档

## 添加新的提示词

如果需要添加新的提示词，请按以下步骤操作：

1. 在 `prompt_config.ts` 中添加新的常量：

```typescript
/**
 * 新提示词的描述
 */
export const NEW_PROMPT = `你的提示词内容...`;
```

2. 在 `PROMPT_CONFIG` 对象中添加引用：

```typescript
export const PROMPT_CONFIG = {
  // ... 现有配置
  newFeature: {
    prompt: NEW_PROMPT,
  },
};
```

3. 更新本文档，说明新提示词的用途和使用方式
