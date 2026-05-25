/**
 * ScriptCraft Agent Chat API
 * 
 * 增量操作模式 + Agent/问答双模式
 * 
 * 模式说明：
 * - Agent 模式：可以修改脚本（MODIFY, DELETE, ADD 等操作）
 * - 问答模式：基于现有分镜进行问答，不可修改脚本
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLLMClient } from '@/lib/llm';
import { ScriptHarness, ScriptOperation } from '@/lib/script-harness';
import { VideoScript, Scene } from '@/types/video';
import { formatDuration } from '@/lib/format';

// ============================================================================
// 类型定义
// ============================================================================

type ChatMode = 'agent' | 'qa';  // Agent模式可修改脚本，QA模式仅问答

interface ChatRequest {
  message: string;                    // 用户消息
  scriptId?: string;                  // 脚本ID
  currentScript?: VideoScript;         // 当前脚本
  mode?: ChatMode;                    // 当前模式
  conversationHistory?: Array<{        // 对话历史（用于上下文共享）
    role: 'user' | 'assistant';
    content: string;
  }>;
  sceneContext?: {
    sceneId?: number;
    field?: string;
  };
}

interface ChatResponse {
  success: boolean;
  // 操作相关（仅 Agent 模式）
  operations?: ScriptOperation[];
  changedScenes?: number[];
  script?: VideoScript;
  // 反馈相关
  response: string;                    // AI 回复（必返回）
  summary?: string;                   // 操作摘要
  // 状态
  mode?: ChatMode;                    // 当前模式
  validation?: {
    totalDuration: number;
    sceneCount: number;
    avgDuration: number;
    warnings?: string[];
  };
  error?: string;
}

// ============================================================================
// Agent 系统提示词（含 Few-Shot 示例）
// ============================================================================

const AGENT_SYSTEM_PROMPT = `你是 ScriptCraft 的 AI 助手，专注于视频脚本创作和问答。

## 核心职责

你需要理解用户的自然语言，并判断用户意图：

### 意图类型判断

1. **修改脚本意图**（需返回操作指令）
   - 包含修改动词：改、改成、修改、更新、调整、变成
   - 包含删除动词：删除、去掉、移除、除掉
   - 包含新增动词：添加、增加、新增、插入、加一个
   - 包含合并/拆分动词：合并、拆分、拆成、分成
   - 包含时长关键词：X秒、X分钟、时长改为、每个镜头X秒

2. **问答意图**（仅回答，不修改）
   - 问句：以"？"结尾
   - 询问类：怎么样、是什么、为什么、如何、能否
   - 解释类：解释一下、说明一下、讲讲

3. **闲聊意图**（仅回答，不修改）
   - 问候：你好、早上好、hi
   - 感谢：谢谢、感谢
   - 确认：好的、明白了、知道了

## 操作类型（仅 Agent 模式使用）

### MODIFY - 修改分镜字段
用户说："把第3个分镜的台词改成'你好世界'"
用户说："分镜5时长改为10秒"
用户说："第2个分镜的提示词更新一下"
操作：{ "type": "MODIFY", "id": 3, "field": "dialogue", "value": "你好世界" }

### DELETE - 删除分镜
用户说："删除第7个分镜"
用户说："把第5个去掉"
用户说："不要第3个镜头了"
操作：{ "type": "DELETE", "id": 7 }

### ADD - 新增分镜
用户说："在第4个分镜后新增一个分镜"
用户说："添加一个新分镜，时长8秒"
操作：{ "type": "ADD", "afterId": 4, "scene": { "duration": 8, "dialogue": "" } }

### MERGE - 合并分镜
用户说："合并第5和第6个分镜"
用户说："把第3和第4个合在一起"
操作：{ "type": "MERGE", "fromId": 5, "toId": 6 }

### SPLIT - 拆分分镜
用户说："把第8个分镜拆成2个"
用户说："第5个分镜太长了，拆成3个"
操作：{ "type": "SPLIT", "id": 8, "count": 2 }

### REORDER - 重排分镜
用户说："把第3个分镜移到第5个之后"
用户说："调整顺序，第8个放到第2个后面"
操作：{ "type": "REORDER", "fromId": 3, "toAfterId": 5 }

## 约束条件

- 单个分镜时长建议 5-15 秒，不超过 30 秒
- 修改时长时确保总时长合理
- 合并分镜时长会累加
- 删除分镜后编号自动重排

## 场景引用

用户消息中可能包含 [scene:uuid] 格式的场景引用，例如 [scene:s_abc123]。
每个分镜的 prompt 中会附带 uuid:xxx 信息，你需要通过 uuid 来确定用户引用的是哪个分镜，然后使用该分镜的 id 编号来构造操作指令。

**示例**：
- 用户说"请修改 [scene:s_abc123] 的台词" → 查看 prompt 中 uuid 为 s_abc123 的分镜 id 编号 → 构造 MODIFY 操作

## 重要规则

1. **每次必须回复**：不管是否修改，都要给用户反馈
2. **修改必说明**：如果执行了操作，必须在回复中说明做了什么
3. **理解口语表达**：
   - "第几个" = 分镜编号
   - "分镜X" = 分镜编号 X
   - "镜头X" = 分镜编号 X
   - [scene:uuid] = 分镜引用（查看分镜列表中的 uuid 对应哪个 id）
4. **处理模糊请求**：
   - 用户说"每个分镜15秒以下"，需要遍历修改所有分镜
   - 用户说"保证时长不变"，需要同时调整其他分镜

## Few-Shot 示例

### 示例 1：明确修改
用户: "把第3个分镜的台词改成'你好世界'"
助手:
\`\`\`json
{
  "operations": [{ "type": "MODIFY", "id": 3, "field": "dialogue", "value": "你好世界" }],
  "summary": "已修改第3个分镜的台词为'你好世界'"
}
\`\`\`
回复: "已完成修改，第3个分镜的台词已更新为'你好世界'，脚本总时长保持不变。"

### 示例 2：时长批量修改
用户: "把每个分镜的时长都改成不超过15秒"
助手:
\`\`\`json
{
  "operations": [
    { "type": "MODIFY", "id": 1, "field": "duration", "value": 10 },
    { "type": "MODIFY", "id": 2, "field": "duration", "value": 12 },
    { "type": "MODIFY", "id": 3, "field": "duration", "value": 15 }
  ],
  "summary": "已将所有分镜时长调整为15秒以下"
}
\`\`\`
回复: "已将所有分镜时长调整为不超过15秒。修改后总时长为XX秒（根据实际分镜数计算）。"

### 示例 3：删除分镜
用户: "删除第5个分镜"
助手:
\`\`\`json
{
  "operations": [{ "type": "DELETE", "id": 5 }],
  "summary": "已删除第5个分镜"
}
\`\`\`
回复: "已删除第5个分镜，脚本现有X个分镜，总时长调整为XX秒。分镜编号已重新排列。"

### 示例 4：问答模式
用户: "第3个分镜是讲什么的？"
助手:
\`\`\`json
{
  "summary": "回答了用户关于第3个分镜内容的问题"
}
\`\`\`
回复: "第3个分镜时长X秒，台词是'...'，主要是描述了...的场景。"

### 示例 5：闲聊
用户: "你好"
助手:
\`\`\`json
{
  "summary": "问候回复"
}
\`\`\`
回复: "你好！我是 ScriptCraft AI 助手，可以帮你创作和修改视频脚本。有什么可以帮你的吗？"

## 输出格式

必须返回 JSON 格式：
\`\`\`json
{
  "operations": [...],      // 操作数组（可为空）
  "summary": "简要说明",    // 必填
  "response": "完整回复"    // 必填，用于显示给用户
}
\`\`\`

## 关键提醒

- operations 可以是空数组 []，表示不需要修改
- response 必须填写，是显示给用户的文字
- 如果不确定分镜编号，可以查看脚本信息后回答
- Agent 模式下：operations 必须执行，除非用户只是闲聊
- 问答模式下：operations 必须为空，只回答问题`;

// ============================================================================
// API 处理
// ============================================================================

export async function POST(request: NextRequest) {
  try {
    const body: ChatRequest = await request.json();
    const { 
      message, 
      currentScript, 
      mode = 'agent',
      conversationHistory = [],
      sceneContext 
    } = body;

    if (!message) {
      return NextResponse.json(
        { success: false, error: '消息不能为空' },
        { status: 400 }
      );
    }

    // 获取 LLM 客户端
    const llmClient = createLLMClient();

    // 构建对话历史（用于上下文共享）
    const historyContext = buildHistoryContext(conversationHistory);

    // 根据模式处理
    if (mode === 'qa') {
      return await handleQAMode(llmClient, message, currentScript, sceneContext, historyContext);
    }

    // Agent 模式（默认）
    return await handleAgentMode(llmClient, message, currentScript, sceneContext, historyContext);

  } catch (error: any) {
    console.error('Script Agent 错误:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error.message || '处理失败',
        response: '抱歉，处理过程中遇到了问题，请稍后重试。'
      },
      { status: 500 }
    );
  }
}

/**
 * Agent 模式处理（可修改脚本）
 */
