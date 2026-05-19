import { NextRequest, NextResponse } from 'next/server';
import { Snapshot } from '@/types/snapshot';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * 获取单个快照
 * GET /api/snapshots/[id]
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('script_snapshots')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('获取快照失败:', error);
      return NextResponse.json(
        { error: '快照不存在' },
        { status: 404 }
      );
    }

    const snapshot: Snapshot = {
      id: data.id,
      historyId: data.history_id,
      script: data.script,
      description: data.description,
      createdAt: data.created_at,
    };

    return NextResponse.json({ snapshot });
  } catch (error) {
    console.error('获取快照失败:', error);
    return NextResponse.json(
      { error: '获取快照失败' },
      { status: 500 }
    );
  }
}

/**
 * 删除快照
 * DELETE /api/snapshots/[id]
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { error } = await client
      .from('script_snapshots')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('删除快照失败:', error);
      return NextResponse.json(
        { error: '删除快照失败' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('删除快照失败:', error);
    return NextResponse.json(
      { error: '删除快照失败' },
      { status: 500 }
    );
  }
}

/**
 * 从快照恢复
 * PUT /api/snapshots/[id]/restore
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    // 获取快照
    const { data: snapshotData, error: snapshotError } = await client
      .from('script_snapshots')
      .select('*')
      .eq('id', id)
      .single();

    if (snapshotError || !snapshotData) {
      return NextResponse.json(
        { error: '快照不存在' },
        { status: 404 }
      );
    }

    // 更新历史记录
    const { error: updateError } = await client
      .from('script_history')
      .update({
        script: snapshotData.script,
        updated_at: new Date().toISOString(),
      })
      .eq('id', snapshotData.history_id);

    if (updateError) {
      console.error('恢复快照失败:', updateError);
      return NextResponse.json(
        { error: '恢复快照失败' },
        { status: 500 }
      );
    }

    // 创建恢复快照（记录恢复操作）
    await client
      .from('script_snapshots')
      .insert({
        history_id: snapshotData.history_id,
        script: snapshotData.script,
        description: `从快照 ${id} 恢复`,
      });

    return NextResponse.json({ 
      success: true,
      historyId: snapshotData.history_id,
    });
  } catch (error) {
    console.error('恢复快照失败:', error);
    return NextResponse.json(
      { error: '恢复快照失败' },
      { status: 500 }
    );
  }
}
