import { NextRequest, NextResponse } from 'next/server';
import { HistoryRecord, UpdateHistoryRequest } from '@/types/history';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取单个历史记录
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('script_history')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('获取历史记录失败:', error);
      return NextResponse.json(
        { error: '历史记录不存在' },
        { status: 404 }
      );
    }

    const record: HistoryRecord = {
      id: data.id,
      title: data.title,
      theme: data.theme,
      script: data.script,
      chatMessages: data.chat_messages ? JSON.parse(data.chat_messages) : [],
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };

    return NextResponse.json({ record });
  } catch (error) {
    console.error('获取历史记录失败:', error);
    return NextResponse.json(
      { error: '获取历史记录失败' },
      { status: 500 }
    );
  }
}

// 更新历史记录
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body: UpdateHistoryRequest = await req.json();
    const client = getSupabaseClient();

    const updateData: any = {};
    if (body.title) {
      updateData.title = body.title;
    }
    if (body.script) {
      updateData.script = body.script;
    }
    if (body.chatMessages !== undefined) {
      updateData.chat_messages = body.chatMessages ? JSON.stringify(body.chatMessages) : null;
    }
    updateData.updated_at = new Date().toISOString();

    const { data, error } = await client
      .from('script_history')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('更新历史记录失败:', error);
      return NextResponse.json(
        { error: '更新历史记录失败' },
        { status: 500 }
      );
    }

    const record: HistoryRecord = {
      id: data.id,
      title: data.title,
      theme: data.theme,
      script: data.script,
      chatMessages: data.chat_messages ? JSON.parse(data.chat_messages) : [],
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };

    return NextResponse.json({ record });
  } catch (error) {
    console.error('更新历史记录失败:', error);
    return NextResponse.json(
      { error: '更新历史记录失败' },
      { status: 500 }
    );
  }
}

// 删除历史记录
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { error } = await client
      .from('script_history')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('删除历史记录失败:', error);
      return NextResponse.json(
        { error: '删除历史记录失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除历史记录失败:', error);
    return NextResponse.json(
      { error: '删除历史记录失败' },
      { status: 500 }
    );
  }
}