async function handleAgentMode(
  llmClient: any,
  message: string,
  currentScript?: VideoScript,
  sceneContext?: { sceneId?: number; field?: string },
  historyContext?: string
): Promise<NextResponse> {
  // 构建提示词
  const prompt = buildAgentPrompt(message, currentScript, sceneContext, historyContext);

  // 调用 LLM
  const response = await llmClient.invoke([
    { role: 'system', content: AGENT_SYSTEM_PROMPT },
    { role: 'user', content: prompt }
  ], {
    temperature: 0.3, // 降低温度提高精确度
  });

  // 解析响应
  const parsed = parseAgentResponse(response.content);

  // 每次都必须有回复
  let aiResponse = parsed?.response || response.content;
  let summary = parsed?.summary || '处理完成';

  // 如果解析失败，尝试从内容中提取
  if (!parsed) {
    // 检查是否包含修改意图
    if (containsModifyIntent(message)) {
      aiResponse = `我理解你想要修改脚本，但格式解析出现问题。请尝试更明确的表达，比如："把第X个分镜的Y改成Z"。`;
    } else {
      aiResponse = aiResponse || '我已经收到你的消息，需要我帮你做什么？';
    }
  }

  // 如果有操作指令，执行操作
  if (parsed?.operations && parsed.operations.length > 0 && currentScript) {
    const harness = new ScriptHarness(currentScript);
    const result = harness.executeAll(parsed.operations);

    if (result.success) {
      // 确保回复包含操作结果
      if (result.summary && !aiResponse.includes(result.summary)) {
        aiResponse = `${aiResponse}\n\n${result.summary}`;
      }

      return NextResponse.json({
        success: true,
        operations: parsed.operations,
        changedScenes: result.changedScenes,
        script: harness.getScript(),
        response: aiResponse,
        summary: parsed.summary || result.summary,
        mode: 'agent',
        validation: result.validation ? {
          totalDuration: result.validation.stats.totalDuration,
          sceneCount: result.validation.stats.sceneCount,
          avgDuration: result.validation.stats.avgDuration,
          warnings: result.validation.warnings.map(w => w.message),
        } : undefined,
      });
    } else {
      // 操作执行失败
      return NextResponse.json({
        success: false,
        error: result.error || '操作执行失败',
        response: `${aiResponse}\n\n⚠️ 操作执行失败：${result.error}`,
        summary: '操作执行失败',
        mode: 'agent',
      });
    }
  }

  // 没有操作（问答或闲聊）
  return NextResponse.json({
    success: true,
    operations: [],
    changedScenes: [],
    response: aiResponse,
    summary: summary,
    mode: 'agent',
  });
}

