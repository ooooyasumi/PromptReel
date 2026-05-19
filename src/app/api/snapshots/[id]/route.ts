import { NextRequest, NextResponse } from 'next/server';
import { Snapshot } from '@/types/snapshot';
import { getSnapshotById, deleteSnapshot, createSnapshot, getHistoryById, updateHistory } from '@/storage/database/client';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const row = getSnapshotById(id);
    if (!row) {
      return NextResponse.json({ error: '快照不存在' }, { status: 404 });
    }
    const snapshot: Snapshot = {
      id: row.id,
      historyId: row.history_id,
      script: JSON.parse(row.script),
      description: row.description || undefined,
      createdAt: row.created_at,
    };
    return NextResponse.json({ snapshot });
  } catch (error) {
    console.error('获取快照失败:', error);
    return NextResponse.json({ error: '获取快照失败' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const success = deleteSnapshot(id);
    if (!success) {
      return NextResponse.json({ error: '快照不存在' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除快照失败:', error);
    return NextResponse.json({ error: '删除快照失败' }, { status: 500 });
  }
}

export async function PUT(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const row = getSnapshotById(id);
    if (!row) {
      return NextResponse.json({ error: '快照不存在' }, { status: 404 });
    }

    // 恢复快照: 更新对应的 script_history
    const history = getHistoryById(row.history_id);
    if (history) {
      updateHistory(row.history_id, { script: row.script });
    }

    // 创建恢复操作的新快照
    createSnapshot(row.history_id, row.script, `从快照 ${id} 恢复`);

    return NextResponse.json({ success: true, historyId: row.history_id });
  } catch (error) {
    console.error('恢复快照失败:', error);
    return NextResponse.json({ error: '恢复快照失败' }, { status: 500 });
  }
}
