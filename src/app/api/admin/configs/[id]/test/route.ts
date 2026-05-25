import { NextRequest, NextResponse } from 'next/server';
import { getApiConfigById } from '@/storage/database/client';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const config = getApiConfigById(id);
    if (!config) {
      return NextResponse.json({ error: '配置不存在' }, { status: 404 });
    }

    const startTime = Date.now();
    const response = await fetch(`${config.base_url}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.api_key}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [{ role: 'user', content: 'Hi' }],
        max_tokens: 10,
      }),
    });

    const latency = Date.now() - startTime;

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json({
        success: false,
        latency,
        error: `HTTP ${response.status}: ${errorText.slice(0, 200)}`,
      });
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content || '';

    return NextResponse.json({
      success: true,
      latency,
      reply,
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      latency: 0,
      error: error.message || '连接失败',
    });
  }
}
