import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config } from 'coze-coding-dev-sdk';
import { VideoScript, GenerateScriptRequest } from '@/types/video';

// 示例视频提示词系统提示
const SYSTEM_PROMPT = `你是一个专业的抖音短视频脚本创作专家。你需要根据用户提供的主题、风格和其他需求，创作出一个符合抖音短视频特征的视频脚本。

视频必须符合以下要求：
1. 总长度：20-40秒
2. 每个镜头：5秒或10秒
3. 格式：9:16竖屏
4. 特征：抖音短视频风格，节奏快，有吸引力
5. 语言：中文

创作风格参考以下两个示例：

示例1：情绪与五脏的关系
主题：情绪与五脏的关系（中医情志养生）
类别：养生知识
风格：拟人化器官角色，在温暖柔和的传统集市街道上奔跑，通过角色状态变化展示情绪对器官的影响

示例2：不同酒类对身体的影响
主题：不同酒类对身体的影响
类别：健康科普
风格：拟人化酒类角色，在好吃一条街上奔跑，通过角色状态变化展示不同酒类的身体影响

你创作的脚本需要：
1. 包含3-6个分镜头
2. 每个分镜都要有拟人化角色在温暖柔和的街道上奔跑的场景
3. 通过角色的表情、身体状态、表面效果来展示主题的核心信息
4. 视觉描述要详细，包括光影、质感、动画效果
5. 台词要简洁有力，符合抖音短视频的语言风格
6. 生成英文和中文两种视频生成提示词
7. 英文提示词要包含：角色描述、环境描述、动作描述、光影效果、镜头运动、质量描述等

请以JSON格式返回结果，格式如下：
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

重要提示：
- 视觉描述要符合9:16竖屏格式
- 提示词中要明确标注"9:16竖屏"或"vertical format"
- 英文提示词要详细描述所有视觉元素，包括3D渲染、电影级镜头、光影效果等
- 确保每个镜头的视觉风格一致，形成连贯的视觉语言`;

// 优化提示词系统提示
const OPTIMIZE_PROMPT = `你是一个专业的视频提示词优化专家。你的任务是优化已有的视频生成提示词，使其更加专业、连贯和美观。

请按照以下规则优化每个分镜的提示词：

1. 镜头方向、主体大小、运镜方向一致性：
   - 所有镜头保持统一的中景视角，主体占画面的50-60%
   - 统一的运镜方向，建议使用向右或向左的横向移动
   - 保持一致的镜头高度和角度
   - 确保主体位置在每个镜头中保持相对稳定，便于剪辑衔接

2. 减少文字元素：
   - 提示词中不要包含任何文字描述
   - 避免画面中出现标题、字幕、数字等文字元素
   - 所有信息通过视觉元素和角色表情、动作来传达

3. 统一画面风格：
   - 使用明亮、绚丽的色彩，饱和度适中
   - 保持一致的画质，要求高清、清晰
   - 避免奇怪的特效、滤镜或过度处理
   - 光影效果自然、柔和，不要过于夸张
   - 保持温暖、积极的整体氛围

4. 提示词格式要求：
   - 每个提示词以"9:16竖屏"开头
   - 包含角色描述（外貌、表情、动作）
   - 包含环境描述（场景、光影、色彩）
   - 包含镜头运动（运镜方向、速度）
   - 包含风格描述（画质、特效）
   - 最后加上"电影级画质，绚丽明亮"

5. 保持原有内容：
   - 不要改变原提示词的核心含义
   - 不要改变角色、场景的基本设定
   - 只优化表达方式和视觉描述

请返回优化后的完整JSON脚本数据，格式与原始脚本相同。`;

export async function POST(req: NextRequest) {
  try {
    const body: GenerateScriptRequest = await req.json();
    const { theme, style, customRequirements } = body;

    if (!theme) {
      return NextResponse.json(
        { error: '视频主题为必填项' },
        { status: 400 }
      );
    }

    const config = new Config();
    const client = new LLMClient(config);

    const userPrompt = `请根据以下信息生成一个抖音短视频脚本：

主题：${theme}
${style ? `风格：${style}` : ''}
${customRequirements ? `其他需求：${customRequirements}` : ''}

请按照要求生成JSON格式的视频脚本。`;

    const messages = [
      { role: 'system' as const, content: SYSTEM_PROMPT },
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
