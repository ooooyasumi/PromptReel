import { NextRequest, NextResponse } from 'next/server';
import { getSessions, createSession } from '@/storage/database/client';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const historyId = searchParams.get('historyId') || undefined;
    const sessions = getSessions(historyId);
    return NextResponse.json({ success: true, sessions });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { title, script, skillId, historyId } = await request.json();
    if (!title) {
      return NextResponse.json({ success: false, error: 'title 不能为空' }, { status: 400 });
    }
    const session = createSession(title, script, skillId, historyId);
    return NextResponse.json({ success: true, session });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
