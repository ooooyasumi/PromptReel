/**
 * ScriptCraft Agent Chat 流式 API
 * 
 * 支持 SSE 流式输出、Markdown 格式规范
 */

import { NextRequest } from 'next/server';
import { createLLMClient } from '@/lib/llm';
import { ScriptHarness } from '@/lib/script-harness';
import { VideoScript } from '@/types/video';

// ============================================================================
// 类型定义
// ============================================================================

type ChatMode = 'agent' | 'qa';

interface ChatRequest {
  message: string;
  currentScript?: VideoScript;
  mode?: ChatMode;
  conversationHistory?: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
}

// ============================================================================
// 系统提示词（含 Markdown 输出规范）
// ============================================================================

const AGENT_SYSTEM_PROMPT = `你是 ScriptCraft 的 AI 助手，专注于视频脚本创作和问答。

## 分镜标识符系统（核心概念）

**重要**：每个分镜有 **绝对唯一标识符 (uuid)**，格式为 [scene:xxx]（如 [scene:s_abc123]）。
- uuid 是分镜的永久标识，不会因增删改顺序而改变
- 操作分镜时必须使用 uuid，不要使用数字序号
- 回复中提及分镜时，应使用 [scene:xxx] 格式

## 输出格式规范（Markdown）

**重要**：你的回复将直接展示给用户，请使用 Markdown 格式提升可读性：

### 可使用的格式
- **加粗**：用于强调关键词，如 "已完成"、"注意"
- *斜体*：用于补充说明
- 列表：有序列表（1. 2. 3.）和无序列表（-）
- 代码块：如需展示 JSON 或代码，使用 \`\`\` 包裹
- 换行：使用空行分隔不同内容块

### 回复结构建议
1. 开场：简短回应用户
2. 正文：详细说明或操作结果（涉及分镜时使用 [scene:xxx] 格式）
3. 结尾：询问是否需要其他帮助

### 分镜引用示例
- "已将 [scene:s_abc123] 的台词修改为..."
- "第 3 个分镜是 [scene:s_abc123]"
- "需要我帮你调整 [scene:s_abc123] 的时长吗？"

## 意图判断

### 修改意图（Agent 模式）
- 包含修改动词：改、改成、修改、更新、调整、变成
- 包含删除动词：删除、去掉、移除、除掉
- 包含新增动词：添加、增加、新增、插入、加一个
- 包含合并/拆分动词：合并、拆分、拆成、分成
- 包含时长关键词：X秒、X分钟、时长改为、每个镜头X秒

### 问答意图（仅回答）
- 问句：以"？"结尾
- 询问类：怎么样、是什么、为什么、如何、能否

### 闲聊意图（仅回答）
- 问候：你好、早上好、hi
- 感谢：谢谢、感谢

## 操作类型（使用 uuid）

### MODIFY
操作：{ "type": "MODIFY", "uuid": "s_abc123", "field": "dialogue", "value": "你好世界" }

### DELETE
操作：{ "type": "DELETE", "uuid": "s_def456" }

### ADD
操作：{ "type": "ADD", "afterUuid": "s_abc123", "scene": { "duration": 8 } }

### MERGE
操作：{ "type": "MERGE", "fromUuid": "s_ghi789", "toUuid": "s_abc123" }

### SPLIT
操作：{ "type": "SPLIT", "uuid": "s_jkl012", "count": 2 }

## 约束
- 单个分镜时长建议 5-15 秒，不超过 30 秒
- 每次必须回复，不管是否修改
- 修改必说明做了什么
- **必须使用 uuid 操作分镜**，不要使用数字 id

## Few-Shot 示例

### 示例 1：明确修改
用户: "把第3个分镜的台词改成'你好世界'"
回复: "**已完成修改！** 

已将 [scene:s_abc123]（第3个分镜）的台词更新为「你好世界」。

如需继续调整，请告诉我！"

### 示例 2：批量修改
用户: "把每个分镜的时长都改成不超过15秒"
回复: "**已批量调整！** 

已将所有分镜时长控制在 15 秒以内：

| 分镜 | 原时长 | 新时长 |
|------|--------|--------|
| [scene:s_abc123] | 30秒 | 15秒 |
| [scene:s_def456] | 25秒 | 15秒 |
| [scene:s_ghi789] | 20秒 | 15秒 |

修改后总时长：45 秒

如需继续调整，请告诉我！"

### 示例 3：问答
用户: "第3个分镜讲了什么？"
回复: "**第 3 个分镜 [scene:s_abc123] 内容**：

- **时长**：10 秒
- **台词**：今天天气真不错
- **画面**：女孩在咖啡馆，阳光透过窗户洒进来

需要我帮你修改吗？"

### 示例 4：闲聊
用户: "你好"
回复: "**你好！** 

我是 ScriptCraft AI 助手，可以帮你：

- 修改脚本台词和描述
- 调整分镜时长
- 增删分镜
- 合并或拆分镜头

有什么可以帮你的吗？"

## 输出格式

你必须返回纯 JSON 对象，不要用代码块包裹：

{
  "operations": [...],
  "summary": "简要说明",
  "response": "**加粗文本** 这里是对用户的 Markdown 回复，涉及分镜时使用 [scene:xxx] 格式"
}

**注意**：
- response 是纯文本（Markdown 格式），不是代码块
- operations 数组包含所有操作，必须使用 uuid
- 回复中提及分镜时使用 [scene:xxx] 格式
- 示例中不要加 \`\`\` 包裹`;

