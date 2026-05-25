import { NextRequest, NextResponse } from 'next/server';
import { getApiConfigs, createApiConfig } from '@/storage/database/client';

export async function GET() {
  try {
    const configs = getApiConfigs();
    return NextResponse.json({ configs });
  } catch (error) {
    console.error('获取 API 配置失败:', error);
    return NextResponse.json({ error: '获取配置失败' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { name, apiKey, baseUrl, model } = await req.json();
    if (!name || !apiKey || !baseUrl || !model) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }
    const config = createApiConfig(name, apiKey, baseUrl, model);
    return NextResponse.json({ config }, { status: 201 });
  } catch (error) {
    console.error('创建 API 配置失败:', error);
    return NextResponse.json({ error: '创建配置失败' }, { status: 500 });
  }
}
