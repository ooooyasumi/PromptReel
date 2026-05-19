import { NextRequest, NextResponse } from 'next/server';
import { HistoryRecord, UpdateHistoryRequest } from '@/types/history';
import { getHistoryById, updateHistory, deleteHistory } from '@/storage/database/client';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const row = getHistoryById(id);
    if (!row) {
      return NextResponse.json({ error: '历史记录不存在' }, { status: 404 });
    }
    const record: HistoryRecord = {
      id: row.id,
      title: row.title,
      theme: row.theme,
      script: JSON.parse(row.script),
      chatMessages: row.chat_messages ? JSON.parse(row.chat_messages) : [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    return NextResponse.json({ record });
  } catch (error) {
    console.error('获取历史记录失败:', error);
    return NextResponse.json({ error: '获取历史记录失败' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body: UpdateHistoryRequest = await req.json();

    const updateData: any = {};
    if (body.title) updateData.title = body.title;
    if (body.script) updateData.script = JSON.stringify(body.script);
    if (body.chatMessages !== undefined) {
      updateData.chat_messages = body.chatMessages ? JSON.stringify(body.chatMessages) : null;
    }

    const row = updateHistory(id, updateData);
    if (!row) {
      return NextResponse.json({ error: '历史记录不存在' }, { status: 404 });
    }

    const record: HistoryRecord = {
      id: row.id,
      title: row.title,
      theme: row.theme,
      script: JSON.parse(row.script),
      chatMessages: row.chat_messages ? JSON.parse(row.chat_messages) : [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    return NextResponse.json({ record });
  } catch (error) {
    console.error('更新历史记录失败:', error);
    return NextResponse.json({ error: '更新历史记录失败' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = deleteHistory(id);
    if (!success) {
      return NextResponse.json({ error: '历史记录不存在' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除历史记录失败:', error);
    return NextResponse.json({ error: '删除历史记录失败' }, { status: 500 });
  }
}