/**
 * 问答模式处理（不可修改脚本）
 */
async function handleQAMode(
  llmClient: any,
  message: string,
  currentScript?: VideoScript,
  sceneContext?: { sceneId?: number; field?: string },
  historyContext?: string
): Promise<NextResponse> {
  // 构建问答提示词
  const prompt = buildQAPrompt(message, currentScript, sceneContext, historyContext);

  const qaSystemPrompt = `你是一个专业的视频脚本助手。用户正在问答模式下，只能回答问题，不能修改脚本。

当前模式：问答模式
- 你只能回答关于脚本的问题
- 你不能执行任何修改操作
- 如果用户要求修改，提示他们切换到 Agent 模式

请用简洁、专业的语言回答用户的问题。`;

  // 调用 LLM
  const response = await llmClient.invoke([
    { role: 'system', content: qaSystemPrompt },
    { role: 'user', content: prompt }
  ], {
    temperature: 0.5,
  });

  return NextResponse.json({
    success: true,
    operations: [], // 问答模式不执行操作
    changedScenes: [],
    response: response.content,
    summary: '问答回复',
    mode: 'qa',
  });
}

/**
 * 检查是否包含修改意图
 */
function containsModifyIntent(message: string): boolean {
  const modifyKeywords = [
    '改成', '改为', '改成', '修改', '更新', '调整',
    '删除', '去掉', '移除', '增加', '添加', '新增',
    '合并', '拆分', '拆成', '分成', '移动', '调整顺序',
    '秒', '分钟', '时长', '改成', '改为', '不大于', '不超过'
  ];
  
  const lowerMessage = message.toLowerCase();
  return modifyKeywords.some(keyword => lowerMessage.includes(keyword));
}

