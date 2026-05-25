import { NextRequest, NextResponse } from 'next/server';
import { createLLMClient } from '@/lib/llm';
import {
  PROMPT_CONFIG,
  DEFAULT_STYLE_PROMPT,
  BASE_PROMPT,
  INTENT_PARSING_PROMPT,
  CONTENT_STRUCTURE_PROMPT,
  BATCH_SCENE_GENERATION_PROMPT,
} from '@/config/prompt_config';
import { VideoScript, Scene, generateSceneUuid } from '@/types/video';

// 长脚本批次大小配置
const LONG_SCRIPT_BATCH_SIZE = 5; // 每批生成5个分镜
const LONG_SCRIPT_MAX_SCENES = 100; // 最大分镜数
const LONG_SCRIPT_THRESHOLD = 15; // 超过此数量启用分批生成

// 生成脚本请求
interface GenerateScriptRequest {
  theme: string;
  totalScenes?: number; // 可选：指定分镜数量（强制长脚本模式）
  style?: string;
  customRequirements?: string;
  agentId?: string;
  stream?: boolean; // 是否启用流式输出
  useChainOfThought?: boolean; // 是否启用泛化思维链
}

// 意图解析结果
interface IntentData {
  type: string;
  duration: number;
  sceneCount: number;
  structure: string;
  structureDetails: string;
  style: string;
  keyElements: {
    characters: string;
    scenes: string;
    atmosphere: string;
    special: string;
  };
  generationStrategy: {
    mode: 'single' | 'batch';
    reason: string;
    batchSize: number;
  };
  planningNote: string;
}

/**
 * 生成脚本 API
 * 
 * 泛化思维链流程：
 * 1. 意图解析 - 深度理解用户需求（类型、时长、风格）
 * 2. 内容规划 - 生成脚本大纲和结构
 * 3. 分镜生成 - 根据计划生成详细内容
 * 4. 质量验证 - 检查输出质量
 */
export async function POST(request: NextRequest) {
  try {
    const body: GenerateScriptRequest = await request.json();
    const { 
      theme, 
      totalScenes: requestedScenes, 
      style, 
      customRequirements, 
      stream = true,
      useChainOfThought = true 
    } = body;

    if (!theme) {
      return NextResponse.json(
        { error: '缺少主题参数' },
        { status: 400 }
      );
    }

    // 获取 LLM 客户端
    const llmClient = createLLMClient();

    // 检查是否需要强制长脚本模式
    const hasExplicitSceneCount = requestedScenes && requestedScenes > 0;
    
    // 检查用户需求中是否明确指定了分镜数量
    let userSpecifiedScenes = 0;
    if (customRequirements) {
      const sceneMatch = customRequirements.match(/(\d+)\s*个?分[镜腳]/);
      if (sceneMatch) {
        userSpecifiedScenes = parseInt(sceneMatch[1], 10);
      }
    }

    // 强制长脚本模式：用户明确指定了分镜数量
    if (hasExplicitSceneCount && requestedScenes! > LONG_SCRIPT_THRESHOLD) {
      return generateWithChainOfThought(
        theme,
        requestedScenes!,
        style,
        customRequirements,
        llmClient,
        stream
      );
    }

    // 用户在需求中指定了分镜数量
    if (userSpecifiedScenes > LONG_SCRIPT_THRESHOLD) {
      return generateWithChainOfThought(
        theme,
        userSpecifiedScenes,
        style,
        customRequirements,
        llmClient,
        stream
      );
    }

    // 启用泛化思维链（默认）
    if (useChainOfThought) {
      return generateWithChainOfThought(
        theme,
        requestedScenes || 0,
        style,
        customRequirements,
        llmClient,
        stream
      );
    }

    // 兼容旧模式
    return generateShortScript(theme, style, customRequirements, llmClient);

  } catch (error: any) {
    console.error('生成脚本失败:', error);
    return NextResponse.json(
      { error: error.message || '生成脚本失败' },
      { status: 500 }
    );
  }
}

/**
 * 格式化时长显示（服务端版本）
 */
