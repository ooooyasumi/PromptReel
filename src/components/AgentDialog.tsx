'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Card, CardContent } from '@/components/ui/card';
import { Agent } from '@/types/agent';
import { Sparkles, Plus, Trash2, Edit2, Check, Loader2 } from 'lucide-react';
import { CreateAgentDialog } from './CreateAgentDialog';
import { EditAgentDialog } from './EditAgentDialog';

interface AgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentAgent: Agent | null;
  onSelectAgent: (agent: Agent) => void;
}

export function AgentDialog({
  open,
  onOpenChange,
  currentAgent,
  onSelectAgent,
}: AgentDialogProps) {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [selecting, setSelecting] = useState(false);

  // 加载智能体列表
  const loadAgents = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/agents');
      const data = await response.json();
      if (data.agents) {
        setAgents(data.agents);
      }
    } catch (error) {
      console.error('加载智能体列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 删除智能体
  const deleteAgent = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('确定要删除这个智能体吗？')) return;

    try {
      const response = await fetch(`/api/agents/${id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        setAgents(agents.filter(a => a.id !== id));
        // 如果删除的是当前选中的智能体，重置为默认
        if (currentAgent?.id === id) {
          onSelectAgent({ ...agents[0], id: '', name: '默认智能体', prompt: '', createdAt: '', updatedAt: '' });
        }
      }
    } catch (error) {
      console.error('删除智能体失败:', error);
      alert('删除失败，请稍后重试');
    }
  };

  // 选择智能体
  const handleSelectAgent = (agent: Agent) => {
    if (selecting) return;

    try {
      setSelecting(true);
      onSelectAgent(agent);
      onOpenChange(false);
    } finally {
      setSelecting(false);
    }
  };

  // 打开编辑对话框
  const openEditDialog = (agent: Agent, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingAgent(agent);
    setEditOpen(true);
  };

  // 对话框打开时加载列表
  useEffect(() => {
    if (open) {
      loadAgents();
    }
  }, [open]);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              <Sparkles className="h-6 w-6 text-purple-500" />
              智能体管理
            </DialogTitle>
            <DialogDescription className="text-base">
              选择或创建智能体，使用不同的提示词风格创作脚本
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 flex-1 overflow-hidden">
            {/* 创建按钮 */}
            <div className="flex justify-end">
              <Button
                onClick={() => setCreateOpen(true)}
                className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 h-10 px-6"
              >
                <Plus className="mr-2 h-4 w-4" />
                创建智能体
              </Button>
            </div>

            {/* 智能体列表 */}
            <ScrollArea className="flex-1 pr-4">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
                </div>
              ) : agents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Sparkles className="h-12 w-12 text-gray-300 mb-4" />
                  <p className="text-gray-500 text-base">暂无智能体</p>
                  <p className="text-sm text-gray-400 mt-1">创建你的第一个智能体吧</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {agents.map((agent) => {
                    const isSelected = currentAgent?.id === agent.id;
                    return (
                      <Card
                        key={agent.id}
                        className={cn(
                          "cursor-pointer transition-all hover:shadow-md hover:border-purple-300",
                          isSelected ? "border-purple-500 border-2 bg-purple-50 dark:bg-purple-900/20" : "",
                          selecting && "opacity-50 cursor-not-allowed"
                        )}
                        onClick={() => handleSelectAgent(agent)}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-2">
                                <Sparkles className="h-4 w-4 text-purple-500 flex-shrink-0" />
                                <h4 className="font-semibold text-sm truncate">{agent.name}</h4>
                                {isSelected && (
                                  <Check className="h-4 w-4 text-green-500 flex-shrink-0" />
                                )}
                              </div>
                              <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-3">
                                {agent.prompt.substring(0, 150)}...
                              </p>
                            </div>
                            <div className="flex flex-col gap-1 flex-shrink-0">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => openEditDialog(agent, e)}
                                className="h-7 w-7 p-0"
                              >
                                <Edit2 className="h-3.5 w-3.5 text-gray-500" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => deleteAgent(agent.id, e)}
                                className="h-7 w-7 p-0"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-500" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>

      {/* 创建智能体对话框 */}
      <CreateAgentDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={() => {
          setCreateOpen(false);
          loadAgents();
        }}
      />

      {/* 编辑智能体对话框 */}
      <EditAgentDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        agent={editingAgent}
        onSuccess={() => {
          setEditOpen(false);
          setEditingAgent(null);
          loadAgents();
        }}
      />
    </>
  );
}

import { cn } from '@/lib/utils';
