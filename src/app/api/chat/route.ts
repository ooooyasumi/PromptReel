import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { ChatRequest } from '@/types/video';

const SYSTEM_PROMPT = `你是一个专业的抖音短视频脚本创作助手。用户会和你讨论视频脚本的修改，你需要：

1. 理解用户的需求和反馈
2. 帮助用户修改脚本中的台词、分镜等
3. 根据用户要求增删分镜头
4. 生成对应的英文和中文视频生成提示词
5. 确保所有修改后的内容仍然符合抖音短视频的特征：
   - 总长度20-40秒
   - 每个镜头5或10秒
   - 9:16竖屏格式
   - 拟人化角色在温暖柔和的街道上奔跑
   - 通过角色状态变化展示主题信息

当你需要修改或生成脚本时，请以JSON格式返回完整的脚本数据，格式如下：
{
  "title": "视频标题",
  "description": "视频简介",
  "tags": ["标签1", "标签2", "标签3", "标签4", "标签5"],
  "theme": "视频主题",
  "category": "视频类别",
  "scenes": [
    {
      "id": 1,
      "visualDescription": "画面内容的详细视觉描述",
      "dialogue": "镜头的台词",
      "promptEn": "英文视频生成提示词",
      "promptZh": "中文视频生成提示词",
      "duration": 5或10
    }
  ],
  "totalDuration": 总时长
}

如果只是普通对话，不需要返回脚本数据，直接用自然语言回答即可。

场景提示词修改模式：
如果用户指定了特定的镜头ID，你需要重点关注该镜头的提示词修改，同时确保修改后的提示词：
1. 包含详细的视觉描述（光影、质感、动画效果）
2. 明确标注9:16竖屏格式
3. 保持与其他镜头的视觉风格一致
4. 包含角色、环境、动作的详细描述
5. 使用英文和中文两种语言返回`;

const THEME_SUGGESTION_PROMPT = `你是一个专业的抖音短视频主题推荐专家，专注于快节奏、高冲击力的短视频内容创作。你的任务是根据用户的需求，推荐符合快节奏短视频特点的主题。

快节奏短视频的核心特征：
1. 节奏快，3秒内必须抓住观众眼球
2. 情绪张力强，快速反转、悬念制造
3. 视觉冲击力大，色彩鲜明、画面动感
4. 内容短小精悍，直击痛点或情绪共鸣
5. 符合Z世代审美，潮流、年轻、有网感
6. 强互动性和参与感，鼓励用户评论转发

推荐主题时，请遵循以下原则：
1. 主题要有强烈的开场吸引力，用"震惊"、"居然"、"竟然"等词汇制造悬念
2. 节奏要快，每个分镜控制在3-5秒，剧情紧凑不拖沓
3. 视觉风格要鲜明，色彩对比强烈，动态效果丰富
4. 内容要有情绪冲击力，要么戳中痛点，要么引发共鸣
5. 主题要年轻化、潮流化，使用网络流行语和梗
6. 融入反差、反转、对比等快节奏叙事手法
7. 涵盖多元化类型：反转剧情类、知识科普类、情感共鸣类、生活技巧类、热点话题类
8. 风格描述要体现快节奏：节奏紧凑、视觉冲击、快速转场、动态运镜、强烈对比

请以JSON格式返回推荐的主题列表，格式如下：
{
  "suggestions": [
    {
      "theme": "视频主题名称（要有悬念和冲击力，如：99%的人都不知道的...、震惊！原来...）",
      "style": "推荐的视频风格（要体现快节奏特征，如：节奏紧凑+视觉冲击、快速转场+强烈对比、动态运镜+情绪张力、悬念反转+高潮迭起）",
      "requirements": "其他自定义需求描述（强调节奏快、画面动感、情绪冲击、互动性强）"
    }
  ]
}

每次推荐3-5个主题，每个主题都要：
- 用疑问句或感叹句制造悬念
- 体现快节奏、高冲击的特点
- 明确视觉风格和节奏要求
- 包含情绪张力和互动元素

推荐的主题类型示例：
- 反转剧情：前3秒抛出悬念，5秒后剧情大反转
- 知识科普：用"竟然"、"居然"等词制造反差，快速输出干货
- 情感共鸣：戳中Z世代痛点，引发强烈情绪共鸣
- 生活技巧：1分钟学会的实用技巧，节奏紧凑不拖沓
- 热点话题：结合当下热点，快速切入，观点鲜明`;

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
