import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { VideoScript, GenerateScriptRequest } from '@/types/video';
import { PROMPT_CONFIG } from '@/config/prompt_config';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 优化提示词系统提示
const OPTIMIZE_PROMPT = PROMPT_CONFIG.generateScript.optimize;

export async function POST(req: NextRequest) {
  try {
    const body: GenerateScriptRequest & { agentId?: string } = await req.json();
    const { theme, style, customRequirements, agentId } = body;

    if (!theme) {
      return NextResponse.json(
        { error: '视频主题为必填项' },
        { status: 400 }
      );
    }

    // 组合系统提示词
    let systemPrompt = '';

    // 如果指定了智能体，获取智能体的风格提示词
    let agentStylePrompt = '';
    if (agentId) {
      try {
        const client = getSupabaseClient();
        const { data, error } = await client
          .from('agents')
          .select('prompt')
          .eq('id', agentId)
          .single();

        if (!error && data) {
          agentStylePrompt = data.prompt;
        }
      } catch (error) {
        console.error('获取智能体提示词失败，使用默认风格:', error);
      }
    }

    // 组合提示词：基础提示词 + 风格提示词
    systemPrompt = PROMPT_CONFIG.generateScript.base;

    if (agentStylePrompt) {
      // 使用智能体的风格提示词
      systemPrompt += `\n\n## 智能体风格要求\n${agentStylePrompt}`;
    } else {
      // 使用默认风格提示词
      systemPrompt += `\n\n${PROMPT_CONFIG.generateScript.defaultStyle}`;
    }

    const config = new Config();
    const client = new LLMClient(config);

    const userPrompt = `请根据以下信息生成一个短视频脚本：

主题：${theme}
${style ? `风格：${style}` : ''}
${customRequirements ? `其他需求：${customRequirements}` : ''}

请按照要求生成JSON格式的视频脚本。`;

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: userPrompt },
    ];

    const response = await client.invoke(messages, {
      temperature: 0.8,
    });

    // 解析返回的JSON
    let scriptData: VideoScript;
    try {
      // 提取JSON部分
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('未找到有效的JSON数据');
      }
      scriptData = JSON.parse(jsonMatch[0]);
    } catch (error) {
      console.error('解析脚本失败:', error);
      return NextResponse.json(
        { error: '脚本解析失败，请重试' },
        { status: 500 }
      );
    }

    // 自动优化提示词
    try {
      const optimizeMessages = [
        { role: 'system' as const, content: OPTIMIZE_PROMPT },
        {
          role: 'user' as const,
          content: `请优化以下视频脚本的提示词，保持JSON格式不变：\n\n${JSON.stringify(scriptData, null, 2)}`,
        },
      ];

      const optimizeResponse = await client.invoke(optimizeMessages, {
        temperature: 0.7,
      });

      // 解析优化后的JSON
      const optimizedJsonMatch = optimizeResponse.content.match(/\{[\s\S]*\}/);
      if (optimizedJsonMatch) {
        const optimizedScript = JSON.parse(optimizedJsonMatch[0]);
        // 验证优化后的脚本结构
        if (optimizedScript.scenes && Array.isArray(optimizedScript.scenes)) {
          scriptData = optimizedScript;
          console.log('提示词已自动优化');
        }
      }
    } catch (error) {
      console.error('优化提示词失败，使用原始提示词:', error);
      // 优化失败不影响主流程，继续使用原始脚本
    }

    return NextResponse.json(scriptData);
  } catch (error) {
    console.error('生成脚本错误:', error);
    return NextResponse.json(
      { error: '生成脚本失败，请稍后重试' },
      { status: 500 }
    );
  }
}
