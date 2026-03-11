'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Agent } from '@/types/agent';
import { Settings, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AgentSelectorProps {
  agent: Agent | null;
  onOpenDialog: () => void;
}

export function AgentSelector({ agent, onOpenDialog }: AgentSelectorProps) {
  return (
    <div className="border border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-900/20 rounded-lg p-3 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Sparkles className="h-4 w-4 text-purple-500 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-600 dark:text-gray-400 mb-0.5">当前智能体</p>
            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
              {agent?.name || '默认智能体'}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onOpenDialog}
          className="flex-shrink-0 h-8 px-2"
        >
          <Settings className="h-4 w-4 text-gray-600 dark:text-gray-400" />
        </Button>
      </div>
    </div>
  );
}
