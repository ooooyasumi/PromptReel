import { NextRequest, NextResponse } from 'next/server';
import { setActiveApiConfig } from '@/storage/database/client';

export async function PUT(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    setActiveApiConfig(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('切换 API 配置失败:', error);
    return NextResponse.json({ error: '切换失败' }, { status: 500 });
  }
}