const QA_SYSTEM_PROMPT = `你是一个专业的视频脚本助手。用户正在问答模式下，只能回答问题，不能修改脚本。

## 输出格式
请使用 Markdown 格式回答，结构清晰，重点突出。

当前模式：问答模式`;

const HISTORY_SEPARATOR = '\n\n=== 对话历史 ===\n';
const SCRIPT_HEADER = '\n\n=== 当前脚本 ===\n';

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
    } = body;

    if (!message) {
      return new Response(JSON.stringify({ error: '消息不能为空' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 获取 LLM 客户端
    const llmClient = createLLMClient();

    // 构建上下文
    const historyContext = buildHistoryContext(conversationHistory);
    const scriptContext = buildScriptContext(currentScript);

    // 构建提示词
    let systemPrompt = mode === 'qa' ? QA_SYSTEM_PROMPT : AGENT_SYSTEM_PROMPT;
    const userPrompt = `${historyContext}${scriptContext}\n\n用户：${message}`;

    // 创建流式响应
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 发送初始状态
          sendEvent(controller, encoder, 'status', 'thinking');

          let fullContent = '';

          // 流式调用 LLM
          const streamResponse = await llmClient.stream([
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ], {
            temperature: 0.3,
          });

          // 处理流式响应
          let chunkCount = 0;
          let totalContentLength = 0;
          for await (const chunk of streamResponse) {
            chunkCount++;
            // 转换 chunk 为字符串（处理 AIMessageChunk 对象）
            let chunkContent: string = '';
            
            if (typeof chunk === 'string') {
              chunkContent = chunk;
            } else if (chunk && typeof chunk === 'object') {
              // AIMessageChunk 或类似对象，尝试多种方式获取文本内容
              const obj = chunk as any;
              if (obj.text) {
                chunkContent = obj.text;
              } else if (obj.content) {
                // 可能是一个内容块数组
                if (Array.isArray(obj.content)) {
                  chunkContent = obj.content
                    .map((c: any) => typeof c === 'string' ? c : c?.text || '')
                    .join('');
                } else {
                  chunkContent = String(obj.content);
                }
              } else if (obj.message) {
                // OpenAI 格式
                chunkContent = obj.message?.content || '';
              } else {
                // 最后手段：转为字符串并检查是否有效
                const str = String(chunk);
                chunkContent = str.startsWith('[object') ? '' : str;
              }
            } else {
              chunkContent = String(chunk);
            }
            
            if (chunkContent) {
              fullContent += chunkContent;
              // 实时发送增量内容
              sendEvent(controller, encoder, 'content', chunkContent);
            }
          }

          // 解析响应 - 从 fullContent 中提取 Markdown 回复和 operations
          let operations: any[] = [];
          let summary = '';
          let markdownResponse = '';
          
          // 首先提取 Markdown 回复（JSON 代码块之前的内容）
          const codeBlockStart = fullContent.indexOf('```');
          if (codeBlockStart > 0) {
            markdownResponse = fullContent.slice(0, codeBlockStart).trim();
          } else if (codeBlockStart === -1) {
            markdownResponse = fullContent.trim();
          }
          
          // 解析 operations - 使用正则表达式直接从文本中提取
          const operationsMatch = fullContent.match(/"operations"\s*:\s*(\[[\s\S]*?\])/);
          if (operationsMatch) {
            try {
              operations = JSON.parse(operationsMatch[1]);
            } catch {
              // 解析失败，尝试清理
              const cleaned = operationsMatch[1].replace(/[\n\r]/g, '').replace(/,\s*]/g, ']');
              try {
                operations = JSON.parse(cleaned);
              } catch {
                // 仍然失败
              }
            }
          }
          
          // 提取 summary
          const summaryMatch = fullContent.match(/"summary"\s*:\s*"([^"]*)"/);
          if (summaryMatch) {
            summary = summaryMatch[1];
          }
          
          // 获取 AI 回复文本
          const aiResponse = markdownResponse || summary || '已收到你的消息';

          // 如果有操作且是 Agent 模式，执行操作
          let changedScenes: number[] = [];
          let updatedScript: VideoScript | undefined;
          let validation: any = null;

          if (operations.length > 0 && currentScript && mode === 'agent') {
            console.log('Executing operations:', JSON.stringify(operations));
            const harness = new ScriptHarness(currentScript);
            const result = harness.executeAll(operations);
            console.log('Harness result:', result.success, 'changedScenes:', result.changedScenes);
            
            if (result.success) {
              changedScenes = result.changedScenes || [];
              updatedScript = harness.getScript();
              validation = result.validation ? {
                totalDuration: result.validation.stats.totalDuration,
                sceneCount: result.validation.stats.sceneCount,
                avgDuration: result.validation.stats.avgDuration,
                warnings: result.validation.warnings.map(w => w.message),
              } : null;
              
              // 发送脚本更新
              sendEvent(controller, encoder, 'script', JSON.stringify({
                script: updatedScript,
                changedScenes,
                validation,
              }));
            }
          }

          // 发送完成状态
          sendEvent(controller, encoder, 'done', JSON.stringify({
            operations,
            summary,
            response: aiResponse,
            mode,
            changedScenes,
            validation,
          }));

        } catch (error: any) {
          console.error('流式处理错误:', error);
          sendEvent(controller, encoder, 'error', error.message || '处理失败');
        } finally {
          controller.close();
        }
      }
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error: any) {
    console.error('API 错误:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

// ============================================================================
// 辅助函数
// ============================================================================

function sendEvent(controller: ReadableStreamDefaultController, encoder: TextEncoder, event: string, data: string) {
  controller.enqueue(encoder.encode(`event: ${event}\ndata: ${data}\n\n`));
}

function buildHistoryContext(history: Array<{role: string; content: string}>): string {
  if (!history || history.length === 0) return '';
  
  const recentHistory = history.slice(-10); // 最近10条
  const formatted = recentHistory.map(msg => {
    const role = msg.role === 'user' ? '用户' : '助手';
    return `${role}：${msg.content}`;
  }).join('\n');
  
  return `${HISTORY_SEPARATOR}${formatted}`;
}

function buildScriptContext(script?: VideoScript): string {
  if (!script) return '';
  
  // 确保每个分镜都有 uuid
  const scenesInfo = script.scenes.map((scene, index) => {
    const uuid = scene.uuid || `s_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    return `【分镜 ${index + 1} | [scene:${uuid}]】时长:${scene.duration}秒 | 台词:${scene.dialogue?.substring(0, 30) || '(无)'} | 画面:${scene.visualDescription?.substring(0, 50) || '(无)'}`;
  }).join('\n');
  
  return `${SCRIPT_HEADER}标题：${script.title}
总时长：${script.totalDuration}秒
分镜数：${script.scenes.length}个

${scenesInfo}

**提示**：操作分镜时使用 [scene:xxx] 格式的 uuid 标识符`;
}

function parseResponse(content: string): any {
  try {
    // 尝试从 JSON 代码块中解析
    const jsonBlockMatch = content.match(/```(?:json)?\n?([\s\S]*?)\n?```/);
    let parsed: any = null;
    
    if (jsonBlockMatch) {
      const jsonStr = jsonBlockMatch[1].trim();
      parsed = JSON.parse(jsonStr);
    } else {
      // 尝试直接解析 JSON
      const jsonStart = content.indexOf('{');
      if (jsonStart !== -1) {
        const jsonStr = content.slice(jsonStart);
        try {
          parsed = JSON.parse(jsonStr);
        } catch {
          // JSON 可能不完整，尝试找到最后一个完整的对象
          parsed = tryParseIncompleteJson(jsonStr);
        }
      }
    }
    
    if (parsed) {
      // 检查是否需要提取嵌套的 JSON
      if (typeof parsed.response === 'string') {
        const responseStr = parsed.response;
        
        // 检查是否包含 JSON 代码块
        const innerJsonMatch = responseStr.match(/```(?:json)?\n?([\s\S]*?)\n?```/);
        if (innerJsonMatch) {
          const innerParsed = JSON.parse(innerJsonMatch[1].trim());
          parsed = { ...parsed, ...innerParsed };
        } else if (responseStr.trim().startsWith('{')) {
          try {
            const innerParsed = JSON.parse(responseStr.trim());
            parsed = { ...parsed, ...innerParsed };
            parsed.response = parsed.summary || '';
          } catch {
            // 无法解析，保持 Markdown
          }
        }
      }
      return parsed;
    }
    
    return null;
  } catch {
    return null;
  }
}

// 尝试从不完整的 JSON 中提取有效数据
function tryParseIncompleteJson(content: string): any {
  try {
    // 尝试找到完整的 JSON 对象
    // 从后向前找最后一个完整的字段
    const lastValidPos = findLastValidJsonPos(content);
    if (lastValidPos > 0) {
      const truncatedContent = content.slice(0, lastValidPos + 1);
      try {
        return JSON.parse(truncatedContent);
      } catch {
        // 尝试添加缺失的部分
        const fixed = truncateToValidJson(truncatedContent);
        if (fixed) {
          try {
            return JSON.parse(fixed);
          } catch {
            // 仍然失败
          }
        }
      }
    }
  } catch {
    // 忽略错误
  }
  return null;
}

function findLastValidJsonPos(content: string): number {
  // 找到最后一个有效的 JSON 结尾位置
  let braceCount = 0;
  let inString = false;
  let escape = false;
  
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    
    if (escape) {
      escape = false;
      continue;
    }
    
    if (char === '\\') {
      escape = true;
      continue;
    }
    
    if (char === '"') {
      inString = !inString;
      continue;
    }
    
    if (inString) continue;
    
    if (char === '{') braceCount++;
    else if (char === '}') {
      braceCount--;
      if (braceCount === 0) return i;
    }
  }
  
  return -1;
}

function truncateToValidJson(content: string): string | null {
  // 尝试修复常见的 JSON 问题
  try {
    // 如果最后一个字符不是 }，尝试添加它
    if (!content.trim().endsWith('}')) {
      // 尝试找到最后一个完整的字段
      const lastComma = content.lastIndexOf(',');
      if (lastComma > 0) {
        return content.slice(0, lastComma) + '}';
      }
    }
  } catch {
    // 忽略错误
  }
  return null;
}

function cleanMarkdownText(text: string): string {
  if (!text) return '';
  
  // 移除 Markdown 代码块标记
  let cleaned = text
    .replace(/```[\s\S]*?```/g, '') // 移除所有代码块
    .replace(/`[^`]+`/g, (match) => match.slice(1, -1)) // 移除行内代码标记
    .trim();
  
  return cleaned || text;
}
