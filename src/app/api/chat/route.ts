/**
 * 统一 Chat API (SSE 流式 + Tool Calling)
 *
 * 替代原有的分散聊天端点，提供 Claude Code 式的 agentic 体验。
 * 支持多轮 tool calling：LLM 返回 tool_call → 执行 → 结果注入 → LLM 继续。
 */

import { NextRequest } from 'next/server';
import { createLLMClient } from '@/lib/llm';
import { ScriptHarness, ScriptOperation } from '@/lib/script-harness';
import { VideoScript, Scene, generateSceneUuid } from '@/types/video';
import {
  getSessionById, updateSession,
  getRecentMessages, createMessage,
  getSkillById, getMemories, upsertMemory, searchMemories,
} from '@/storage/database/client';
import { PROMPT_CONFIG } from '@/config/prompt_config';
import { formatDuration } from '@/lib/format';

// ============================================================================
// System Prompt (Tool Calling 版)
// ============================================================================

const CHAT_SYSTEM_PROMPT = `你是 PromptReel 的 AI 视频脚本创作助手。你用 tool_calls 操作工作区（脚本），用 response 和用户对话。

## 关键规则：增量操作，绝不输出全量脚本

1. 你操作的是**服务端维护的完整脚本状态**，你只需要发出**增量操作指令**
2. **绝不**在 response 中输出完整 JSON 脚本，系统会处理状态同步
3. 就像程序员用 git diff 而非复制整个文件——你提交变更，系统应用变更
4. generate_script 是唯一可创建脚本的工具，创建后服务端自动保存

## 当前上下文

### 工作区状态
{script_context}

### 记忆
{memory_context}

## 可用工具

### 脚本操作（增量，只描述变化）

**modify_scene** — 修改某个场景的某个字段
参数：sceneUuid, field (dialogue/promptZh/duration), value
示例："把第3个分镜的对白改活泼" → modify_scene(sceneUuid="s_xxx", field="dialogue", value="...新对白...")

**delete_scene** — 删除场景
参数：sceneUuid

**add_scene** — 在指定位置后插入新场景
参数：afterUuid, dialogue, duration, promptZh

**merge_scenes** — 合并两个场景
参数：fromUuid, toUuid

**split_scene** — 拆分场景
参数：sceneUuid, count

**reorder_scenes** — 调整顺序
参数：fromUuid, toAfterUuid

### 知识工具

**generate_script** — 从零创建完整脚本（仅在无脚本时使用）
参数：theme, type, sceneCount, style

**save_memory** — 保存记忆
参数：key, value, category (style/rule/preference/fact)

**search_memory** — 搜索记忆
参数：query

## 输出格式

返回 JSON，tool_calls 是给系统的操作指令，response 是给用户的对话。**用户看不到 tool_calls，只看到 response。**

\`\`\`json
{
  "tool_calls": [
    { "name": "modify_scene", "arguments": { "sceneUuid": "s_xxx", "field": "dialogue", "value": "新的对白" } }
  ],
  "response": "已经把第3个分镜的对白改活泼了！现在的效果更轻快了。"
}
\`\`\`

纯问答时 tool_calls 为空数组：
\`\`\`json
{
  "tool_calls": [],
  "response": "第2个分镜讲的是..."
}
\`\`\`

## 场景时长约束
- 单个场景 5-15 秒，不超过 60 秒`;

// ============================================================================
// Tool Executor
// ============================================================================

