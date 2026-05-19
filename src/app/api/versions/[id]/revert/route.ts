import { NextRequest, NextResponse } from 'next/server';
import { VersionSnapshot } from '@/types/version';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * 回退到指定版本
 * PUT /api/versions/[id]/revert
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    // 获取目标版本
    const { data: targetSnapshot, error: fetchError } = await client
      .from('version_snapshots')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !targetSnapshot) {
      return NextResponse.json(
        { error: '版本不存在' },
        { status: 404 }
      );
    }

    // 获取所有版本
    const { data: allVersions } = await client
      .from('version_snapshots')
      .select('*')
      .eq('history_id', targetSnapshot.history_id)
      .order('version_number', { ascending: true });

    if (!allVersions) {
      return NextResponse.json(
        { error: '获取版本列表失败' },
        { status: 500 }
      );
    }

    // 找出需要变灰的版本
    // 目标版本之后的所有版本都要变灰
    const affectedVersionIds: string[] = [];
    for (const v of allVersions) {
      if (v.version_number > targetSnapshot.version_number) {
        affectedVersionIds.push(v.id);
      }
    }

    // 更新受影响的版本状态为非激活
    if (affectedVersionIds.length > 0) {
      await client
        .from('version_snapshots')
        .update({ is_active: false })
        .in('id', affectedVersionIds);
    }

    // 确保目标版本及其之前的版本都是激活状态
    const activeVersionIds: string[] = [];
    for (const v of allVersions) {
      if (v.version_number <= targetSnapshot.version_number) {
        activeVersionIds.push(v.id);
      }
    }

    if (activeVersionIds.length > 0) {
      await client
        .from('version_snapshots')
        .update({ is_active: true })
        .in('id', activeVersionIds);
    }

    // 更新历史记录中的脚本
    await client
      .from('script_history')
      .update({
        script: targetSnapshot.script,
        chat_messages: targetSnapshot.chat_messages,
        updated_at: new Date().toISOString(),
      })
      .eq('id', targetSnapshot.history_id);

    const snapshot: VersionSnapshot = {
      id: targetSnapshot.id,
      historyId: targetSnapshot.history_id,
      versionNumber: targetSnapshot.version_number,
      changeSummary: targetSnapshot.change_summary,
      wordCountDiff: targetSnapshot.word_count_diff,
      sceneCountDiff: targetSnapshot.scene_count_diff,
      totalWords: targetSnapshot.total_words,
      totalScenes: targetSnapshot.total_scenes,
      script: targetSnapshot.script,
      chatMessages: targetSnapshot.chat_messages || [],
      isActive: true,
      createdAt: targetSnapshot.created_at,
    };

    return NextResponse.json({
      success: true,
      snapshot,
      affectedVersions: affectedVersionIds,
    });
  } catch (error) {
    console.error('回退版本失败:', error);
    return NextResponse.json(
      { error: '回退版本失败' },
      { status: 500 }
    );
  }
}
