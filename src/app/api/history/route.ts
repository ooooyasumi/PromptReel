import { NextRequest, NextResponse } from 'next/server';
import { HistoryRecord, SaveHistoryRequest } from '@/types/history';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取所有历史记录
export async function GET() {
  try {
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('script_history')
      .select('*')
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('获取历史记录失败:', error);
      return NextResponse.json(
        { error: '获取历史记录失败' },
        { status: 500 }
      );
    }

    const records: HistoryRecord[] = data.map((row: any) => ({
      id: row.id,
      title: row.title,
      theme: row.theme,
      script: row.script,
      chatMessages: row.chat_messages ? JSON.parse(row.chat_messages) : [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return NextResponse.json({ records });
  } catch (error) {
    console.error('获取历史记录失败:', error);
    return NextResponse.json(
      { error: '获取历史记录失败' },
      { status: 500 }
    );
  }
}

// 保存历史记录（支持更新已存在的记录）
export async function POST(req: NextRequest) {
  try {
    const body: SaveHistoryRequest & { id?: string } = await req.json();
    const { title, theme, script, id, chatMessages } = body;

    if (!title || !theme || !script) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 如果提供了 id，直接更新
    if (id) {
      const { data, error } = await client
        .from('script_history')
        .update({
          title,
          theme,
          script,
          chat_messages: chatMessages ? JSON.stringify(chatMessages) : null,
          updated_at: new Date().toISOString(),
        })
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
    }

    // 如果没有提供 id，检查是否已经存在相同 title 的记录
    const { data: existingRecords, error: searchError } = await client
      .from('script_history')
      .select('*')
      .eq('title', title)
      .limit(1);

    if (searchError) {
      console.error('搜索历史记录失败:', searchError);
    }

    // 如果存在，更新记录
    if (existingRecords && existingRecords.length > 0) {
      const existingRecord = existingRecords[0];
      const { data, error } = await client
        .from('script_history')
        .update({
          title,
          theme,
          script,
          chat_messages: chatMessages ? JSON.stringify(chatMessages) : null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingRecord.id)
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
    }

    // 如果不存在，创建新记录
    const { data, error } = await client
      .from('script_history')
      .insert({
        title,
        theme,
        script,
        chat_messages: chatMessages ? JSON.stringify(chatMessages) : null,
      })
      .select()
      .single();

    if (error) {
      console.error('保存历史记录失败:', error);
      return NextResponse.json(
        { error: '保存历史记录失败' },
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
    console.error('保存历史记录失败:', error);
    return NextResponse.json(
      { error: '保存历史记录失败' },
      { status: 500 }
    );
  }
}