async function executeToolCall(
  name: string,
  args: Record<string, any>,
  harness: ScriptHarness,
): Promise<{ success: boolean; result: any; summary: string }> {
  switch (name) {
    // ---- Script Operations (via ScriptHarness) ----
    case 'modify_scene': {
      if (!args.sceneUuid || !args.field) {
        return { success: false, result: null, summary: '缺少 sceneUuid 或 field 参数' };
      }
      const op: ScriptOperation = { type: 'MODIFY', payload: { uuid: args.sceneUuid, field: args.field, value: args.value } };
      const result = harness.execute(op);
      return { success: result.success, result: result.script || harness.getScript(), summary: result.summary };
    }
    case 'delete_scene': {
      if (!args.sceneUuid) return { success: false, result: null, summary: '缺少 sceneUuid 参数' };
      const result = harness.execute({ type: 'DELETE', payload: { uuid: args.sceneUuid } });
      return { success: result.success, result: result.script || harness.getScript(), summary: result.summary };
    }
    case 'add_scene': {
      const result = harness.execute({
        type: 'ADD',
        payload: {
          afterUuid: args.afterUuid,
          scene: {
            dialogue: args.dialogue || '',
            duration: args.duration || 5,
            visualDescription: args.visualDescription || '',
            promptEn: args.promptEn || '',
            promptZh: args.promptZh || '',
          },
        },
      });
      return { success: result.success, result: result.script || harness.getScript(), summary: result.summary };
    }
    case 'merge_scenes': {
      if (!args.fromUuid || !args.toUuid) return { success: false, result: null, summary: '缺少 fromUuid 或 toUuid 参数' };
      const result = harness.execute({ type: 'MERGE', payload: { fromUuid: args.fromUuid, toUuid: args.toUuid } });
      return { success: result.success, result: result.script || harness.getScript(), summary: result.summary };
    }
    case 'split_scene': {
      if (!args.sceneUuid || !args.count) return { success: false, result: null, summary: '缺少 sceneUuid 或 count 参数' };
      const result = harness.execute({ type: 'SPLIT', payload: { uuid: args.sceneUuid, count: args.count } });
      return { success: result.success, result: result.script || harness.getScript(), summary: result.summary };
    }
    case 'reorder_scenes': {
      if (!args.fromUuid || !args.toAfterUuid) return { success: false, result: null, summary: '缺少 fromUuid 或 toAfterUuid 参数' };
      const result = harness.execute({ type: 'REORDER', payload: { fromUuid: args.fromUuid, toAfterUuid: args.toAfterUuid } });
      return { success: result.success, result: result.script || harness.getScript(), summary: result.summary };
    }

    // ---- Knowledge / Memory ----
    case 'save_memory': {
      if (!args.key || !args.value) return { success: false, result: null, summary: '缺少 key 或 value 参数' };
      upsertMemory(args.key, args.value, args.category || 'general', args.importance || 5);
      return { success: true, result: null, summary: `已保存记忆: ${args.key}` };
    }
    case 'search_memory': {
      if (!args.query) return { success: false, result: null, summary: '缺少 query 参数' };
      const memories = searchMemories(args.query);
      return { success: true, result: memories, summary: `找到 ${memories.length} 条相关记忆` };
    }

    // ---- Export ----
    case 'export_script': {
      const script = harness.getScript();
      const fmt = args.format || 'markdown';
      let content = '';
      if (fmt === 'markdown') {
        content = `# ${script.title || '视频脚本'}\n\n**描述:** ${script.description || ''}\n**类型:** ${script.type || ''}\n**总时长:** ${formatDuration(script.totalDuration)}\n\n## 分镜列表\n\n`;
        for (const s of script.scenes) {
          content += `### 分镜 ${s.id} (${s.duration}秒)\n- **台词:** ${s.dialogue || '(无)'}\n- **视觉描述:** ${s.visualDescription || '(无)'}\n- **英文提示词:** ${s.promptEn || '(无)'}\n- **中文提示词:** ${s.promptZh || '(无)'}\n\n`;
        }
      } else {
        content = JSON.stringify(script, null, 2);
      }
      return { success: true, result: { content, format: fmt }, summary: `已导出为 ${fmt} 格式` };
    }

    default:
      return { success: false, result: null, summary: `未知工具: ${name}` };
  }
}

// ============================================================================
// Prompt Builders
// ============================================================================

function buildScriptContext(script: VideoScript): string {
  if (!script || !script.scenes?.length) {
    return '当前没有脚本。如果用户描述了一个视频想法，请使用 generate_script 工具创建。';
  }
  let ctx = `标题: ${script.title || '(无)'}\n`;
  ctx += `类型: ${script.type || ''}\n`;
  ctx += `总时长: ${script.totalDuration}秒 (${formatDuration(script.totalDuration)})\n`;
  ctx += `分镜数: ${script.scenes.length}\n\n`;
  for (const s of script.scenes) {
    ctx += `分镜${s.id}: uuid=${s.uuid || '?'} | ${s.duration}秒 | 台词: ${(s.dialogue || '(无)').substring(0, 50)}\n`;
  }
  return ctx;
}

function buildMemoryContext(memories: Array<{ key: string; value: string; category: string }>): string {
  if (!memories.length) return '(暂无相关记忆)';
  return memories.map(m => `- [${m.category}] ${m.key}: ${m.value}`).join('\n');
}

