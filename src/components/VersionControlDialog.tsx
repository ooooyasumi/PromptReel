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
import { GitBranch, Loader2, Undo2, Check } from 'lucide-react';
import { VersionSnapshot } from '@/types/version';
import { cn } from '@/lib/utils';
import { useToast } from './Toast';

interface VersionControlDialogProps {
  historyId: string | null;
  currentVersionId?: string | null;
  onRevert?: (snapshot: VersionSnapshot) => void;
}

/**
 * 格式化时间显示
 * - 一分钟之内：刚刚
 * - 一分钟到59分钟：X分钟前
 * - 1小时以上：X小时前（不显示分钟）
 * - 一天以上：X天前（不显示小时）
 */
function formatTimeAgo(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now.getTime() - date.getTime();
  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSeconds < 60) {
    return '刚刚';
  } else if (diffMinutes < 60) {
    return `${diffMinutes}分钟前`;
  } else if (diffHours < 24) {
    return `${diffHours}小时前`;
  } else if (diffDays < 30) {
    return `${diffDays}天前`;
  } else if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `${months}个月前`;
  } else {
    const years = Math.floor(diffDays / 365);
    return `${years}年前`;
  }
}

export function VersionControlDialog({
  historyId,
  currentVersionId,
  onRevert,
}: VersionControlDialogProps) {
  const { success: successToast, error: errorToast } = useToast();

  const [versions, setVersions] = useState<VersionSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [reverting, setReverting] = useState<string | null>(null);
  const [currentVersionNumber, setCurrentVersionNumber] = useState(1);

  // 加载版本列表
  const loadVersions = async () => {
    if (!historyId) return;

    setLoading(true);
    try {
      const response = await fetch(`/api/versions?historyId=${historyId}`);
      const data = await response.json();

      if ('versions' in data) {
        setVersions(data.versions);
        setCurrentVersionNumber(data.currentVersionNumber || 1);
      } else if ('error' in data) {
        console.error('加载版本列表失败:', data.error);
      }
    } catch (error) {
      console.error('加载版本列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  // 回退到指定版本
  const handleRevert = async (snapshot: VersionSnapshot) => {
    if (reverting) return;

    try {
      setReverting(snapshot.id);

      const response = await fetch(`/api/versions/${snapshot.id}/revert`, {
        method: 'PUT',
      });

      const data = await response.json();

      if (data.success) {
        successToast(`已回退到版本${snapshot.versionNumber}`);
        
        // 更新本地版本列表状态
        setVersions(prev => prev.map(v => ({
          ...v,
          isActive: data.affectedVersions.includes(v.id) ? false : v.isActive,
        })));

        setCurrentVersionNumber(snapshot.versionNumber);

        if (onRevert) {
          onRevert(snapshot);
        }
      } else {
        errorToast('回退失败，请稍后重试');
      }
    } catch (error) {
      console.error('回退版本失败:', error);
      errorToast('回退失败，请稍后重试');
    } finally {
      setReverting(null);
    }
  };

  // 当对话框打开时加载版本列表
  useEffect(() => {
    if (open && historyId) {
      loadVersions();
    }
  }, [open, historyId]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-full">
          <GitBranch className="mr-2 h-4 w-4" />
          版本控制
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitBranch className="h-5 w-5 text-purple-500" />
            版本控制
          </DialogTitle>
          <DialogDescription>
            查看脚本的历史版本，支持回退操作
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          {/* 版本列表 */}
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">版本历史</h3>
            {versions.length > 0 && (
              <span className="text-sm text-gray-500">
                共 {versions.length} 个版本，当前：版本{currentVersionNumber}
              </span>
            )}
          </div>

          <ScrollArea className="h-[400px] pr-4">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
              </div>
            ) : versions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <GitBranch className="h-12 w-12 text-gray-300 mb-4" />
                <p className="text-gray-500">暂无版本记录</p>
                <p className="text-sm text-gray-400 mt-1">修改脚本后会自动创建版本</p>
              </div>
            ) : (
              <div className="space-y-2">
                {versions.map((snapshot) => {
                  const isCurrentVersion = snapshot.versionNumber === currentVersionNumber;
                  const isRevertingThis = reverting === snapshot.id;

                  return (
                    <Card
                      key={snapshot.id}
                      className={cn(
                        "transition-all",
                        isCurrentVersion && "border-purple-300 bg-purple-50/50 dark:bg-purple-900/10",
                        !snapshot.isActive && "opacity-50",
                        reverting && reverting !== snapshot.id && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      <CardContent className="p-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            {/* 版本标题行 */}
                            <div className="flex items-center gap-2 mb-1.5">
                              {/* 状态点 */}
                              <div
                                className={cn(
                                  "h-2.5 w-2.5 rounded-full flex-shrink-0",
                                  snapshot.isActive ? "bg-green-500" : "bg-gray-300"
                                )}
                              />
                              <h4
                                className={cn(
                                  "font-semibold text-sm",
                                  !snapshot.isActive && "text-gray-400"
                                )}
                              >
                                版本{snapshot.versionNumber}
                              </h4>
                              {/* 当前版本标记 */}
                              {isCurrentVersion && (
                                <span className="text-xs bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 px-1.5 py-0.5 rounded">
                                  当前
                                </span>
                              )}
                            </div>

                            {/* 更改摘要 */}
                            <p
                              className={cn(
                                "text-sm mb-2",
                                snapshot.isActive ? "text-gray-700 dark:text-gray-300" : "text-gray-400"
                              )}
                            >
                              {snapshot.changeSummary}
                            </p>

                            {/* 变化信息行 */}
                            <div className="flex items-center gap-4 text-xs text-gray-500">
                              {/* 字数变化 */}
                              <span
                                className={cn(
                                  snapshot.wordCountDiff > 0
                                    ? "text-green-600"
                                    : snapshot.wordCountDiff < 0
                                    ? "text-red-500"
                                    : ""
                                )}
                              >
                                {snapshot.wordCountDiff > 0
                                  ? `+${snapshot.wordCountDiff}字`
                                  : snapshot.wordCountDiff < 0
                                  ? `${snapshot.wordCountDiff}字`
                                  : `${snapshot.totalWords}字`}
                              </span>

                              {/* 分镜变化 */}
                              {snapshot.sceneCountDiff !== 0 && (
                                <span
                                  className={cn(
                                    snapshot.sceneCountDiff > 0
                                      ? "text-green-600"
                                      : "text-red-500"
                                  )}
                                >
                                  {snapshot.sceneCountDiff > 0
                                    ? `+${snapshot.sceneCountDiff}分镜`
                                    : `${snapshot.sceneCountDiff}分镜`}
                                </span>
                              )}

                              {/* 时间 */}
                              <span>{formatTimeAgo(snapshot.createdAt)}</span>
                            </div>
                          </div>

                          {/* 回退按钮 */}
                          {!isCurrentVersion && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRevert(snapshot)}
                              disabled={!!reverting}
                              className={cn(
                                "flex-shrink-0 h-8",
                                snapshot.isActive
                                  ? "text-purple-600 hover:text-purple-700 hover:bg-purple-50"
                                  : "text-gray-400 hover:text-gray-500"
                              )}
                            >
                              {isRevertingThis ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <>
                                  <Undo2 className="h-4 w-4 mr-1" />
                                  回退
                                </>
                              )}
                            </Button>
                          )}

                          {/* 当前版本显示勾 */}
                          {isCurrentVersion && (
                            <div className="flex items-center justify-center h-8 w-8">
                              <Check className="h-4 w-4 text-purple-500" />
                            </div>
                          )}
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
  );
}
