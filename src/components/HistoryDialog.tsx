'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Card, CardContent } from '@/components/ui/card';
import { History, Clock, Trash2, Loader2, Play, MessageSquare } from 'lucide-react';
import { HistoryRecord } from '@/types/history';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { formatDuration } from '@/lib/format';
import { useToast } from './Toast';

interface HistoryDialogProps {
  script?: any;
  currentScript?: any;
  onSelectHistory?: (record: HistoryRecord) => void;
  onBeforeSelectHistory?: () => Promise<void>;
  onSaveHistory?: () => void;
}

export function HistoryDialog({
  script,
  currentScript,
  onSelectHistory,
  onBeforeSelectHistory,
  onSaveHistory
}: HistoryDialogProps) {
  const { error: errorToast } = useToast();
  
  const [histories, setHistories] = useState<HistoryRecord[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [selecting, setSelecting] = useState(false);

  // 加载历史记录 + sessions
  const loadHistories = async () => {
    setLoading(true);
    try {
      const [histRes, sessRes] = await Promise.all([
        fetch('/api/history'),
        fetch('/api/sessions'),
      ]);
      const histData = await histRes.json();
      const sessData = await sessRes.json();

      if ('records' in histData && histData.records) {
        setHistories(histData.records);
      }
      if (sessData.success && sessData.sessions) {
        setSessions(sessData.sessions);
      }
    } catch (error) {
      console.error('加载失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 删除历史记录
  const deleteHistory = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm('确定要删除这条历史记录吗？')) return;

    try {
      const response = await fetch(`/api/history/${id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        setHistories(histories.filter(h => h.id !== id));
      }
    } catch (error) {
      console.error('删除历史记录失败:', error);
      errorToast('删除失败，请稍后重试');
    }
  };

  // 选择历史记录
  const handleSelectHistory = async (record: HistoryRecord) => {
    if (selecting) return;

    try {
      setSelecting(true);

      // 如果有当前脚本正在编辑，先保存
      if (onBeforeSelectHistory && currentScript) {
        await onBeforeSelectHistory();
      }

      if (onSelectHistory) {
        onSelectHistory(record);
        setOpen(false);
      }
    } catch (error) {
      console.error('加载历史记录失败:', error);
    } finally {
      setSelecting(false);
    }
  };

  // 保存当前脚本到历史
  const handleSave = () => {
    if (onSaveHistory) {
      onSaveHistory();
    }
  };

  // 当对话框打开时加载历史记录
  useEffect(() => {
    if (open) {
      loadHistories();
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-full">
          <History className="mr-2 h-4 w-4" />
          历史记录
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-purple-500" />
            历史记录
          </DialogTitle>
          <DialogDescription>
            查看和管理您的脚本历史记录
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* Sessions（新项目） */}
          {sessions.length > 0 && (
            <>
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-purple-500" />
                  项目 (Sessions)
                </h3>
                <span className="text-sm text-gray-500">{sessions.length} 个</span>
              </div>
              <div className="space-y-1.5">
                {sessions.map((session) => (
                  <Card
                    key={session.id}
                    className="cursor-pointer transition-all hover:shadow-md hover:border-purple-300"
                    onClick={() => {
                      // Load session script
                      try {
                        const script = JSON.parse(session.script);
                        if (script?.scenes?.length > 0) {
                          if (onBeforeSelectHistory && currentScript) {
                            onBeforeSelectHistory().then(() => {
                              onSelectHistory?.({
                                id: session.id,
                                title: session.title,
                                theme: script.theme || '',
                                script: script,
                                chatMessages: [],
                                createdAt: session.created_at,
                                updatedAt: session.updated_at,
                              });
                              setOpen(false);
                            });
                            return;
                          }
                          onSelectHistory?.({
                            id: session.id,
                            title: session.title,
                            theme: script.theme || '',
                            script: script,
                            chatMessages: [],
                            createdAt: session.created_at,
                            updatedAt: session.updated_at,
                          });
                          setOpen(false);
                        }
                      } catch {}
                    }}
                  >
                    <CardContent className="p-2.5">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                        <span className="font-medium text-sm truncate">{session.title}</span>
                        <span className="text-[10px] text-gray-400 ml-auto shrink-0">
                          {formatDistanceToNow(new Date(session.updated_at), { addSuffix: true, locale: zhCN })}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </>
          )}

          {/* 历史记录列表（旧项目） */}
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <History className="h-4 w-4 text-gray-500" />
              历史记录
            </h3>
            {histories.length > 0 && (
              <span className="text-sm text-gray-500">{histories.length} 条</span>
            )}
          </div>

          <ScrollArea className="h-[300px] pr-4">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
              </div>
            ) : histories.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <History className="h-8 w-8 text-gray-300 mb-2" />
                <p className="text-sm text-gray-500">暂无历史记录</p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {histories.map((record) => (
                  <Card
                    key={record.id}
                    className={cn(
                      "cursor-pointer transition-all hover:shadow-md hover:border-purple-300",
                      selecting && "opacity-50 cursor-not-allowed"
                    )}
                    onClick={() => handleSelectHistory(record)}
                  >
                    <CardContent className="p-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <Play className="h-3 w-3 text-gray-500 flex-shrink-0" />
                            <h4 className="font-medium text-sm truncate">{record.title}</h4>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-gray-400">
                            <span>时长: {formatDuration(record.script.totalDuration)}</span>
                            <div className="flex items-center gap-0.5">
                              <Clock className="h-2.5 w-2.5" />
                              <span>{formatDistanceToNow(new Date(record.updatedAt), { addSuffix: true, locale: zhCN })}</span>
                            </div>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => deleteHistory(record.id, e)}
                          className="text-red-500 hover:text-red-600 flex-shrink-0 h-6 w-6 p-0"
                          disabled={selecting}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </ScrollArea>
        </div>
      </DialogContent>
    </Dialog>
  );
}
