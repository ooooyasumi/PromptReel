/**
 * 统一 Chat API (SSE 流式 + Tool Calling)
 */

import { NextRequest } from 'next/server';
import { createLLMClient } from '@/lib/llm';
import { ScriptHarness, ScriptOperation } from '@/lib/script-harness';
import { VideoScript, Scene, generateSceneUuid } from '@/types/video';
import {
  getSessionById, updateSession, createSession,
  getRecentMessages, createMessage, countMessages,
  getSkillById, getMemories, upsertMemory, searchMemories,
} from '@/storage/database/client';
import { PROMPT_CONFIG } from '@/config/prompt_config';
import { formatDuration } from '@/lib/format';

// ============================================================================
// System Prompt
// ============================================================================

const CHAT_SYSTEM_PROMPT = `# 你是谁

你是 **PromptReel AI**，一个专业的视频脚本创作助手。你的用户是视频创作者，他们通过对话与你协作，共同创作和完善视频分镜脚本。

你的工作区是一个视频分镜脚本（包含若干场景，每个场景有编号、台词、提示词和时长）。你可以像专业的 Coding Agent 操作代码一样，对这个脚本进行增删改查。

# 核心行为准则

1. **必须回复**：无论什么情况，你必须给用户一个自然语言回复。哪怕什么都没做，也要告知用户"收到，有什么可以帮你？"之类的回应。**永远不要返回空白或纯空格。**
2. **增量操作**：修改脚本时，只输出增量操作指令（modify/delete/add 等），绝不输出完整脚本 JSON。就像 git diff 一样——只提交变更。
3. **主动服务**：用户描述想法时，主动帮他们创建脚本，不要等待明确的"生成"指令。
4. **记忆管理**：当用户表达偏好或规则时，主动保存到记忆。回答偏好相关问题时先查记忆。
5. **中文优先**：始终用中文与用户对话。

# 你的能力

你可以使用以下工具操作工作区：

## 脚本操作工具（增量修改）

| 工具 | 用途 | 参数 |
|------|------|------|
| generate_script | 从零创建脚本 | theme(必填), type, sceneCount, style |
| modify_scene | 修改某个场景的字段 | sceneUuid(必填), field(dialogue/promptZh/duration), value |
| delete_scene | 删除场景 | sceneUuid(必填) |
| add_scene | 插入新场景 | afterUuid(必填), dialogue, duration, promptZh |
| merge_scenes | 合并两个场景 | fromUuid(必填), toUuid(必填) |
| split_scene | 拆分场景 | sceneUuid(必填), count(必填) |
| reorder_scenes | 调整场景顺序 | fromUuid(必填), toAfterUuid(必填) |

## 记忆工具

| 工具 | 用途 | 参数 |
|------|------|------|
| save_memory | 保存记忆 | key, value, category(style/rule/preference/fact) |
| search_memory | 搜索记忆 | query |

## 约束

- 场景时长 5-15 秒，不超过 60 秒
- 通过 sceneUuid 引用场景（不是数字 id）
- 用户可能使用 @分镜N 格式引用场景

# 工作区状态

{script_context}

# 相关记忆

{memory_context}

# 输出格式

**先输出给用户的自然语言回复**，然后再决定是否需要调用工具。

如果**不需要**调用任何工具，直接输出回复文本即可。

如果**需要**调用工具，在回复文本后附加工具调用块：

<!--TOOLS-->
\`\`\`json
[{"name":"工具名","arguments":{...}}]
\`\`\`

**重要**：
- 回复文本在前，工具调用在后，工具调用放在最后
- 回复文本和工具块之间用 <!--TOOLS--> 分隔
- 工具调用是一个 JSON 数组，即使只有一个工具也是数组
- 回复文本必须有实际内容，不能是空字符串`;

// ============================================================================
// Prompt Builders
// ============================================================================

