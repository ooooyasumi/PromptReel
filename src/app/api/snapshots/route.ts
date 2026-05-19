import { NextRequest, NextResponse } from 'next/server';
import { Snapshot, CreateSnapshotRequest } from '@/types/snapshot';
import { getSnapshots, createSnapshot } from '@/storage/database/client';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const historyId = searchParams.get('historyId');
    if (!historyId) {
      return NextResponse.json({ error: '缺少 historyId 参数' }, { status: 400 });
    }
    const rows = getSnapshots(historyId);
    const snapshots: Snapshot[] = rows.map((row) => ({
      id: row.id,
      historyId: row.history_id,
      script: JSON.parse(row.script),
      description: row.description || undefined,
      createdAt: row.created_at,
    }));
    return NextResponse.json({ snapshots, total: snapshots.length });
  } catch (error) {
    console.error('获取快照列表失败:', error);
    return NextResponse.json({ error: '获取快照列表失败' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: CreateSnapshotRequest = await req.json();
    const { historyId, script, description } = body;
    if (!historyId || !script) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }
    const row = createSnapshot(historyId, JSON.stringify(script), description);
    const snapshot: Snapshot = {
      id: row.id,
      historyId: row.history_id,
      script: JSON.parse(row.script),
      description: row.description || undefined,
      createdAt: row.created_at,
    };
    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (error) {
    console.error('创建快照失败:', error);
    return NextResponse.json({ error: '创建快照失败' }, { status: 500 });
  }
}
