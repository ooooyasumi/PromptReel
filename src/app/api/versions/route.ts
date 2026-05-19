import { NextRequest, NextResponse } from 'next/server';
import { VersionSnapshot, CreateVersionRequest, VersionDiff } from '@/types/version';
import { VideoScript, ChatMessage } from '@/types/video';
import { getSupabaseClient } from '@/storage/database/supabase-client';

/**
 * 计算脚本总字数
 */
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

/**
 * 计算版本差异
 */
function calculateDiff(script: VideoScript, previousScript?: VideoScript): VersionDiff {
  const totalWords = calculateWordCount(script);
  const totalScenes = script.scenes?.length || 0;
  
  if (!previousScript) {
    return {
      wordCountDiff: totalWords,
      sceneCountDiff: totalScenes,
      totalWords,
      totalScenes,
    };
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

/**
 * 生成更改摘要（简化版，实际应该调用AI）
 */
function generateChangeSummary(diff: VersionDiff, script: VideoScript, previousScript?: VideoScript): string {
  if (!previousScript) {
    return '初始版本创建';
  }
  
  const changes: string[] = [];
  
  if (diff.wordCountDiff > 0) {
    changes.push(`新增${diff.wordCountDiff}字`);
  } else if (diff.wordCountDiff < 0) {
    changes.push(`删减${Math.abs(diff.wordCountDiff)}字`);
  }
  
  if (diff.sceneCountDiff > 0) {
    changes.push(`增加${diff.sceneCountDiff}个分镜`);
  } else if (diff.sceneCountDiff < 0) {
    changes.push(`减少${Math.abs(diff.sceneCountDiff)}个分镜`);
  }
  
  if (changes.length === 0) {
    changes.push('内容微调');
  }
  
  return changes.join('，');
}

/**
 * 获取版本列表
 * GET /api/versions?historyId=xxx
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const historyId = searchParams.get('historyId');
    const currentVersionId = searchParams.get('currentVersionId');

    if (!historyId) {
      return NextResponse.json(
        { error: '缺少 historyId 参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 获取所有版本
    const { data, error } = await client
      .from('version_snapshots')
      .select('*')
      .eq('history_id', historyId)
      .order('version_number', { ascending: false })
      .limit(50);

    if (error) {
      console.error('获取版本列表失败:', error);
      return NextResponse.json(
        { error: '获取版本列表失败' },
        { status: 500 }
      );
    }

    // 找出当前激活的版本链
    // 从当前版本开始，沿着 parent_id 向上追溯
    let currentVersionNumber = 1;
    let activeVersionIds: Set<string> = new Set();
    
    if (data && data.length > 0) {
      // 如果没有指定当前版本，使用最新的激活版本
      let currentSnapshot = currentVersionId 
        ? data.find((v: any) => v.id === currentVersionId)
        : data.find((v: any) => v.is_active);
      
      if (currentSnapshot) {
        currentVersionNumber = currentSnapshot.version_number;
        
        // 从当前版本向上追溯所有激活的版本
        let current = currentSnapshot;
        while (current) {
          activeVersionIds.add(current.id);
          // 找到父版本
          if (current.parent_id) {
            current = data.find((v: any) => v.id === current.parent_id);
          } else {
            break;
          }
        }
      }
    }

    const versions: VersionSnapshot[] = data.map((row: any) => ({
      id: row.id,
      historyId: row.history_id,
      versionNumber: row.version_number,
      changeSummary: row.change_summary,
      wordCountDiff: row.word_count_diff,
      sceneCountDiff: row.scene_count_diff,
      totalWords: row.total_words,
      totalScenes: row.total_scenes,
      script: row.script,
      chatMessages: row.chat_messages || [],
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
    return NextResponse.json(
      { error: '获取版本列表失败' },
      { status: 500 }
    );
  }
}

/**
 * 创建新版本
 * POST /api/versions
 */
export async function POST(req: NextRequest) {
  try {
    const body: CreateVersionRequest = await req.json();
    const { historyId, script, chatMessages, previousSnapshotId: inputPreviousSnapshotId } = body;

    if (!historyId || !script) {
      return NextResponse.json(
        { error: '缺少必要参数' },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // 获取上一个版本用于计算差异
    let previousScript: VideoScript | undefined;
    let previousVersionNumber = 0;
    let previousSnapshotId = inputPreviousSnapshotId;
    
    if (previousSnapshotId) {
      const { data: prevSnapshot } = await client
        .from('version_snapshots')
        .select('*')
        .eq('id', previousSnapshotId)
        .single();
      
      if (prevSnapshot) {
        previousScript = prevSnapshot.script;
        previousVersionNumber = prevSnapshot.version_number;
      }
    } else {
      // 如果没有指定上一个版本，获取最新版本
      const { data: latestSnapshot } = await client
        .from('version_snapshots')
        .select('*')
        .eq('history_id', historyId)
        .order('version_number', { ascending: false })
        .limit(1)
        .single();
      
      if (latestSnapshot) {
        previousScript = latestSnapshot.script;
        previousVersionNumber = latestSnapshot.version_number;
        previousSnapshotId = latestSnapshot.id;
      }
    }

    // 计算差异
    const diff = calculateDiff(script, previousScript);
    
    // 生成更改摘要
    const changeSummary = generateChangeSummary(diff, script, previousScript);
    
    // 新版本号
    const newVersionNumber = previousVersionNumber + 1;

    // 创建新版本
    const { data, error } = await client
      .from('version_snapshots')
      .insert({
        history_id: historyId,
        version_number: newVersionNumber,
        change_summary: changeSummary,
        word_count_diff: diff.wordCountDiff,
        scene_count_diff: diff.sceneCountDiff,
        total_words: diff.totalWords,
        total_scenes: diff.totalScenes,
        script,
        chat_messages: chatMessages || [],
        is_active: true,
        parent_id: previousSnapshotId || null,
      })
      .select()
      .single();

    if (error) {
      console.error('创建版本失败:', error);
      return NextResponse.json(
        { error: '创建版本失败' },
        { status: 500 }
      );
    }

    // 清理旧版本，保留最新50个
    const { data: allVersions } = await client
      .from('version_snapshots')
      .select('id')
      .eq('history_id', historyId)
      .order('version_number', { ascending: true });

    if (allVersions && allVersions.length > 50) {
      const toDelete = allVersions.slice(0, allVersions.length - 50);
      for (const v of toDelete) {
        await client
          .from('version_snapshots')
          .delete()
          .eq('id', v.id);
      }
    }

    const snapshot: VersionSnapshot = {
      id: data.id,
      historyId: data.history_id,
      versionNumber: data.version_number,
      changeSummary: data.change_summary,
      wordCountDiff: data.word_count_diff,
      sceneCountDiff: data.scene_count_diff,
      totalWords: data.total_words,
      totalScenes: data.total_scenes,
      script: data.script,
      chatMessages: data.chat_messages || [],
      isActive: true,
      createdAt: data.created_at,
    };

    return NextResponse.json({ snapshot }, { status: 201 });
  } catch (error) {
    console.error('创建版本失败:', error);
    return NextResponse.json(
      { error: '创建版本失败' },
      { status: 500 }
    );
  }
}