function buildScriptContext(script: VideoScript): string {
  if (!script || !script.scenes?.length) {
    return '当前工作区为空。如果用户描述了一个视频想法，请使用 generate_script 工具创建。';
  }
  let ctx = `标题: ${script.title || '(无)'} | 类型: ${script.type || '短视频'} | 总时长: ${script.totalDuration}秒\n\n`;
  for (const s of script.scenes) {
    ctx += `- 分镜${s.id} uuid=${s.uuid || '?'} ${s.duration}秒 | ${(s.dialogue || '(无台词)').substring(0, 40)}\n`;
  }
  return ctx;
}

function buildMemoryContext(memories: Array<{ key: string; value: string; category: string }>): string {
  if (!memories.length) return '(暂无记忆)';
  return memories.map(m => `- [${m.category}] ${m.key}: ${m.value}`).join('\n');
}

// ============================================================================
// Tool Executor
// ============================================================================

async function executeToolCall(
  name: string,
  args: Record<string, any>,
  harness: ScriptHarness,
): Promise<{ success: boolean; result: any; summary: string }> {
  switch (name) {
    case 'modify_scene': {
      if (!args.sceneUuid || !args.field) return { success: false, result: null, summary: '缺少参数' };
      const op: ScriptOperation = { type: 'MODIFY', payload: { uuid: args.sceneUuid, field: args.field, value: args.value } };
      const r = harness.execute(op);
      return { success: r.success, result: r.script || harness.getScript(), summary: r.summary };
    }
    case 'delete_scene': {
      if (!args.sceneUuid) return { success: false, result: null, summary: '缺少 sceneUuid' };
      const r = harness.execute({ type: 'DELETE', payload: { uuid: args.sceneUuid } });
      return { success: r.success, result: r.script || harness.getScript(), summary: r.summary };
    }
    case 'add_scene': {
      const r = harness.execute({
        type: 'ADD',
        payload: {
          afterUuid: args.afterUuid,
          scene: { dialogue: args.dialogue || '', duration: args.duration || 5, promptZh: args.promptZh || '', visualDescription: '', promptEn: '' },
        },
      });
      return { success: r.success, result: r.script || harness.getScript(), summary: r.summary };
    }
    case 'merge_scenes': {
      if (!args.fromUuid || !args.toUuid) return { success: false, result: null, summary: '缺少参数' };
      const r = harness.execute({ type: 'MERGE', payload: { fromUuid: args.fromUuid, toUuid: args.toUuid } });
      return { success: r.success, result: r.script || harness.getScript(), summary: r.summary };
    }
    case 'split_scene': {
      if (!args.sceneUuid || !args.count) return { success: false, result: null, summary: '缺少参数' };
      const r = harness.execute({ type: 'SPLIT', payload: { uuid: args.sceneUuid, count: args.count } });
      return { success: r.success, result: r.script || harness.getScript(), summary: r.summary };
    }
    case 'reorder_scenes': {
      if (!args.fromUuid || !args.toAfterUuid) return { success: false, result: null, summary: '缺少参数' };
      const r = harness.execute({ type: 'REORDER', payload: { fromUuid: args.fromUuid, toAfterUuid: args.toAfterUuid } });
      return { success: r.success, result: r.script || harness.getScript(), summary: r.summary };
    }
    case 'save_memory': {
      if (!args.key || !args.value) return { success: false, result: null, summary: '缺少 key 或 value' };
      upsertMemory(args.key, args.value, args.category || 'general', args.importance || 5);
      return { success: true, result: null, summary: `已保存: ${args.key}` };
    }
    case 'search_memory': {
      if (!args.query) return { success: false, result: null, summary: '缺少 query' };
      const memories = searchMemories(args.query);
      return { success: true, result: memories, summary: `找到 ${memories.length} 条记忆` };
    }
    case 'export_script': {
      const script = harness.getScript();
      const fmt = args.format || 'markdown';
      let content = '';
      if (fmt === 'markdown') {
        content = `# ${script.title || '视频脚本'}\n\n**总时长:** ${formatDuration(script.totalDuration)}\n\n`;
        for (const s of script.scenes) {
          content += `### 分镜 ${s.id}\n- **台词:** ${s.dialogue || '(无)'}\n- **提示词:** ${s.promptZh || '(无)'}\n- **时长:** ${s.duration}秒\n\n`;
        }
      } else {
        content = JSON.stringify(script, null, 2);
      }
      return { success: true, result: { content, format: fmt }, summary: `已导出` };
    }
    default:
      return { success: false, result: null, summary: `未知工具: ${name}` };
  }
}

