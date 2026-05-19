import { NextRequest, NextResponse } from 'next/server';
import { Snapshot, CreateSnapshotRequest } from '@/types/snapshot';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * 获取指定历史记录的所有快照
 * GET /api/snapshots?historyId=xxx
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const historyId = searchParams.get('historyId');

    if (!historyId) {
      return NextResponse.json(
        { error: '缺少 historyId 参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('script_snapshots')
      .select('*')
      .eq('history_id', historyId)
      .order('created_at', { ascending: false })
      .limit(50); // 最多保留 50 个快照

    if (error) {
      console.error('获取快照列表失败:', error);
      return NextResponse.json(
        { error: '获取快照列表失败' },
        { status: 500 }
      );
    }

    const snapshots: Snapshot[] = data.map((row: any) => ({
      id: row.id,
      historyId: row.history_id,
      script: row.script,
      description: row.description,
      createdAt: row.created_at,
    }));

    return NextResponse.json({ snapshots, total: snapshots.length });
  } catch (error) {
    console.error('获取快照列表失败:', error);
    return NextResponse.json(
      { error: '获取快照列表失败' },
      { status: 500 }
    );
  }
}

/**
 * 创建新快照
 * POST /api/snapshots
 */
export async function POST(req: NextRequest) {
  try {
    const body: CreateSnapshotRequest = await req.json();
    const { historyId, script, description } = body;

    if (!historyId || !script) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 先检查该历史记录的快照数量，超过限制则删除最旧的
    const { data: existingSnapshots } = await client
      .from('script_snapshots')
      .select('id')
      .eq('history_id', historyId)
      .order('created_at', { ascending: true });

    if (existingSnapshots && existingSnapshots.length >= 50) {
      // 删除最旧的快照
      const toDelete = existingSnapshots.slice(0, existingSnapshots.length - 49);
      for (const snapshot of toDelete) {
        await client
          .from('script_snapshots')
          .delete()
          .eq('id', snapshot.id);
      }
    }

    // 创建新快照
    const { data, error } = await client
      .from('script_snapshots')
      .insert({
        history_id: historyId,
        script,
        description: description || null,
      })
      .select()
      .single();

    if (error) {
      console.error('创建快照失败:', error);
      return NextResponse.json(
        { error: '创建快照失败' },
        { status: 500 }
      );
    }

    const snapshot: Snapshot = {
      id: data.id,
      historyId: data.history_id,
      script: data.script,
      description: data.description,
      createdAt: data.created_at,
    };

    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (error) {
    console.error('创建快照失败:', error);
    return NextResponse.json(
      { error: '创建快照失败' },
      { status: 500 }
    );
  }
}