function parseToolCalls(content: string): { tool_calls: Array<{ name: string; arguments: Record<string, any> }>; response: string } | null {
  try {
    // 匹配 ```json ... ``` 块
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) ||
                      content.match(/```\s*([\s\S]*?)\s*```/) ||
                      content.match(/(\{[\s\S]*"tool_calls"[\s\S]*\})/) ||
                      content.match(/(\{[\s\S]*"response"[\s\S]*\})/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1] || jsonMatch[0]);
      if (parsed.tool_calls || parsed.response) {
        return {
          tool_calls: parsed.tool_calls || [],
          response: parsed.response || content,
        };
      }
    }

    // 检查是否是纯 JSON（没有 markdown 包装）
    if (content.trim().startsWith('{') && content.includes('"tool_calls"')) {
      const parsed = JSON.parse(content.trim());
      return {
        tool_calls: parsed.tool_calls || [],
        response: parsed.response || content,
      };
    }
  } catch {
    // JSON 解析失败，当作纯文本回复
  }
  return null;
}

// ============================================================================
// POST Handler
// ============================================================================

export async function POST(req: NextRequest) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const body = await req.json();
        const { sessionId, skillId, message } = body;

        if (!message) {
          sendSSE(controller, 'error', { message: '消息不能为空' });
          controller.close();
          return;
        }

        // 1. 加载 session（或创建新 session）
        let session = sessionId ? getSessionById(sessionId) : null;
        let script: VideoScript;
        let harness: ScriptHarness;

        if (session) {
          try {
            script = JSON.parse(session.script);
          } catch {
            script = { title: '', description: '', tags: [], theme: '', type: '短视频', category: '短视频', scenes: [], totalDuration: 0 };
          }
        } else {
          script = { title: '', description: '', tags: [], theme: '', type: '短视频', category: '短视频', scenes: [], totalDuration: 0 };
          // 为没有 session 的请求自动创建（兼容旧流程）
          const { createSession } = await import('@/storage/database/client');
          session = createSession(message.substring(0, 50));
          sendSSE(controller, 'session_created', { sessionId: session.id, title: session.title });
        }

        harness = new ScriptHarness(script);

        // 2. 加载 skill
        let skillPrompt = '';
        const skill = skillId ? getSkillById(skillId) : (session?.skill_id ? getSkillById(session.skill_id) : null);
        if (skill) {
          skillPrompt = `\n\n## 加载的技能: ${skill.name}\n${skill.system_prompt}`;
          if (skill.constraints) {
            skillPrompt += `\n\n技能约束:\n${skill.constraints}`;
          }
        }

        // 3. 加载记忆
        const recentMemories = getMemories();
        const topMemories = recentMemories.slice(0, 10);

        // 4. 构建 system prompt
        const scriptCtx = buildScriptContext(harness.getScript());
        const memoryCtx = buildMemoryContext(topMemories);

        let systemPrompt = CHAT_SYSTEM_PROMPT
          .replace('{script_context}', scriptCtx)
          .replace('{memory_context}', memoryCtx);

        // 注入上下文压缩摘要
        if (session?.summary) {
          systemPrompt += `\n\n## 对话历史摘要\n${session.summary}`;
        }

        if (skillPrompt) systemPrompt += skillPrompt;

        // 5. 构建消息数组
        const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
          { role: 'system' as const, content: systemPrompt },
        ];

        // 加载历史消息（如果有 session）
        if (session?.id) {
          const history = getRecentMessages(session.id, 30);
          for (const msg of history) {
            if (msg.role === 'user' || msg.role === 'assistant') {
              messages.push({ role: msg.role, content: msg.content });
            }
          }
        }

        // 添加当前用户消息
        messages.push({ role: 'user', content: message });

        // 保存用户消息
        if (session?.id) {
          createMessage({ sessionId: session.id, role: 'user', content: message });
        }

        // 6. Agentic Loop (max 5 iterations)
        const llmClient = createLLMClient();
        const MAX_TOOL_ITERATIONS = 5;
        let finalResponse = '';
        let assistantMessageId = '';
        let allThinking = '';
        const allToolCalls: Array<{ name: string; arguments: Record<string, any> }> = [];

        for (let iteration = 0; iteration < MAX_TOOL_ITERATIONS; iteration++) {
          sendSSE(controller, 'status', { message: iteration === 0 ? '思考中...' : '继续处理...' });

          // Buffer 完整 LLM 响应（不向前端流原始内容，避免暴露 JSON）
          let streamedContent = '';
          for await (const event of llmClient.streamEvents(messages, { temperature: 0.3 })) {
            if (event.type === 'thinking') {
              allThinking += event.content;
              sendSSE(controller, 'thinking', { content: event.content });
            } else {
              streamedContent += event.content;
            }
          }

          // 解析工具调用
          const parsed = parseToolCalls(streamedContent);

          if (!parsed || !parsed.tool_calls?.length) {
            // 纯文本回复 — 现在才向前端流式展示
            const text = parsed?.response || streamedContent;
            // Simulate streaming for smooth display
            for (let i = 0; i < text.length; i += 8) {
              sendSSE(controller, 'content', { content: text.slice(i, i + 8) });
            }
            finalResponse = text;
            break;
          }

          // 有工具调用 — 执行它们
          const toolResults: Array<{ name: string; success: boolean; summary: string }> = [];

          for (const tc of parsed.tool_calls) {
            allToolCalls.push({ name: tc.name, arguments: tc.arguments });
            sendSSE(controller, 'tool_call', { toolName: tc.name, arguments: tc.arguments });

            if (tc.name === 'generate_script') {
              try {
                const genResult = await callGenerateScript(tc.arguments, controller);
                if (genResult.script) harness.setScript(genResult.script);
                toolResults.push({ name: 'generate_script', success: true, summary: genResult.summary || '脚本已生成' });
                sendSSE(controller, 'tool_result', {
                  toolName: 'generate_script', success: true,
                  summary: genResult.summary, script: harness.getScript(),
                });
              } catch (err: any) {
                toolResults.push({ name: 'generate_script', success: false, summary: err.message });
                sendSSE(controller, 'tool_result', { toolName: 'generate_script', success: false, summary: err.message });
              }
            } else {
              const result = await executeToolCall(tc.name, tc.arguments, harness);
              toolResults.push({ name: tc.name, success: result.success, summary: result.summary });
              sendSSE(controller, 'tool_result', {
                toolName: tc.name, success: result.success, summary: result.summary,
                script: harness.getScript(),
              });
            }
          }

          // 将工具执行结果注入对话，让 LLM 继续
          const toolResultContext = toolResults
            .map(tr => `${tr.name}: ${tr.success ? '成功' : '失败'} — ${tr.summary}`)
            .join('\n');

          messages.push({
            role: 'user',
            content: `[工具执行结果——这是系统信息，用户看不到]\n${toolResultContext}\n\n请根据结果更新你的 response 给用户。只返回 response，不需要再调用已成功的工具。`,
          });

          // 更新工作区上下文
          messages[0].content = systemPrompt
            .replace('{script_context}', buildScriptContext(harness.getScript()))
            .replace('{memory_context}', memoryCtx);

          // 如果 parsed.response 有内容，流式展示给用户
          if (parsed.response) {
            for (let i = 0; i < parsed.response.length; i += 8) {
              sendSSE(controller, 'content', { content: parsed.response.slice(i, i + 8) });
            }
          }
          finalResponse = parsed.response;
        }

        // 7. 保存 assistant 消息
        if (session?.id) {
          assistantMessageId = createMessage({
            sessionId: session.id,
            role: 'assistant',
            content: finalResponse,
            thinking: allThinking || undefined,
            toolCalls: allToolCalls.length ? JSON.stringify(allToolCalls) : undefined,
          }).id;

          // 更新 session 的 script
          updateSession(session.id, {
            script: JSON.stringify(harness.getScript()),
            title: harness.getScript().title || session.title,
          });

          // 异步触发上下文压缩（不阻塞响应）
          const { compressSessionContext } = await import('@/lib/context-compressor');
          compressSessionContext(session.id).catch(err =>
            console.warn('上下文压缩失败:', err)
          );
        }

        // 8. 完成
        sendSSE(controller, 'done', {
          messageId: assistantMessageId,
          response: finalResponse,
          script: harness.getScript(),
          sessionId: session?.id,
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
// generate_script 调用内部生成管道
// ============================================================================

async function callGenerateScript(
  args: Record<string, any>,
  controller?: ReadableStreamDefaultController<Uint8Array>,
): Promise<{ script?: VideoScript; summary?: string }> {
  const theme = args.theme;
  if (!theme) throw new Error('generate_script 需要 theme 参数');

  const llmClient = createLLMClient();

  // Step 1: Intent parsing
  const intentPrompt = PROMPT_CONFIG.generateScript.chainOfThought.intentParsing
    .replace('{userRequest}', theme);
  const intentResp = await llmClient.invoke([
    { role: 'system', content: '你是一个专业的视频内容规划专家。请严格按 JSON 格式输出。' },
    { role: 'user', content: intentPrompt },
  ]);
  const intentData = parseJSON(intentResp.content) || {};
  if (controller) sendSSE(controller, 'status', { message: '意图解析完成，正在规划内容...' });

  // Step 2: Content structure
  const structurePrompt = PROMPT_CONFIG.generateScript.chainOfThought.contentStructure
    .replace('{intentData}', JSON.stringify(intentData, null, 2))
    .replace('{userRequest}', theme);
  const structureResp = await llmClient.invoke([
    { role: 'system', content: '你是一个专业的视频脚本规划专家。请严格按 JSON 格式输出。' },
    { role: 'user', content: structurePrompt },
  ]);
  const structureData = parseJSON(structureResp.content) || {};
  if (controller) sendSSE(controller, 'status', { message: '内容规划完成，正在生成分镜...' });

  // Step 3: Scene generation
  const sceneCount = args.sceneCount || intentData.sceneCount || structureData.totalScenes || 6;
  let scenes: any[] = [];

  if (sceneCount > 15) {
    // Batch generation for long scripts
    const batchSize = 5;
    for (let i = 0; i < sceneCount; i += batchSize) {
      const end = Math.min(i + batchSize, sceneCount);
      const batchPrompt = PROMPT_CONFIG.generateScript.chainOfThought.batchScene
        .replace('{startScene}', String(i + 1))
        .replace('{endScene}', String(end))
        .replace('{title}', structureData.title || theme)
        .replace('{type}', intentData.type || '短视频')
        .replace('{theme}', theme)
        .replace('{totalDuration}', String(intentData.duration || sceneCount * 8))
        .replace('{totalScenes}', String(sceneCount))
        .replace('{outline}', JSON.stringify(structureData.outline || [], null, 2))
        .replace('{generatedCount}', String(scenes.length))
        .replace('{generatedScenes}', JSON.stringify(scenes, null, 2))
        .replace('{aspectRatio}', '9:16')
        .replace('{colorPalette}', structureData.visualConsistency?.colorPalette || 'warm')
        .replace('{style}', intentData.style || args.style || structureData.visualConsistency?.style || 'modern');
      const batchResp = await llmClient.invoke([
        { role: 'system', content: '你是一个专业的视频脚本创作专家。请严格按 JSON 格式输出。' },
        { role: 'user', content: batchPrompt },
      ]);
      const batchData = parseJSON(batchResp.content);
      if (batchData?.scenes) scenes.push(...batchData.scenes);
      if (controller) sendSSE(controller, 'status', { message: `已生成 ${scenes.length}/${sceneCount} 个分镜...` });
    }
  } else {
    const basePrompt = PROMPT_CONFIG.generateScript.base
      .replace('{aspectRatio}', '9:16')
      .replace('{language}', '中文')
      .replace('{avgDuration}', String(Math.round((intentData.duration || sceneCount * 8) / sceneCount)))
      .replace('{dialogueLang}', '中文')
      .replace('{aspectRatioLabel}', '9:16竖屏');
    const scriptPrompt = `${basePrompt}\n\n## 脚本结构\n${JSON.stringify(structureData, null, 2)}\n\n## 生成要求\n生成 ${sceneCount} 个分镜，风格: ${intentData.style || args.style || '温暖明亮'}。`;
    const scriptResp = await llmClient.invoke([
      { role: 'system', content: '你是一个专业的视频脚本创作专家。请严格按 JSON 格式输出。' },
      { role: 'user', content: scriptPrompt },
    ]);
    const scriptData = parseJSON(scriptResp.content);
    if (scriptData?.scenes) scenes = scriptData.scenes;
    if (scriptData?.title) structureData.title = scriptData.title;
    if (scriptData?.description) structureData.description = scriptData.description;
    if (scriptData?.tags) structureData.tags = scriptData.tags;
  }

  // Reindex and assign UUIDs
  scenes = scenes.map((s: any, i: number) => ({
    ...s,
    id: i + 1,
    uuid: s.uuid || generateSceneUuid(),
    duration: s.duration || 5,
    visualDescription: s.visualDescription || '',
    dialogue: s.dialogue || '',
    promptEn: s.promptEn || '',
    promptZh: s.promptZh || '',
  }));

  const script: VideoScript = {
    title: structureData.title || args.theme || theme,
    description: structureData.description || '',
    tags: structureData.tags || [],
    theme: theme,
    type: intentData.type || args.type || '短视频',
    category: intentData.type || args.type || '短视频',
    scenes,
    totalDuration: scenes.reduce((sum: number, s: Scene) => sum + s.duration, 0),
  };

  return { script, summary: `已生成 ${scenes.length} 个分镜的脚本"${script.title}"` };
}

function parseJSON(content: string): any {
  try {
    const match = content.match(/```json\s*([\s\S]*?)\s*```/) ||
                  content.match(/```\s*([\s\S]*?)\s*```/) ||
                  content.match(/(\{[\s\S]*\})/);
    if (match) return JSON.parse(match[1] || match[0]);
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function sendSSE(controller: ReadableStreamDefaultController<Uint8Array>, event: string, data: any) {
  controller.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
}