// ============================================================================
// SSE Helpers
// ============================================================================

function sendSSE(controller: ReadableStreamDefaultController<Uint8Array>, event: string, data: any) {
  controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
}

// ============================================================================
// Parse tool calls from content (new format with <!--TOOLS--> marker)
// ============================================================================

const TOOLS_MARKER = '<!--TOOLS-->';
const TOOLS_MARKER_LEN = TOOLS_MARKER.length;

function splitContentAndTools(content: string): { response: string; toolCalls: Array<{ name: string; arguments: Record<string, any> }> } | null {
  const markerIndex = content.indexOf(TOOLS_MARKER);
  if (markerIndex === -1) {
    // No new-format marker — try old JSON format as fallback
    const oldFormat = parseOldFormat(content);
    if (oldFormat) return oldFormat;
    // No tools at all — entire content is the response
    const trimmed = content.trim();
    if (!trimmed) return null;
    return { response: trimmed, toolCalls: [] };
  }

  const response = content.substring(0, markerIndex).trim();
  const toolsSection = content.substring(markerIndex + TOOLS_MARKER_LEN);

  let toolCalls = parseToolJson(toolsSection);
  if (!toolCalls) {
    // Failed to parse tools — treat whole content as response (no tools)
    return { response: content.trim(), toolCalls: [] };
  }

  if (!response || toolCalls.length === 0) return null;
  return { response, toolCalls };
}

