import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { ChatRequest } from '@/types/video';
import { PROMPT_CONFIG } from '@/config/prompt_config';

const SYSTEM_PROMPT = PROMPT_CONFIG.chat.system;
const THEME_SUGGESTION_PROMPT = PROMPT_CONFIG.chat.themeSuggestion;

export async function POST(req: NextRequest) {
  try {
    const body: ChatRequest = await req.json();
    const { messages, currentScript, sceneContext, mode } = body;

    if (!messages || messages.length === 0) {
      return NextResponse.json(
        { error: '对话消息不能为空' },
        { status: 400 }
      );
    }

    const config = new Config();
    const client = new LLMClient(config);

    // 主题推荐模式
    if (mode === 'suggest-themes') {
      const apiMessages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [
        { role: 'system', content: THEME_SUGGESTION_PROMPT },
      ];

      // 添加用户消息
      messages.forEach((msg) => {
        apiMessages.push({ role: msg.role, content: msg.content });
      });

      const response = await client.invoke(apiMessages, {
        temperature: 0.8,
      });

      // 解析返回的主题建议
      let suggestions = null;
      let conversationText = response.content;

      try {
        const jsonMatch = response.content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          suggestions = JSON.parse(jsonMatch[0]);
          conversationText = response.content.replace(jsonMatch[0], '').trim();
        }
      } catch (error) {
        // 不是JSON格式，只是普通对话
      }

      return NextResponse.json({
        response: conversationText,
        suggestions: suggestions?.suggestions || null,
      });
    }

    // 普通对话模式（脚本修改）
    const apiMessages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> = [
      { role: 'system', content: SYSTEM_PROMPT },
    ];

    // 如果有当前脚本，添加到系统提示中
    if (currentScript) {
      let scriptInfo = `\n\n当前视频脚本：\n${JSON.stringify(currentScript, null, 2)}`;

      // 如果有场景上下文，添加更详细的场景信息
      if (sceneContext) {
        const scene = currentScript.scenes.find((s: any) => s.id === sceneContext.sceneId);
        if (scene) {
          scriptInfo += `\n\n当前正在修改的镜头 ${sceneContext.sceneId}：`;
          scriptInfo += `\n- 台词: ${scene.dialogue}`;
          scriptInfo += `\n- 当前中文提示词: ${scene.promptZh}`;
          scriptInfo += `\n- 当前英文提示词: ${scene.promptEn}`;
          scriptInfo += `\n\n请重点关注修改该镜头的提示词，确保视觉描述详细且符合视频生成要求。`;
        }
      }

      apiMessages[0].content += scriptInfo;
    }

    // 添加用户消息
    messages.forEach((msg) => {
      apiMessages.push({ role: msg.role, content: msg.content });
    });

    const response = await client.invoke(apiMessages, {
      temperature: 0.8,
    });

    // 检查响应中是否包含脚本JSON
    let scriptData = null;
    let conversationText = response.content;

    try {
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        scriptData = JSON.parse(jsonMatch[0]);
        conversationText = response.content.replace(jsonMatch[0], '').trim();
      }
    } catch (error) {
      // 不是JSON格式，只是普通对话
    }

    return NextResponse.json({
      response: conversationText,
      script: scriptData,
    });
  } catch (error) {
    console.error('AI对话错误:', error);
    return NextResponse.json(
      { error: 'AI对话失败，请稍后重试' },
      { status: 500 }
    );
  }
}
