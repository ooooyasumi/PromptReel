'use client';

import { Wrench, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

const TOOL_LABELS: Record<string, string> = {
  generate_script: '生成脚本',
  modify_scene: '修改分镜',
  delete_scene: '删除分镜',
  add_scene: '新增分镜',
  merge_scenes: '合并分镜',
  split_scene: '拆分分镜',
  reorder_scenes: '调整顺序',
  save_memory: '保存记忆',
  search_memory: '搜索记忆',
  export_script: '导出脚本',
};

const FIELD_LABELS: Record<string, string> = {
  dialogue: '台词',
  promptZh: '提示词',
  duration: '时长',
  promptEn: '英文提示词',
  visualDescription: '画面描述',
};

interface SceneInfo {
  id: number;
  uuid: string;
}

interface ToolCallCardProps {
  toolName: string;
  arguments?: Record<string, any>;
  success?: boolean;
  summary?: string;
  isExecuting?: boolean;
  scenes?: SceneInfo[];
}

function buildDescription(toolName: string, args: Record<string, any> | undefined, scenes: SceneInfo[]): string {
  const sceneMap = new Map(scenes.map(s => [s.uuid, s.id]));

  switch (toolName) {
    case 'modify_scene': {
      const sceneNum = args?.sceneUuid ? sceneMap.get(args.sceneUuid) : undefined;
      const field = args?.field ? (FIELD_LABELS[args.field] || args.field) : '';
      const sceneLabel = sceneNum ? `分镜${sceneNum}` : '分镜';
      return `修改${sceneLabel}的${field}`;
    }
    case 'delete_scene': {
      const sceneNum = args?.sceneUuid ? sceneMap.get(args.sceneUuid) : undefined;
      return sceneNum ? `删除分镜${sceneNum}` : '删除分镜';
    }
    case 'add_scene': {
      const afterNum = args?.afterUuid ? sceneMap.get(args.afterUuid) : undefined;
      return afterNum ? `在分镜${afterNum}后新增分镜` : '新增分镜';
    }
    case 'merge_scenes': {
      const fromNum = args?.fromUuid ? sceneMap.get(args.fromUuid) : undefined;
      const toNum = args?.toUuid ? sceneMap.get(args.toUuid) : undefined;
      if (fromNum && toNum) return `合并分镜${fromNum} → 分镜${toNum}`;
      return '合并分镜';
    }
    case 'split_scene': {
      const sceneNum = args?.sceneUuid ? sceneMap.get(args.sceneUuid) : undefined;
      const count = args?.count || 2;
      const sceneLabel = sceneNum ? `分镜${sceneNum}` : '分镜';
      return `拆分${sceneLabel}为${count}个`;
    }
    case 'reorder_scenes': {
      const fromNum = args?.fromUuid ? sceneMap.get(args.fromUuid) : undefined;
      const toAfterNum = args?.toAfterUuid ? sceneMap.get(args.toAfterUuid) : undefined;
      if (fromNum && toAfterNum !== undefined) return `调整分镜${fromNum}到分镜${toAfterNum}后`;
      return '调整分镜顺序';
    }
    case 'generate_script': {
      const theme = args?.theme || '';
      return theme ? `根据「${theme}」生成脚本` : '生成脚本';
    }
    case 'save_memory': {
      return args?.key ? `保存记忆：${args.key}` : '保存记忆';
    }
    case 'search_memory': {
      return args?.query ? `搜索记忆：${args.query}` : '搜索记忆';
    }
    default:
      return TOOL_LABELS[toolName] || toolName;
  }
}

export function ToolCallCard({ toolName, arguments: args, success, summary, isExecuting, scenes = [] }: ToolCallCardProps) {
  const label = TOOL_LABELS[toolName] || toolName;
  const description = buildDescription(toolName, args, scenes);

  return (
    <div className={`my-2 rounded-lg border text-sm ${
      isExecuting ? 'border-blue-200 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-800' :
      success === true ? 'border-green-200 bg-green-50 dark:bg-green-900/20 dark:border-green-800' :
      success === false ? 'border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800' :
      'border-gray-200 bg-gray-50 dark:bg-gray-800 dark:border-gray-700'
    }`}>
      <div className="flex items-center gap-2 px-3 py-2">
        {isExecuting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
        ) : success === true ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
        ) : success === false ? (
          <XCircle className="h-3.5 w-3.5 text-red-500" />
        ) : (
          <Wrench className="h-3.5 w-3.5 text-gray-500" />
        )}
        <span className="font-medium text-gray-700 dark:text-gray-300">{label}</span>
        {isExecuting && <span className="text-xs text-blue-500">执行中...</span>}
      </div>
      {(summary || description) && (
        <div className="px-3 pb-2 text-xs text-gray-500 dark:text-gray-400 border-t border-inherit pt-1.5 mt-0">
          {summary || description}
        </div>
      )}
    </div>
  );
}