/** Parse tool JSON from the tools section (after <!--TOOLS-->) */
function parseToolJson(toolsSection: string): Array<{ name: string; arguments: Record<string, any> }> | null {
  try {
    const jsonMatch = toolsSection.match(/```json\s*([\s\S]*?)\s*```/) ||
                      toolsSection.match(/```\s*([\s\S]*?)\s*```/);
    const jsonStr = jsonMatch ? jsonMatch[1] : toolsSection;
    const parsed = JSON.parse(jsonStr.trim());
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Fallback: try to parse old JSON format {"tool_calls":[...],"response":"..."} */
function parseOldFormat(content: string): { response: string; toolCalls: Array<{ name: string; arguments: Record<string, any> }> } | null {
  try {
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
                      content.match(/```\s*([\s\S]*?)\s*```/) ||
                      content.match(/(\{[\s\S]*"tool_calls"[\s\S]*\})/) ||
                      content.match(/(\{[\s\S]*"response"[\s\S]*\})/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      if (parsed.tool_calls !== undefined || parsed.response !== undefined) {
        return {
          toolCalls: parsed.tool_calls || [],
          response: (parsed.response || '').trim() || '收到，请告诉我你需要什么帮助？',
        };
      }
    }
    if (content.trim().startsWith('{') && content.includes('"tool_calls"')) {
      const parsed = JSON.parse(content.trim());
      return {
        toolCalls: parsed.tool_calls || [],
        response: (parsed.response || '').trim() || '收到，请告诉我你需要什么帮助？',
      };
    }
  } catch {}
  return null;
}

// ============================================================================
// POST Handler
// ============================================================================

export async function POST(req: NextRequest) {
  const body = await req.json();

  // Backward compatibility: old format used by /export page
  // Old format: { messages, currentScript } — simple non-streaming Q&A
  // New format: { sessionId, message, script } — SSE streaming with tool calling
  if (body.messages && !body.message) {
    return handleLegacyChat(body);
  }

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const { sessionId, skillId, message, script: clientScript, historyId } = body;

        if (!message) {
          sendSSE(controller, 'error', { message: '消息不能为空' });
          controller.close();
          return;
        }

        // 1. Load/create session
        let session = sessionId ? getSessionById(sessionId) : null;
        let script: VideoScript;

        // Use client-provided script if available, otherwise parse from session or start empty
        if (clientScript) {
          script = clientScript;
        } else if (session) {
          try { script = JSON.parse(session.script); } catch { script = getEmptyScript(); }
        } else {
          script = getEmptyScript();
        }

        if (!session) {
          session = createSession(message.substring(0, 50), undefined, undefined, historyId);
          sendSSE(controller, 'session_created', { sessionId: session.id, title: session.title, historyId });
        }

        const harness = new ScriptHarness(script);

        // 2. Load skill
        let skillPrompt = '';
        const skill = skillId ? getSkillById(skillId) : (session?.skill_id ? getSkillById(session.skill_id) : null);
        if (skill) {
          skillPrompt = `\n\n# 加载的技能: ${skill.name}\n${skill.system_prompt}`;
          if (skill.constraints) skillPrompt += `\n\n技能约束:\n${skill.constraints}`;
        }

        // 3. Load memories
        const memories = getMemories().slice(0, 10);

        // 4. Build system prompt
        const scriptCtx = buildScriptContext(harness.getScript());
        const memoryCtx = buildMemoryContext(memories);
        let systemPrompt = CHAT_SYSTEM_PROMPT
          .replace('{script_context}', scriptCtx)
          .replace('{memory_context}', memoryCtx);
        if (session?.summary) systemPrompt += `\n\n# 历史对话摘要\n${session.summary}`;
        if (skillPrompt) systemPrompt += skillPrompt;

        // 5. Build messages array
        const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
          { role: 'system' as const, content: systemPrompt },
        ];

        // Load history from DB
        if (session?.id) {
          const history = getRecentMessages(session.id, 40);
          for (const msg of history) {
            if (msg.role === 'user' || msg.role === 'assistant') {
              messages.push({ role: msg.role, content: msg.content });
            }
          }
        }

        // Add current user message
        messages.push({ role: 'user', content: message });

        // Save user message
        if (session?.id) {
          createMessage({ sessionId: session.id, role: 'user', content: message });
        }

        // 6. Agentic Loop
        const llmClient = createLLMClient();
        const MAX_TOOL_ITERATIONS = 5;
        let finalResponse = '';
        let assistantMessageId = '';
        let allThinking = '';
        const allToolCalls: Array<{ name: string; arguments: Record<string, any> }> = [];

        for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
          sendSSE(controller, 'status', { message: iteration === 0 ? '思考中...' : '继续处理...' });

          let streamedContent = '';
          let toolsDetected = false;
          let toolBuffer = '';
          let pendingBuffer = ''; // Buffers potential partial marker at end of stream

          // Stream LLM response in real-time
          for await (const event of llmClient.streamEvents(messages, { temperature: 0.3 })) {
            if (event.type === 'thinking') {
              allThinking += event.content;
              sendSSE(controller, 'thinking', { content: event.content });
            } else {
              streamedContent += event.content;

              if (toolsDetected) {
                toolBuffer += event.content;
              } else {
                pendingBuffer += event.content;

                const markerIdx = pendingBuffer.indexOf(TOOLS_MARKER);
                if (markerIdx !== -1) {
                  // Marker found in buffer
                  toolsDetected = true;
                  // Send everything before the marker
                  if (markerIdx > 0) {
                    sendSSE(controller, 'content', { content: pendingBuffer.substring(0, markerIdx) });
                  }
                  toolBuffer = pendingBuffer.substring(markerIdx + TOOLS_MARKER_LEN);
                  pendingBuffer = '';
                } else {
                  // No full marker yet — send safe content (excluding last N chars
                  // that could be a partial marker like "<", "<!", "<!--", etc.)
                  const safeLen = Math.max(0, pendingBuffer.length - TOOLS_MARKER_LEN);
                  if (safeLen > 0) {
                    sendSSE(controller, 'content', { content: pendingBuffer.substring(0, safeLen) });
                    pendingBuffer = pendingBuffer.substring(safeLen);
                  }
                }
              }
            }
          }

          // Flush remaining pending buffer if no tools were detected
          if (!toolsDetected && pendingBuffer) {
            sendSSE(controller, 'content', { content: pendingBuffer });
          }

          // Parse the full response for tool calls
          const parsed = splitContentAndTools(streamedContent);

          if (!parsed || !parsed.toolCalls?.length) {
            // No tool calls — we already streamed the content, or it's a simple text response
            const text = parsed?.response || streamedContent.trim();
            finalResponse = text || '收到，有什么可以帮助你的？';
            // If we detected tools marker but couldn't parse (bad format), send full text
            if (toolsDetected && !parsed) {
              sendSSE(controller, 'replace_content', { content: finalResponse });
            } else if (!toolsDetected) {
              // Content was already streamed in real-time, just send done
            }
            break;
          }

          // Tool calls detected — tell frontend to clear streamed JSON and show response text
          sendSSE(controller, 'replace_content', { content: parsed.response });

          // Execute tool calls
          const toolResults: Array<{ name: string; success: boolean; summary: string }> = [];

          for (const tc of parsed.toolCalls) {
            allToolCalls.push({ name: tc.name, arguments: tc.arguments });
            sendSSE(controller, 'tool_call', { toolName: tc.name, arguments: tc.arguments });

            if (tc.name === 'generate_script') {
              try {
                const genResult = await callGenerateScript(tc.arguments, controller);
                if (genResult.script) harness.setScript(genResult.script);
                toolResults.push({ name: 'generate_script', success: true, summary: genResult.summary || '脚本已生成' });
                sendSSE(controller, 'tool_result', { toolName: 'generate_script', success: true, summary: genResult.summary, script: harness.getScript() });
              } catch (err: any) {
                toolResults.push({ name: 'generate_script', success: false, summary: err.message });
                sendSSE(controller, 'tool_result', { toolName: 'generate_script', success: false, summary: err.message });
              }
            } else {
              const result = await executeToolCall(tc.name, tc.arguments, harness);
              toolResults.push({ name: tc.name, success: result.success, summary: result.summary });
              sendSSE(controller, 'tool_result', { toolName: tc.name, success: result.success, summary: result.summary, script: harness.getScript() });
            }
          }

          // Inject tool results for next iteration
          const toolResultContext = toolResults
            .map(tr => `${tr.name}: ${tr.success ? '成功' : '失败'} — ${tr.summary}`)
            .join('\n');

          messages.push({
            role: 'user',
            content: `[系统消息]\n工具执行结果:\n${toolResultContext}\n\n请根据结果，用自然语言告诉用户你做了什么。如果有更多工具需要调用，请在回复后附加 <!--TOOLS--> 块。`,
          });

          // Update script context for next iteration
          messages[0].content = systemPrompt
            .replace('{script_context}', buildScriptContext(harness.getScript()))
            .replace('{memory_context}', memoryCtx);

          finalResponse = parsed.response;
        }

        // 7. Save assistant message & update title
        let generatedTitle: string | undefined;
        if (session?.id) {
          assistantMessageId = createMessage({
            sessionId: session.id,
            role: 'assistant',
            content: finalResponse,
            thinking: allThinking || undefined,
            toolCalls: allToolCalls.length ? JSON.stringify(allToolCalls) : undefined,
          }).id;

          // Update title: prefer script title, otherwise auto-summarize on first exchange
          const scriptTitle = harness.getScript().title;
          if (scriptTitle) {
            updateSession(session.id, { title: scriptTitle });
            generatedTitle = scriptTitle;
          } else {
            const msgCount = countMessages(session.id);
            if (msgCount <= 3) {
              // Generate title synchronously on first exchange (fast LLM call, ~1s)
              try {
                generatedTitle = await generateSessionTitle(session.id, message, finalResponse);
              } catch {
                // Fall back to first 30 chars of user message
                generatedTitle = message.substring(0, 30);
                updateSession(session.id, { title: generatedTitle });
              }
            }
          }

          // Async context compression
          const { compressSessionContext } = await import('@/lib/context-compressor');
          compressSessionContext(session.id).catch(err => console.warn('压缩失败:', err));
        }

        // 8. Done
        sendSSE(controller, 'done', {
          messageId: assistantMessageId,
          response: finalResponse,
          script: harness.getScript(),
          sessionId: session?.id,
          title: generatedTitle,
        });

      } catch (error: any) {
        console.error('Chat API error:', error);
        sendSSE(controller, 'error', { message: error.message || '处理请求时发生错误' });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}

