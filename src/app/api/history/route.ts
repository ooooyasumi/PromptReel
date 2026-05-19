import { NextRequest, NextResponse } from 'next/server';
import { HistoryRecord, SaveHistoryRequest } from '@/types/history';
import { getHistories, createHistory, updateHistory, findHistoryByTitle } from '@/storage/database/client';

export async function GET() {
  try {
    const rows = getHistories();
    const records: HistoryRecord[] = rows.map((row) => ({
      id: row.id,
      title: row.title,
      theme: row.theme,
      script: JSON.parse(row.script),
      chatMessages: row.chat_messages ? JSON.parse(row.chat_messages) : [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
    return NextResponse.json({ records });
  } catch (error) {
    console.error('获取历史记录失败:', error);
    return NextResponse.json({ error: '获取历史记录失败' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: SaveHistoryRequest & { id?: string } = await req.json();
    const { title, theme, script, id, chatMessages } = body;

    if (!title || !theme || !script) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    const scriptJson = JSON.stringify(script);
    const chatMessagesJson = chatMessages ? JSON.stringify(chatMessages) : null;

    let row;

    if (id) {
      // 直接更新
      const updated = updateHistory(id, { title, theme, script: scriptJson, chat_messages: chatMessagesJson });
      if (!updated) {
        return NextResponse.json({ error: '历史记录不存在' }, { status: 404 });
      }
      row = updated;
    } else {
      // 检查是否存在相同 title
      const existing = findHistoryByTitle(title);
      if (existing) {
        const updated = updateHistory(existing.id, { title, theme, script: scriptJson, chat_messages: chatMessagesJson });
        row = updated!;
      } else {
        row = createHistory(title, theme, scriptJson, chatMessagesJson || undefined);
      }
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
    console.error('保存历史记录失败:', error);
    return NextResponse.json({ error: '保存历史记录失败' }, { status: 500 });
  }
}
