import { NextRequest, NextResponse } from 'next/server';
import { getSessionById, updateSession, deleteSession, getRecentMessages } from '@/storage/database/client';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const session = getSessionById(id);
    if (!session) return NextResponse.json({ success: false, error: 'Session 不存在' }, { status: 404 });
    const messages = getRecentMessages(id, 200);
    return NextResponse.json({ success: true, session, messages });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json();
    const session = updateSession(id, body);
    if (!session) return NextResponse.json({ success: false, error: 'Session 不存在' }, { status: 404 });
    return NextResponse.json({ success: true, session });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ok = deleteSession(id);
    if (!ok) return NextResponse.json({ success: false, error: 'Session 不存在' }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