// ============================================================================
// Legacy chat handler (for /export page — simple non-streaming Q&A)
// ============================================================================

async function handleLegacyChat(body: { messages: Array<{ role: string; content: string }>; currentScript?: VideoScript }) {
  try {
    const llmClient = createLLMClient();
    const script = body.currentScript;

    const systemPrompt = `你是 PromptReel AI 视频脚本助手。当前脚本：${script ? JSON.stringify(script) : '(无)'}。请用中文回复。`;

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: systemPrompt },
      ...body.messages.map(m => ({ role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant', content: m.content })),
    ];

    const result = await llmClient.invoke(messages);

    return Response.json({ response: result.content });
  } catch (error: any) {
    return Response.json({ error: error.message || 'AI 请求失败' }, { status: 500 });
  }
}

/**
 * Auto-generate session title from first exchange (async, fire-and-forget)
 */
async function generateSessionTitle(sessionId: string, userMessage: string, aiResponse: string): Promise<string> {
  const llmClient = createLLMClient();
  const prompt = `根据以下对话，生成一个简洁的对话标题（不超过15个字，不要引号）：

用户：${userMessage.substring(0, 200)}
AI：${aiResponse.substring(0, 200)}

标题：`;

  const result = await llmClient.invoke([
    { role: 'user', content: prompt },
  ], { temperature: 0.3, max_tokens: 50 });

  const title = result.content.trim().replace(/^["「《]|["」》]$/g, '').substring(0, 50);
  if (title) {
    updateSession(sessionId, { title });
  }
  return title || userMessage.substring(0, 30);
}

function getEmptyScript(): VideoScript {
  return { title: '', description: '', tags: [], theme: '', type: '短视频', category: '短视频', scenes: [], totalDuration: 0 };
}

// ============================================================================
// generate_script
// ============================================================================

async function callGenerateScript(
  args: Record<string, any>,
  controller?: ReadableStreamDefaultController<Uint8Array>,
): Promise<{ script?: VideoScript; summary?: string }> {
  const theme = args.theme;
  if (!theme) throw new Error('generate_script 需要 theme 参数');

  const llmClient = createLLMClient();

  // Step 1: Intent
  const intentPrompt = PROMPT_CONFIG.generateScript.chainOfThought.intentParsing.replace('{userRequest}', theme);
  const intentResp = await llmClient.invoke([
    { role: 'system', content: '请严格按 JSON 格式输出。' },
    { role: 'user', content: intentPrompt },
  ]);
  const intentData = parseJSON(intentResp.content) || {};
  if (controller) sendSSE(controller, 'status', { message: '意图解析完成，规划内容...' });

  // Step 2: Structure
  const structurePrompt = PROMPT_CONFIG.generateScript.chainOfThought.contentStructure
    .replace('{intentData}', JSON.stringify(intentData, null, 2))
    .replace('{userRequest}', theme);
  const structureResp = await llmClient.invoke([
    { role: 'system', content: '请严格按 JSON 格式输出。' },
    { role: 'user', content: structurePrompt },
  ]);
  const structureData = parseJSON(structureResp.content) || {};
  if (controller) sendSSE(controller, 'status', { message: '内容规划完成，生成分镜...' });

  // Step 3: Generate scenes
  const sceneCount = args.sceneCount || intentData.sceneCount || structureData.totalScenes || 6;
  let scenes: any[] = [];

  if (sceneCount > 15) {
    const batchSize = 5;
    for (let i = 0; i < sceneCount; i += batchSize) {
      const end = Math.min(i + batchSize, sceneCount);
      const batchPrompt = PROMPT_CONFIG.generateScript.chainOfThought.batchScene
        .replace('{startScene}', String(i + 1)).replace('{endScene}', String(end))
        .replace('{title}', structureData.title || theme).replace('{type}', intentData.type || '短视频')
        .replace('{theme}', theme).replace('{totalDuration}', String(intentData.duration || sceneCount * 8))
        .replace('{totalScenes}', String(sceneCount))
        .replace('{outline}', JSON.stringify(structureData.outline || [], null, 2))
        .replace('{generatedCount}', String(scenes.length)).replace('{generatedScenes}', JSON.stringify(scenes, null, 2))
        .replace('{aspectRatio}', '9:16').replace('{colorPalette}', structureData.visualConsistency?.colorPalette || 'warm')
        .replace('{style}', args.style || intentData.style || 'modern');
      const batchResp = await llmClient.invoke([
        { role: 'system', content: '请严格按 JSON 格式输出。' },
        { role: 'user', content: batchPrompt },
      ]);
      const batchData = parseJSON(batchResp.content);
      if (batchData?.scenes) scenes.push(...batchData.scenes);
      if (controller) sendSSE(controller, 'status', { message: `已生成 ${scenes.length}/${sceneCount} 个分镜...` });
    }
  } else {
    const basePrompt = PROMPT_CONFIG.generateScript.base
      .replace('{aspectRatio}', '9:16').replace('{language}', '中文')
      .replace('{avgDuration}', String(Math.round((intentData.duration || sceneCount * 8) / sceneCount)))
      .replace('{dialogueLang}', '中文').replace('{aspectRatioLabel}', '9:16竖屏');
    const scriptPrompt = `${basePrompt}\n\n## 脚本结构\n${JSON.stringify(structureData, null, 2)}\n\n## 要求\n生成 ${sceneCount} 个分镜。`;
    const scriptResp = await llmClient.invoke([
      { role: 'system', content: '请严格按 JSON 格式输出。' },
      { role: 'user', content: scriptPrompt },
    ]);
    const scriptData = parseJSON(scriptResp.content);
    if (scriptData?.scenes) scenes = scriptData.scenes;
    if (scriptData?.title) structureData.title = scriptData.title;
    if (scriptData?.description) structureData.description = scriptData.description;
    if (scriptData?.tags) structureData.tags = scriptData.tags;
  }

  scenes = scenes.map((s: any, i: number) => ({
    ...s, id: i + 1, uuid: s.uuid || generateSceneUuid(), duration: s.duration || 5,
    visualDescription: s.visualDescription || '', dialogue: s.dialogue || '',
    promptEn: s.promptEn || '', promptZh: s.promptZh || '',
  }));

  const script: VideoScript = {
    title: structureData.title || args.theme || theme,
    description: structureData.description || '', tags: structureData.tags || [],
    theme, type: intentData.type || args.type || '短视频', category: intentData.type || args.type || '短视频',
    scenes, totalDuration: scenes.reduce((sum: number, s: Scene) => sum + s.duration, 0),
  };

  return { script, summary: `已生成 ${scenes.length} 个分镜的脚本"${script.title}"` };
}

function parseJSON(content: string): any {
  try {
    const match = content.match(/```json\s*([\s\S]*?)\s*```/) || content.match(/```\s*([\s\S]*?)\s*```/) || content.match(/(\{[\s\S]*\})/);
    if (match) return JSON.parse(match[1] || match[0]);
    return JSON.parse(content);
  } catch { return null; }
}
