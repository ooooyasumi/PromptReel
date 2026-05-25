import { NextRequest, NextResponse } from 'next/server';
import { getApiConfigById, updateApiConfig, deleteApiConfig, setActiveApiConfig } from '@/storage/database/client';

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const config = updateApiConfig(id, body);
    if (!config) {
      return NextResponse.json({ error: '配置不存在' }, { status: 404 });
    }
    return NextResponse.json({ config });
  } catch (error) {
    console.error('更新 API 配置失败:', error);
    return NextResponse.json({ error: '更新失败' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = deleteApiConfig(id);
    if (!success) {
      return NextResponse.json({ error: '配置不存在' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除 API 配置失败:', error);
    return NextResponse.json({ error: '删除失败' }, { status: 500 });
  }
}