function formatDurationText(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}秒`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (remainingSeconds === 0) {
    return `${minutes}分`;
  }
  return `${minutes}分${remainingSeconds}秒`;
}

/**
 * 泛化思维链生成（核心）
 * 
 * 支持：
 * - 短视频、微电影、Vlog、采访、知识讲解等各类内容
 * - 由AI智能推断内容类型、时长、分镜数量
 * - 自动选择一次性或分批生成策略
 */
function generateWithChainOfThought(
  theme: string,
  targetScenes: number,
  style: string | undefined,
  customRequirements: string | undefined,
  llmClient: any,
  stream: boolean
): Response | NextResponse {
  const encoder = new TextEncoder();

  const userRequest = buildUserRequest(theme, targetScenes, style, customRequirements);

  const streamable = new ReadableStream({
    async start(controller) {
      try {
        // ====== Step 1: 意图解析 ======
        sendProgress(controller, encoder, {
          type: 'thinking',
          step: 1,
          totalSteps: 4,
          message: '🔍 正在解析创作意图...',
          detail: '分析内容类型、时长、风格和结构要求'
        });

        const intentPrompt = INTENT_PARSING_PROMPT
          .replace('{userRequest}', userRequest);

        const intentResponse = await llmClient.invoke([
          { role: 'user', content: intentPrompt }
        ], {
          temperature: 0.7,
        });

        const intentData = parseJsonResponse(intentResponse.content) as IntentData;
        
        if (!intentData) {
          throw new Error('意图解析失败');
        }

        // 保存意图用于后续步骤
        const actualSceneCount = targetScenes > 0 ? targetScenes : intentData.sceneCount;
        const generationMode = actualSceneCount > LONG_SCRIPT_THRESHOLD ? 'batch' : intentData.generationStrategy.mode;

        sendProgress(controller, encoder, {
          type: 'intent',
          step: 1,
          totalSteps: 4,
          message: '✅ 意图解析完成',
          detail: `${intentData.type} | ${intentData.duration}秒 | ${actualSceneCount}个分镜`,
          data: intentData,
          generationMode,
          finalSceneCount: actualSceneCount
        });

        // ====== Step 2: 内容规划 ======
        sendProgress(controller, encoder, {
          type: 'thinking',
          step: 2,
          totalSteps: 4,
          message: '📋 正在规划内容结构...',
          detail: '生成脚本大纲和分镜分配'
        });

        const structurePrompt = CONTENT_STRUCTURE_PROMPT
          .replace('{intentData}', JSON.stringify(intentData, null, 2))
          .replace('{userRequest}', userRequest);

        const structureResponse = await llmClient.invoke([
          { role: 'user', content: structurePrompt }
        ], {
          temperature: 0.7,
        });

        const structureData = parseJsonResponse(structureResponse.content);
        
        if (!structureData) {
          throw new Error('内容规划失败');
        }

        sendProgress(controller, encoder, {
          type: 'outline',
          step: 2,
          totalSteps: 4,
          message: '✅ 内容规划完成',
          detail: `生成 ${structureData.totalScenes || actualSceneCount} 个分镜的大纲`,
          data: structureData
        });

        // ====== Step 3: 分镜生成 ======
        let allScenes: Scene[] = [];
        const totalScenes = structureData.totalScenes || actualSceneCount;

        if (generationMode === 'batch' || totalScenes > LONG_SCRIPT_THRESHOLD) {
          // 分批生成
          sendProgress(controller, encoder, {
            type: 'thinking',
            step: 3,
            totalSteps: 4,
            message: '🎬 开始分批生成分镜内容...',
            detail: `总分镜数：${totalScenes}，每批 ${LONG_SCRIPT_BATCH_SIZE} 个`
          });

          for (let i = 0; i < totalScenes; i += LONG_SCRIPT_BATCH_SIZE) {
            const batchEnd = Math.min(i + LONG_SCRIPT_BATCH_SIZE, totalScenes);
            
            sendProgress(controller, encoder, {
              type: 'progress',
              step: 3,
              totalSteps: 4,
              current: i,
              total: totalScenes,
              message: `正在生成第 ${i + 1} - ${batchEnd} 个分镜...`,
              detail: `批次进度：${batchEnd}/${totalScenes}`
            });

            try {
              const batchPrompt = buildBatchPrompt(
                structureData,
                i,
                batchEnd,
                allScenes,
                intentData
              );

              const batchResponse = await llmClient.invoke([
                { role: 'user', content: batchPrompt }
              ], {
                temperature: 0.7,
              });

              const batchResult = parseJsonResponse(batchResponse.content);

              if (batchResult && Array.isArray(batchResult.scenes)) {
                const reindexedScenes = batchResult.scenes.map((scene: any, index: number) => ({
                  ...scene,
                  id: i + index + 1,
                  uuid: scene.uuid || generateSceneUuid(),
                }));

                allScenes = [...allScenes, ...reindexedScenes];

                sendProgress(controller, encoder, {
                  type: 'batch',
                  step: 3,
                  totalSteps: 4,
                  scenes: reindexedScenes,
                  current: allScenes.length,
                  total: totalScenes,
                  message: `第 ${i + 1} - ${batchEnd} 个分镜生成完成`
                });
              }
            } catch (error: any) {
              console.error(`批次 ${i}-${batchEnd} 生成失败:`, error);
              sendProgress(controller, encoder, {
                type: 'error',
                step: 3,
                message: `批次 ${i + 1} - ${batchEnd} 生成失败: ${error.message}`
              });
            }
          }
        } else {
          // 一次性生成
          sendProgress(controller, encoder, {
            type: 'thinking',
            step: 3,
            totalSteps: 4,
            message: '🎬 正在生成分镜内容...',
            detail: '一次性生成所有分镜'
          });

          const scriptPrompt = buildScriptPrompt(
            structureData,
            intentData,
            style,
            customRequirements
          );

          const scriptResponse = await llmClient.invoke([
            { role: 'user', content: scriptPrompt }
          ], {
            temperature: 0.7,
          });

          const scriptResult = parseScriptResponse(scriptResponse.content);
          
          if (scriptResult && scriptResult.scenes) {
            allScenes = scriptResult.scenes;
            sendProgress(controller, encoder, {
              type: 'batch',
              step: 3,
              totalSteps: 4,
              scenes: allScenes,
              current: allScenes.length,
              total: allScenes.length,
              message: `分镜生成完成，共 ${allScenes.length} 个`
            });
          }
        }

        // ====== Step 4: 完成 ======
        const finalScript: VideoScript = {
          title: structureData?.title || intentData.type + '视频',
          description: structureData?.description || '',
          tags: structureData?.tags || [],
          theme: structureData?.theme || theme,
          type: intentData.type,
          category: intentData.type,
          scenes: allScenes,
          totalDuration: allScenes.reduce((sum: number, s: Scene) => sum + s.duration, 0),
        };

        sendProgress(controller, encoder, {
          type: 'complete',
          step: 4,
          totalSteps: 4,
          script: finalScript,
          message: '✅ 生成完成！',
          detail: `${allScenes.length} 个分镜 | ${formatDurationText(finalScript.totalDuration)}`
        });

        controller.close();
      } catch (error: any) {
        console.error('流式生成错误:', error);
        sendProgress(controller, encoder, {
          type: 'error',
          message: error.message || '生成失败'
        });
        controller.close();
      }
    },
  });

  return new Response(streamable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}

/**
 * 发送进度更新
 */
function sendProgress(controller: ReadableStreamDefaultController, encoder: TextEncoder, data: any) {
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
}

/**
 * 构建用户请求描述
 */
function buildUserRequest(
  theme: string,
  targetScenes: number,
  style: string | undefined,
  customRequirements: string | undefined
): string {
  let request = `主题：${theme}`;
  
  if (targetScenes > 0) {
    request += `\n要求生成 ${targetScenes} 个分镜`;
  }
  
  if (style) {
    request += `\n风格要求：${style}`;
  }
  
  if (customRequirements) {
    request += `\n用户补充需求：${customRequirements}`;
  }
  
  return request;
}

/**
 * 构建分批生成提示词
 */
function buildBatchPrompt(
  structureData: any,
  startIndex: number,
  endIndex: number,
  existingScenes: Scene[],
  intentData: IntentData
): string {
  // 提取大纲信息
  const outlineText = structureData.outline 
    ? structureData.outline.map((o: any) => 
        `第${o.id}个: ${o.keyPoint || ''} - ${o.dialogue || ''}`
      ).join('\n')
    : '';

  return BATCH_SCENE_GENERATION_PROMPT
    .replace('{startScene}', (startIndex + 1).toString())
    .replace('{endScene}', endIndex.toString())
    .replace('{title}', structureData?.title || '')
    .replace('{type}', intentData.type)
    .replace('{theme}', structureData?.theme || '')
    .replace('{totalDuration}', (structureData?.totalDuration || 0).toString())
    .replace('{totalScenes}', (structureData?.totalScenes || 0).toString())
    .replace('{outline}', outlineText)
    .replace('{generatedCount}', existingScenes.length.toString())
    .replace('{aspectRatio}', '9:16竖屏')
    .replace('{colorPalette}', structureData?.visualConsistency?.colorPalette || '明亮温暖')
    .replace('{style}', structureData?.visualConsistency?.style || intentData.style)
    .replace(
      '{generatedScenes}',
      existingScenes.length > 0
        ? existingScenes.map((s, i) => `${i + 1}. [${s.duration}s] ${s.dialogue}`).join('\n')
        : '（暂无，这是第一批）'
    );
}

/**
 * 构建一次性生成提示词
 */
function buildScriptPrompt(
  structureData: any,
  intentData: IntentData,
  style: string | undefined,
  customRequirements: string | undefined
): string {
  let prompt = BASE_PROMPT
    .replace('{aspectRatio}', '9:16竖屏')
    .replace('{aspectRatioLabel}', '9:16竖屏 vertical format')
    .replace('{language}', '中文')
    .replace('{dialogueLang}', '中文')
    .replace('{avgDuration}', '5-10');

  // 添加内容结构
  if (structureData?.outline) {
    const outlineStr = structureData.outline.map((o: any) => 
      `第${o.id}个分镜: ${o.keyPoint || ''} - 时长${o.duration || 5}秒`
    ).join('\n');
    prompt += `\n\n## 内容结构\n${outlineStr}`;
  }

  // 添加风格
  if (style) {
    prompt += `\n\n## 风格要求\n${style}`;
  }

  // 添加自定义需求
  if (customRequirements) {
    prompt += `\n\n## 用户需求\n${customRequirements}`;
  }

  // 添加默认风格
  prompt += `\n\n${DEFAULT_STYLE_PROMPT
    .replace('{contentType}', intentData.type)
    .replace('{structureType}', intentData.structure)
    .replace('{languageStyle}', '简洁有力')
    .replace('{sceneCount}', (structureData?.totalScenes || intentData.sceneCount).toString())
    .replace('{aspectRatioLabel}', '9:16竖屏 vertical format')
  }`;

  return prompt;
}

