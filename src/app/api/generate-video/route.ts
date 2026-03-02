import { NextRequest, NextResponse } from 'next/server';
import { VideoGenerationClient, Config } from 'coze-coding-dev-sdk';
import { GenerateVideoRequest } from '@/types/video';

// 重试函数
async function retryWithDelay<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 3000
): Promise<T> {
  let lastError: any;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      // 检查是否是限流错误
      const errorCode = error.response?.data?.error?.code || error.response?.error?.code;
      const isRateLimitError =
        error.statusCode === 403 ||
        error.statusCode === 429 ||
        errorCode === 'ErrTooManyRequests' ||
        error.message?.toLowerCase().includes('rate limit') ||
        error.message?.toLowerCase().includes('too many requests') ||
        error.message?.toLowerCase().includes('因触发限流');

      if (isRateLimitError && attempt < maxRetries - 1) {
        // 指数退避
        const delay = baseDelay * Math.pow(2, attempt);
        console.warn(`遇到限流，等待 ${delay / 1000} 秒后重试... (尝试 ${attempt + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }

      // 非限流错误或已达到最大重试次数
      throw error;
    }
  }

  throw lastError;
}

export async function POST(req: NextRequest) {
  try {
    const body: GenerateVideoRequest = await req.json();
    const { promptZh, promptEn, duration = 5 } = body;

    if (!promptEn) {
      return NextResponse.json(
        { error: '视频提示词为必填项' },
        { status: 400 }
      );
    }

    const config = new Config();
    const client = new VideoGenerationClient(config, {}, true);

    const content = [
      {
        type: 'text' as const,
        text: promptZh,
      },
    ];

    console.log('开始生成视频:', {
      prompt: promptZh,
      duration: duration,
      model: 'doubao-seedance-1-5-pro-251215',
    });

    // 使用重试函数包装视频生成请求
    const response = await retryWithDelay(
      async () => {
        return await client.videoGeneration(content, {
          model: 'doubao-seedance-1-5-pro-251215',
          duration: duration,
          ratio: '9:16',
          resolution: '720p',
          watermark: false,
          generateAudio: false,
          maxWaitTime: 300,
        });
      },
      3, // 最多重试3次
      5000 // 基础延迟5秒
    );

    console.log('视频生成响应:', {
      hasVideoUrl: !!response.videoUrl,
      status: response.response.status,
      taskId: response.response.id,
      errorMessage: response.response.error_message,
    });

    if (!response.videoUrl) {
      return NextResponse.json(
        {
          error: '视频生成失败',
          status: response.response.status,
          errorMessage: response.response.error_message,
          taskId: response.response.id,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      videoUrl: response.videoUrl,
      status: response.response.status,
      taskId: response.response.id,
    });
  } catch (error: any) {
    console.error('生成视频错误:', {
      message: error.message,
      name: error.name,
      statusCode: error.statusCode,
      response: error.response,
    });

    return NextResponse.json(
      {
        error: '生成视频失败',
        message: error.message,
        statusCode: error.statusCode,
      },
      { status: 500 }
    );
  }
}
