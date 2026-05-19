import { NextRequest, NextResponse } from 'next/server';
import { VersionSnapshot, CreateVersionRequest, VersionDiff } from '@/types/version';
import { VideoScript } from '@/types/video';
import { getVersions, getVersionById, getLatestVersion, createVersion, VersionSnapshotRow } from '@/storage/database/client';

function calculateWordCount(script: VideoScript): number {
  let count = 0;
  count += script.title?.length || 0;
  count += script.description?.length || 0;
  count += script.theme?.length || 0;
  if (script.scenes) {
    for (const scene of script.scenes) {
      count += scene.visualDescription?.length || 0;
      count += scene.dialogue?.length || 0;
      count += scene.promptEn?.length || 0;
      count += scene.promptZh?.length || 0;
    }
  }
  return count;
}

function calculateDiff(script: VideoScript, previousScript?: VideoScript): VersionDiff {
  const totalWords = calculateWordCount(script);
  const totalScenes = script.scenes?.length || 0;
  if (!previousScript) {
    return { wordCountDiff: totalWords, sceneCountDiff: totalScenes, totalWords, totalScenes };
  }
  const prevWords = calculateWordCount(previousScript);
  const prevScenes = previousScript.scenes?.length || 0;
  return {
    wordCountDiff: totalWords - prevWords,
    sceneCountDiff: totalScenes - prevScenes,
    totalWords,
    totalScenes,
  };
}

function generateChangeSummary(diff: VersionDiff, _script: VideoScript, previousScript?: VideoScript): string {
  if (!previousScript) return '初始版本创建';
  const changes: string[] = [];
  if (diff.wordCountDiff > 0) changes.push(`新增${diff.wordCountDiff}字`);
  else if (diff.wordCountDiff < 0) changes.push(`删减${Math.abs(diff.wordCountDiff)}字`);
  if (diff.sceneCountDiff > 0) changes.push(`增加${diff.sceneCountDiff}个分镜`);
  else if (diff.sceneCountDiff < 0) changes.push(`减少${Math.abs(diff.sceneCountDiff)}个分镜`);
  if (changes.length === 0) changes.push('内容微调');
  return changes.join('，');
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const historyId = searchParams.get('historyId');
    const currentVersionId = searchParams.get('currentVersionId');

    if (!historyId) {
      return NextResponse.json({ error: '缺少 historyId 参数' }, { status: 400 });
    }

    const rows = getVersions(historyId);

    let currentVersionNumber = 1;
    const activeVersionIds = new Set<string>();

    if (rows.length > 0) {
      let currentSnapshot = currentVersionId
        ? rows.find((v) => v.id === currentVersionId)
        : rows.find((v) => v.is_active);

      if (currentSnapshot) {
        currentVersionNumber = currentSnapshot.version_number;
        let cur: VersionSnapshotRow | undefined = currentSnapshot;
        while (cur) {
          activeVersionIds.add(cur.id);
          if (cur!.parent_id) {
            cur = rows.find((v) => v.id === cur!.parent_id) as VersionSnapshotRow | undefined;
          } else {
            break;
          }
        }
      }
    }

    const versions: VersionSnapshot[] = rows.map((row) => ({
      id: row.id,
      historyId: row.history_id,
      versionNumber: row.version_number,
      changeSummary: row.change_summary,
      wordCountDiff: row.word_count_diff,
      sceneCountDiff: row.scene_count_diff,
      totalWords: row.total_words,
      totalScenes: row.total_scenes,
      script: JSON.parse(row.script),
      chatMessages: row.chat_messages ? JSON.parse(row.chat_messages) : [],
      isActive: activeVersionIds.has(row.id),
      createdAt: row.created_at,
    }));

    return NextResponse.json({
      versions,
      total: versions.length,
      currentVersionId: currentVersionId || (versions[0]?.id || null),
      currentVersionNumber,
    });
  } catch (error) {
    console.error('获取版本列表失败:', error);
    return NextResponse.json({ error: '获取版本列表失败' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: CreateVersionRequest = await req.json();
    const { historyId, script, chatMessages, previousSnapshotId } = body;

    if (!historyId || !script) {
      return NextResponse.json({ error: '缺少必要参数' }, { status: 400 });
    }

    let previousScript: VideoScript | undefined;
    let previousVersionNumber = 0;
    let resolvedPreviousId = previousSnapshotId;

    if (resolvedPreviousId) {
      const prevRow = getVersionById(resolvedPreviousId);
      if (prevRow) {
        previousScript = JSON.parse(prevRow.script);
        previousVersionNumber = prevRow.version_number;
      }
    } else {
      const latestRow = getLatestVersion(historyId);
      if (latestRow) {
        previousScript = JSON.parse(latestRow.script);
        previousVersionNumber = latestRow.version_number;
        resolvedPreviousId = latestRow.id;
      }
    }

    const diff = calculateDiff(script, previousScript);
    const changeSummary = generateChangeSummary(diff, script, previousScript);
    const newVersionNumber = previousVersionNumber + 1;

    const row = createVersion({
      historyId,
      versionNumber: newVersionNumber,
      changeSummary,
      wordCountDiff: diff.wordCountDiff,
      sceneCountDiff: diff.sceneCountDiff,
      totalWords: diff.totalWords,
      totalScenes: diff.totalScenes,
      script: JSON.stringify(script),
      chatMessages: JSON.stringify(chatMessages || []),
      parentId: resolvedPreviousId || undefined,
    });

    const snapshot: VersionSnapshot = {
      id: row.id,
      historyId: row.history_id,
      versionNumber: row.version_number,
      changeSummary: row.change_summary,
      wordCountDiff: row.word_count_diff,
      sceneCountDiff: row.scene_count_diff,
      totalWords: row.total_words,
      totalScenes: row.total_scenes,
      script: JSON.parse(row.script),
      chatMessages: row.chat_messages ? JSON.parse(row.chat_messages) : [],
      isActive: true,
      createdAt: row.created_at,
    };

    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (error) {
    console.error('创建版本失败:', error);
    return NextResponse.json({ error: '创建版本失败' }, { status: 500 });
  }
}
