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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { Agent } from '@/types/agent';

interface EditAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agent: Agent | null;
  onSuccess: () => void;
}

export function EditAgentDialog({
  open,
  onOpenChange,
  agent,
  onSuccess,
}: EditAgentDialogProps) {
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);

  // 当对话框打开时，加载智能体数据
  useEffect(() => {
    if (open && agent) {
      setName(agent.name);
      setPrompt(agent.prompt);
    }
  }, [open, agent]);

  const handleUpdate = async () => {
    if (!agent) return;
    if (!name.trim() || !prompt.trim()) {
      alert('请填写智能体名称和提示词');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`/api/agents/${agent.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          prompt: prompt.trim(),
        }),
      });

      if (response.ok) {
        onSuccess();
      } else {
        alert('更新失败，请稍后重试');
      }
    } catch (error) {
      console.error('更新智能体失败:', error);
      alert('更新失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!agent) return;
    if (!confirm(`确定要删除智能体"${agent.name}"吗？`)) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/agents/${agent.id}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        onSuccess();
      } else {
        alert('删除失败，请稍后重试');
      }
    } catch (error) {
      console.error('删除智能体失败:', error);
      alert('删除失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">编辑智能体</DialogTitle>
          <DialogDescription className="text-base">
            修改智能体的名称和提示词
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="space-y-2">
            <Label htmlFor="edit-name" className="text-base font-semibold">
              智能体名称 <span className="text-red-500">*</span>
            </Label>
            <Input
              id="edit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              className="h-11 text-base"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-prompt" className="text-base font-semibold">
              智能体提示词 <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="edit-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="min-h-[400px] resize-y"
              disabled={loading}
            />
          </div>
        </div>

        <div className="flex justify-between gap-3 pt-4 border-t sticky bottom-0 bg-background pb-2">
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={loading}
            className="h-10 px-6"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                删除中...
              </>
            ) : (
              '删除智能体'
            )}
          </Button>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              className="h-10 px-6"
            >
              取消
            </Button>
            <Button
              onClick={handleUpdate}
              disabled={loading}
              className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 h-10 px-6"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  保存中...
                </>
              ) : (
                '保存'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