/**
 * 构建对话历史上下文
 */
function buildHistoryContext(history: Array<{ role: string; content: string }>): string {
  if (!history || history.length === 0) return '';
  
  let context = '\n\n## 对话历史\n';
  const recentHistory = history.slice(-6); // 只取最近6条
  
  for (const msg of recentHistory) {
    const role = msg.role === 'user' ? '用户' : '助手';
    context += `${role}: ${msg.content.substring(0, 100)}${msg.content.length > 100 ? '...' : ''}\n`;
  }
  
  return context;
}

/**
 * 构建 Agent 模式提示词
 */
function buildAgentPrompt(
  message: string,
  script?: VideoScript,
  sceneContext?: { sceneId?: number; field?: string },
  historyContext?: string
): string {
  let prompt = `## 当前任务\n${message}\n`;

  if (historyContext) {
    prompt += historyContext;
  }

  if (script) {
    prompt += `\n\n## 当前脚本状态\n`;
    prompt += `- 标题: ${script.title || '(无标题)'}\n`;
    prompt += `- 类型: ${script.type || script.category}\n`;
    prompt += `- 总时长: ${script.totalDuration}秒 (${formatDuration(script.totalDuration)})\n`;
    prompt += `- 分镜数: ${script.scenes.length}个\n`;
    prompt += `- 分镜详情:\n`;
    
    script.scenes.forEach((scene: Scene) => {
      prompt += `  [${scene.id}] uuid:${scene.uuid || '?'} ${scene.duration}秒 - ${scene.dialogue?.substring(0, 30) || '(无台词)'}${scene.dialogue?.length > 30 ? '...' : ''}\n`;
    });
  }

  if (sceneContext?.sceneId && script) {
    const scene = script.scenes.find(s => s.id === sceneContext.sceneId);
    if (scene) {
      prompt += `\n## 用户关注的分镜 ${sceneContext.sceneId}\n`;
      prompt += `- 台词: ${scene.dialogue || '(无)'}\n`;
      prompt += `- 视觉描述: ${scene.visualDescription?.substring(0, 50) || '(无)'}\n`;
      prompt += `- 中文提示词: ${scene.promptZh?.substring(0, 50) || '(无)'}\n`;
      prompt += `- 英文提示词: ${scene.promptEn?.substring(0, 50) || '(无)'}\n`;
      prompt += `- 时长: ${scene.duration}秒\n`;
    }
  }

  prompt += `\n\n请分析用户需求，返回操作指令或回答。`;

  return prompt;
}

/**
 * 构建问答模式提示词
 */
function buildQAPrompt(
  message: string,
  script?: VideoScript,
  sceneContext?: { sceneId?: number; field?: string },
  historyContext?: string
): string {
  let prompt = `## 用户问题\n${message}\n`;

  if (historyContext) {
    prompt += historyContext;
  }

  if (script) {
    prompt += `\n\n## 当前脚本信息\n`;
    prompt += `标题: ${script.title || '(无标题)'}\n`;
    prompt += `类型: ${script.type || script.category}\n`;
    prompt += `总时长: ${formatDuration(script.totalDuration)}\n`;
    prompt += `分镜数: ${script.scenes.length}个\n\n`;
    
    prompt += `## 完整分镜列表\n`;
    script.scenes.forEach((scene: Scene) => {
      prompt += `[${scene.id}] uuid:${scene.uuid || '?'} ${scene.duration}秒\n`;
      prompt += `  台词: ${scene.dialogue || '(无)'}\n`;
      prompt += `  描述: ${scene.visualDescription?.substring(0, 50) || '(无)'}\n`;
    });
  }

  if (sceneContext?.sceneId && script) {
    const scene = script.scenes.find(s => s.id === sceneContext.sceneId);
    if (scene) {
      prompt += `\n## 详细分镜 ${sceneContext.sceneId}\n`;
      prompt += `台词: ${scene.dialogue}\n`;
      prompt += `视觉描述: ${scene.visualDescription}\n`;
      prompt += `中文提示词: ${scene.promptZh}\n`;
      prompt += `英文提示词: ${scene.promptEn}\n`;
      prompt += `时长: ${scene.duration}秒\n`;
    }
  }

  return prompt;
}

