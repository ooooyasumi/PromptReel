import { NextRequest, NextResponse } from 'next/server';
import { deleteMemoryByKey } from '@/storage/database/client';

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ok = deleteMemoryByKey(id);
    if (!ok) return NextResponse.json({ success: false, error: '记忆不存在' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
