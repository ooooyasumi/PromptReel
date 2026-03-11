'use client';

import { useState } from 'react';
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

interface CreateAgentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function CreateAgentDialog({
  open,
  onOpenChange,
  onSuccess,
}: CreateAgentDialogProps) {
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreate = async () => {
    if (!name.trim() || !prompt.trim()) {
      alert('请填写智能体名称和提示词');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          prompt: prompt.trim(),
        }),
      });

      if (response.ok) {
        onSuccess();
        setName('');
        setPrompt('');
      } else {
        alert('创建失败，请稍后重试');
      }
    } catch (error) {
      console.error('创建智能体失败:', error);
      alert('创建失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">创建智能体</DialogTitle>
          <DialogDescription className="text-base">
            创建一个新的智能体，定义其名称和提示词风格
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="space-y-2">
            <Label htmlFor="name" className="text-base font-semibold">
              智能体名称 <span className="text-red-500">*</span>
            </Label>
            <Input
              id="name"
              placeholder="例如：情感故事专家"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              className="h-11 text-base"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="prompt" className="text-base font-semibold">
              智能体提示词 <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="prompt"
              placeholder="输入智能体的提示词，描述其角色、任务和输出格式..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="min-h-[400px] resize-y"
              disabled={loading}
            />
            <p className="text-sm text-gray-500 mt-2 leading-relaxed">
              提示词将指导 AI 如何生成脚本。请详细描述智能体的角色、任务要求和输出格式。
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t sticky bottom-0 bg-background pb-2">
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              setName('');
              setPrompt('');
            }}
            disabled={loading}
            className="h-10 px-6"
          >
            取消
          </Button>
          <Button
            onClick={handleCreate}
            disabled={loading}
            className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 h-10 px-6"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                创建中...
              </>
            ) : (
              '创建'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