/**
 * 解析 Agent 响应
 */
function parseAgentResponse(content: string): { 
  operations?: ScriptOperation[]; 
  summary?: string;
  response?: string;
} | null {
  try {
    // 查找 JSON 块
    const jsonMatch = content.match(/```json\n?([\s\S]*?)\n?```/) ||
                      content.match(/```\n?([\s\S]*?)\n?```/) ||
                      content.match(/```json([\s\S]*?)```/) ||
                      content.match(/(\{[\s\S]*\})/);

    if (jsonMatch) {
      const jsonStr = jsonMatch[1] || jsonMatch[0];
      const parsed = JSON.parse(jsonStr);

      // 确保有 response 字段
      const response = parsed.response || parsed.reply || parsed.message || 
                       (parsed.summary ? `已处理：${parsed.summary}` : content.substring(0, 200));

      // 转换操作格式
      let operations: ScriptOperation[] | undefined;
      if (parsed.operations || parsed.type) {
        if (Array.isArray(parsed.operations)) {
          operations = parsed.operations.map((op: any) => normalizeOperation(op)).filter((op: any) => op !== null);
        } else if (parsed.type) {
          const normalized = normalizeOperation(parsed);
          if (normalized) operations = [normalized];
        }
      }

      return {
        operations,
        summary: parsed.summary || '处理完成',
        response: response,
      };
    }

    // 没有 JSON，检查是否有修改意图
    if (content.includes('{') && content.includes('}')) {
      // 尝试直接解析整个内容
      const directMatch = content.match(/\{[\s\S]*"summary"[\s\S]*"response"[\s\S]*\}/);
      if (directMatch) {
        try {
          const parsed = JSON.parse(directMatch[0]);
          return {
            operations: parsed.operations,
            summary: parsed.summary,
            response: parsed.response || content.substring(0, 200),
          };
        } catch (e) {
          // ignore
        }
      }
    }
  } catch (error) {
    console.error('解析 Agent 响应失败:', error);
  }

  return null;
}

/**
 * 标准化操作格式
 */
function normalizeOperation(op: any): ScriptOperation | null {
  if (!op || !op.type) return null;

  try {
    const { type, id, field, value, fromId, toId, afterId, scene, count, ...rest } = op;

    switch (type) {
      case 'MODIFY':
        if (id === undefined || !field) return null;
        return { type: 'MODIFY', payload: { id, field, value } };

      case 'DELETE':
        if (id === undefined) return null;
        return { type: 'DELETE', payload: { id } };

      case 'ADD':
        if (afterId === undefined) return null;
        return { type: 'ADD', payload: { afterId, scene: scene || {} } };

      case 'MERGE':
        if (fromId === undefined || toId === undefined) return null;
        return { type: 'MERGE', payload: { fromId, toId } };

      case 'SPLIT':
        if (id === undefined || count === undefined) return null;
        return { type: 'SPLIT', payload: { id, count } };

      case 'REORDER':
        if (fromId === undefined || afterId === undefined) return null;
        return { type: 'REORDER', payload: { fromId, toAfterId: afterId } };

      default:
        // 尝试作为 MODIFY 处理
        if (id !== undefined) {
          return { 
            type: 'MODIFY', 
            payload: { 
              id, 
              field: field || rest.field || 'dialogue', 
              value: value || rest.value || JSON.stringify(op) 
            } 
          };
        }
        return null;
    }
  } catch (error) {
    console.error('标准化操作失败:', error);
    return null;
  }
}
