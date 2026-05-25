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

interface ToolCallCardProps {
  toolName: string;
  args?: Record<string, any>;
  success?: boolean;
  summary?: string;
  isExecuting?: boolean;
}

export function ToolCallCard({ toolName, args, success, summary, isExecuting }: ToolCallCardProps) {
  const label = TOOL_LABELS[toolName] || toolName;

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
      {summary && (
        <div className="px-3 pb-2 text-xs text-gray-500 dark:text-gray-400 border-t border-inherit pt-1.5 mt-0">
          {summary}
        </div>
      )}
    </div>
  );
}