/**
 * 短脚本生成（一次性生成，兼容旧模式）
 */
async function generateShortScript(
  theme: string,
  style: string | undefined,
  customRequirements: string | undefined,
  llmClient: any
): Promise<Response> {
  try {
    let prompt = BASE_PROMPT
      .replace('{aspectRatio}', '9:16竖屏')
      .replace('{aspectRatioLabel}', '9:16竖屏 vertical format')
      .replace('{language}', '中文')
      .replace('{dialogueLang}', '中文')
      .replace('{avgDuration}', '5-10');

    if (style) {
      prompt += `\n\n## 自定义风格要求\n${style}`;
    }

    if (customRequirements) {
      prompt += `\n\n## 用户自定义需求\n${customRequirements}`;
    }

    prompt += `\n\n${DEFAULT_STYLE_PROMPT}`;

    const response = await llmClient.invoke([
      { role: 'user', content: prompt }
    ], {
      temperature: 0.7,
    });

    const script = parseScriptResponse(response.content);
    
    if (!script) {
      throw new Error('解析脚本失败');
    }

    return NextResponse.json({ script });
  } catch (error: any) {
    console.error('短脚本生成失败:', error);
    return NextResponse.json(
      { error: error.message || '生成失败' },
      { status: 500 }
    );
  }
}

/**
 * 解析脚本响应
 */
function parseScriptResponse(content: string): VideoScript | null {
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      
      if (parsed.title && Array.isArray(parsed.scenes)) {
        return {
          title: parsed.title,
          description: parsed.description || '',
          tags: parsed.tags || [],
          theme: parsed.theme || '',
          type: parsed.type || '短视频',
          category: parsed.category || '短视频',
          scenes: parsed.scenes.map((s: any, i: number) => ({
            id: s.id || i + 1,
            uuid: s.uuid || generateSceneUuid(),
            visualDescription: s.visualDescription || '',
            dialogue: s.dialogue || '',
            promptEn: s.promptEn || '',
            promptZh: s.promptZh || '',
            duration: s.duration || 5,
          })),
          totalDuration: parsed.totalDuration || parsed.scenes.reduce((sum: number, s: any) => sum + (s.duration || 5), 0),
        };
      }
    }
    return null;
  } catch (error) {
    console.error('脚本解析失败:', error);
    return null;
  }
}

/**
 * 解析 JSON 响应
 */
function parseJsonResponse(content: string): any {
  try {
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    return JSON.parse(content);
  } catch (error) {
    console.error('JSON 解析失败:', error);
    return null;
  }
}
