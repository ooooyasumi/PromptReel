import { NextRequest, NextResponse } from 'next/server';
import { VersionSnapshot } from '@/types/version';
import { getVersionById, getVersions, setVersionActive, updateHistory } from '@/storage/database/client';

export async function PUT(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const target = getVersionById(id);

    if (!target) {
      return NextResponse.json({ error: '版本不存在' }, { status: 404 });
    }

    const allVersions = getVersions(target.history_id);

    // 目标版本之后的所有版本变灰，目标版本及之前激活
    const affectedVersionIds: string[] = [];

    for (const v of allVersions) {
      if (v.version_number > target.version_number) {
        affectedVersionIds.push(v.id);
        setVersionActive(v.id, false);
      } else {
        setVersionActive(v.id, true);
      }
    }

    // 更新 history 记录的 script 和 chat_messages
    updateHistory(target.history_id, {
      script: target.script,
      chat_messages: target.chat_messages,
    });

    const snapshot: VersionSnapshot = {
      id: target.id,
      historyId: target.history_id,
      versionNumber: target.version_number,
      changeSummary: target.change_summary,
      wordCountDiff: target.word_count_diff,
      sceneCountDiff: target.scene_count_diff,
      totalWords: target.total_words,
      totalScenes: target.total_scenes,
      script: JSON.parse(target.script),
      chatMessages: target.chat_messages ? JSON.parse(target.chat_messages) : [],
      isActive: true,
      createdAt: target.created_at,
    };

    return NextResponse.json({
      success: true,
      snapshot,
      affectedVersions: affectedVersionIds,
    });
  } catch (error) {
    console.error('回退版本失败:', error);
    return NextResponse.json({ error: '回退版本失败' }, { status: 500 });
  }
}
