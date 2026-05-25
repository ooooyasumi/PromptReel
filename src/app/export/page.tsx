'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { HistoryDialog } from '@/components/HistoryDialog';
import { VersionControlDialog } from '@/components/VersionControlDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { useToast, ToastContainer } from '@/components/Toast';
import { useAutoSave, SAVE_STATUS_TEXT, SAVE_STATUS_COLOR } from '@/hooks/use-auto-save';
import { VideoScript, ChatMessage, ensureSceneUuids } from '@/types/video';
import { formatDuration } from '@/lib/format';
import { HistoryRecord } from '@/types/history';
import { Loader2, ArrowLeft, Download, Copy, FileText, MessageSquare, Send, Check, FileDown, Save, Home, Cloud, CloudOff } from 'lucide-react';

export default function ExportPage() {
  const router = useRouter();
  
  // Toast 提示
  const { success: successToast, error: errorToast, toasts } = useToast();
  
  const [script, setScript] = useState<VideoScript | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  // 自动保存 Hook
  const {
    saveStatus,
    save,
    flush,
    historyId,
    setHistoryId,
  } = useAutoSave(script, chatMessages, {
    debounceMs: 1500,
    saveOnUnmount: true,
    onSaveSuccess: (result) => {
      if (result.historyId) {
        sessionStorage.setItem('currentHistoryId', result.historyId);
      }
    },
  });

  useEffect(() => {
    // 从sessionStorage加载脚本
    const savedScript = sessionStorage.getItem('videoScript');
    const savedHistoryId = sessionStorage.getItem('currentHistoryId');
    const savedChatMessages = sessionStorage.getItem('chatMessages');

    if (savedScript) {
      const parsed = JSON.parse(savedScript);
      setScript(ensureSceneUuids(parsed));
      setLoading(false);
    } else {
      router.push('/generate-script');
    }
    if (savedHistoryId) {
      setHistoryId(savedHistoryId);
    }
    if (savedChatMessages) {
      setChatMessages(JSON.parse(savedChatMessages));
    }
  }, [router, setHistoryId]);

  // 保存chatMessages到sessionStorage
  useEffect(() => {
    sessionStorage.setItem('chatMessages', JSON.stringify(chatMessages));
  }, [chatMessages]);

  // 自动保存：监听脚本变化
  useEffect(() => {
    if (script) {
      // 同步到 sessionStorage
      sessionStorage.setItem('videoScript', JSON.stringify(script));
      // 触发自动保存
      save();
    }
  }, [script, save]);

  // 自动保存：监听对话记录变化
  useEffect(() => {
    if (chatMessages.length > 0) {
      // 触发自动保存（包含最新的 chatMessages）
      save();
    }
  }, [chatMessages, save]);

  // 手动保存（立即保存，创建版本）
  const handleManualSave = useCallback(async () => {
    if (!script) {
      errorToast('没有可保存的脚本');
      return;
    }
    // 手动保存时创建版本
    await flush();
    save({ createVersion: true, snapshotDescription: '用户手动保存', immediate: true });
  }, [script, flush, save, errorToast]);

  // 选择历史记录
  const handleSelectHistory = (record: HistoryRecord) => {
    setScript(record.script);
    setHistoryId(record.id);
    sessionStorage.setItem('videoScript', JSON.stringify(record.script));
    sessionStorage.setItem('currentHistoryId', record.id);
    setChatMessages(record.chatMessages || []);
    successToast(`已加载历史记录：${record.title}`);
    // 跳转到确认提示词页面
    router.push('/confirm-prompt');
  };

  // 处理快捷键 Ctrl+S / Command+S
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleManualSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleManualSave]);

  // 点击进度指示器时的处理
  const handleProgressClick = async (step: number) => {
    // 保存当前状态（立即保存）
    await flush();

    // 跳转到对应页面
    switch (step) {
      case 1:
        router.push('/generate-script');
        break;
      case 2:
        router.push('/confirm-prompt');
        break;
      case 3:
        // 当前页面，不做处理
        break;
    }
  };

  const handleChat = async () => {
    if (!chatInput.trim() || isChatting) return;

    const userMessage: ChatMessage = {
      role: 'user',
      content: chatInput.trim(),
    };

    setChatMessages((prev) => [...prev, userMessage]);
    setIsChatting(true);
    setChatInput('');

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: chatMessages.concat(userMessage),
          currentScript: script,
        }),
      });

      const data = await response.json();

      if (data.response) {
        const assistantMessage: ChatMessage = {
          role: 'assistant',
          content: data.response,
        };
        setChatMessages((prev) => [...prev, assistantMessage]);
      }

      // 如果AI返回了修改后的脚本，更新脚本
      if (data.script) {
        setScript(data.script);
        sessionStorage.setItem('videoScript', JSON.stringify(data.script));
      }
    } catch (error) {
      const errorMessage: ChatMessage = {
        role: 'assistant',
        content: '抱歉，AI对话失败，请稍后重试。',
      };
      setChatMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsChatting(false);
    }
  };

  // 生成视频脚本Markdown内容
  const generateScriptMarkdown = () => {
    if (!script) return '';

    let markdown = `# ${script.title}\n\n`;
    markdown += `## 基本信息\n\n`;
    markdown += `**主题：** ${script.theme}\n\n`;
    markdown += `**类别：** ${script.category}\n\n`;
    markdown += `**简介：** ${script.description}\n\n`;
    markdown += `**总时长：** ${formatDuration(script.totalDuration)}\n\n`;
    markdown += `**标签：** ${script.tags.join('、')}\n\n`;

    markdown += `## 分镜详情\n\n`;

    script.scenes.forEach((scene) => {
      markdown += `### 镜头 ${scene.id} (${scene.duration}秒)\n\n`;
      markdown += `**台词：**\n${scene.dialogue}\n\n`;
      markdown += `**画面描述：**\n${scene.visualDescription}\n\n`;
      markdown += `**视频生成提示词（中文）：**\n${scene.promptZh}\n\n`;
      markdown += `**视频生成提示词（英文）：**\n${scene.promptEn}\n\n`;
      markdown += `---\n\n`;
    });

    return markdown;
  };

  // 生成纯台词内容
  const generateDialogueContent = () => {
    if (!script) return '';

    // 只返回纯台词，每行一个
    const lines: string[] = [];
    script.scenes.forEach((scene) => {
      // 移除括号中的提示（包括中文和英文括号）
      const cleanDialogue = scene.dialogue
        .replace(/（[^）]*）/g, '')
        .replace(/\([^)]*\)/g, '')
        .trim();

      if (cleanDialogue) {
        lines.push(cleanDialogue);
      }
    });

    return lines.join('\n');
  };

  // 复制到剪贴板
  const copyToClipboard = async (content: string, type: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch (error) {
      alert('复制失败，请手动复制');
    }
  };

  // 下载Markdown文件
  const downloadMarkdown = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  // 下载纯文本文件
  const downloadText = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-purple-500" />
      </div>
    );
  }

  if (!script) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50 to-purple-50 dark:from-gray-900 dark:via-blue-900 dark:to-purple-900">
      <div className="container mx-auto px-4 py-8">
        {/* 头部导航 */}
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-gray-500 to-blue-500 text-white">
              <FileDown className="h-5 w-5" />
            </div>
            <div className="flex flex-col justify-center">
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white bg-gradient-to-r from-gray-600 to-blue-600 bg-clip-text text-transparent">灵感卷轴</h1>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Prompt Reel</p>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <VersionControlDialog
              historyId={historyId}
              onRevert={(snapshot) => {
                if (snapshot.script) {
                  setScript(snapshot.script);
                  sessionStorage.setItem('videoScript', JSON.stringify(snapshot.script));
                  // 同时恢复对话记录
                  if (snapshot.chatMessages) {
                    setChatMessages(snapshot.chatMessages);
                    sessionStorage.setItem('chatMessages', JSON.stringify(snapshot.chatMessages));
                  }
                  successToast(`已回退到版本${snapshot.versionNumber}`);
                  // 回退后跳转到确认提示词页面
                  router.push('/confirm-prompt');
                }
              }}
            />
            <HistoryDialog
              onSelectHistory={handleSelectHistory}
              currentScript={script}
              onBeforeSelectHistory={() => flush()}
            />
            <SettingsDialog />
            <Button
              variant="outline"
              onClick={() => router.push('/')}
              className="rounded-full"
            >
              <Home className="mr-2 h-4 w-4" />
              回到首页
            </Button>
          </div>
        </div>

        {/* 进度指示器 + 保存状态 */}
        <div className="mb-8 flex items-center justify-between">
          {/* 保存状态 - 左侧 */}
          <div className="flex items-center gap-2 ml-4 min-w-[100px]">
            {saveStatus === 'saving' ? (
              <div className="flex items-center gap-1.5 text-sm text-blue-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>保存中...</span>
              </div>
            ) : saveStatus === 'saved' ? (
              <div className="flex items-center gap-1.5 text-sm text-gray-700 dark:text-gray-300">
                <Cloud className="h-4 w-4" />
                <span>已同步</span>
              </div>
            ) : saveStatus === 'error' ? (
              <div className="flex items-center gap-1.5 text-sm text-red-500 cursor-pointer hover:text-red-600" onClick={handleManualSave}>
                <CloudOff className="h-4 w-4" />
                <span>保存失败，点击重试</span>
              </div>
            ) : saveStatus === 'pending' ? (
              <div className="flex items-center gap-1.5 text-sm text-amber-600">
                <Cloud className="h-4 w-4" />
                <span>待保存</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-sm text-gray-400">
                <Cloud className="h-4 w-4" />
                <span>未编辑</span>
              </div>
            )}
          </div>

          {/* 进度指示器 - 中间 */}
          <div className="flex items-center justify-center gap-4">
            <div
              className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity"
              onClick={() => handleProgressClick(1)}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
                1
              </div>
              <span className="text-sm font-medium text-gray-500">生成脚本</span>
            </div>
            <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
            <div
              className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity"
              onClick={() => handleProgressClick(2)}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
                2
              </div>
              <span className="text-sm font-medium text-gray-500">确认提示词</span>
            </div>
            <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
            <div
              className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity"
              onClick={() => handleProgressClick(3)}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-500 text-white font-semibold">
                3
              </div>
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">导出脚本</span>
            </div>
          </div>

          {/* 右侧占位，保持进度居中 */}
          <div className="min-w-[100px]" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3 items-stretch">
          {/* 左侧：AI对话和基本信息 */}
          <div className="lg:col-span-1 space-y-6">
            {/* 视频基本信息 */}
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-gray-500" />
                  脚本信息
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">标题</p>
                  <p className="mt-1 text-base font-semibold text-gray-900 dark:text-white">
                    {script.title}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">主题</p>
                  <p className="mt-1 text-base text-gray-700 dark:text-gray-300">
                    {script.theme}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">类别</p>
                  <p className="mt-1 text-base text-gray-700 dark:text-gray-300">
                    {script.category}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">总时长</p>
                  <p className="mt-1 text-lg font-bold text-gray-900 dark:text-white">
                    {formatDuration(script.totalDuration)}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">标签</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {script.tags.map((tag, index) => (
                      <Badge key={index} variant="secondary">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* AI对话 */}
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-blue-500" />
                  AI助手
                </CardTitle>
                <CardDescription>
                  与AI对话，进一步优化脚本内容
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ScrollArea className="h-[250px] w-full pr-4">
                  <div className="space-y-4">
                    {chatMessages.length === 0 && (
                      <div className="text-center py-8 text-sm text-gray-500">
                        <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>开始与AI对话，优化脚本内容</p>
                      </div>
                    )}
                    {chatMessages.map((msg, index) => (
                      <div
                        key={index}
                        className={`flex ${
                          msg.role === 'user' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <div
                          className={`max-w-[85%] rounded-lg p-3 ${
                            msg.role === 'user'
                              ? 'bg-blue-500 text-white'
                              : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white'
                          }`}
                        >
                          <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      </div>
                    ))}
                    {isChatting && (
                      <div className="flex justify-start">
                        <div className="bg-gray-100 dark:bg-gray-800 rounded-lg p-3">
                          <Loader2 className="h-4 w-4 animate-spin text-gray-500" />
                        </div>
                      </div>
                    )}
                  </div>
                </ScrollArea>

                <div className="flex gap-2 items-end">
                  <Textarea
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleChat();
                      }
                    }}
                    placeholder="输入修改要求... (Enter发送，Shift+Enter换行)"
                    disabled={isChatting}
                    className="flex-1 min-h-[40px] max-h-[120px] resize-none"
                    rows={1}
                  />
                  <Button
                    onClick={handleChat}
                    disabled={!chatInput.trim() || isChatting}
                    size="icon"
                    className="flex-shrink-0"
                  >
                    {isChatting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 右侧：导出功能 */}
          <div className="lg:col-span-2 h-full flex flex-col space-y-6">
            {/* 导出完整脚本 */}
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-purple-500" />
                  导出完整脚本
                </CardTitle>
                <CardDescription>
                  包含完整的视频信息、分镜详情和视频生成提示词
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[270px] w-full pr-4 rounded-lg border bg-gray-50 dark:bg-gray-800 p-4">
                  <pre className="text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                    {generateScriptMarkdown().slice(0, 500)}...
                  </pre>
                </ScrollArea>
                <div className="mt-4 flex gap-3">
                  <Button
                    onClick={() => copyToClipboard(generateScriptMarkdown(), 'script')}
                    variant="outline"
                    className="flex-1"
                  >
                    {copied === 'script' ? (
                      <>
                        <Check className="mr-2 h-4 w-4" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="mr-2 h-4 w-4" />
                        复制到剪贴板
                      </>
                    )}
                  </Button>
                  <Button
                    onClick={() => downloadMarkdown(generateScriptMarkdown(), `${script.title}_完整脚本.md`)}
                    className="flex-1"
                  >
                    <Download className="mr-2 h-4 w-4" />
                    下载MD文件
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* 导出纯台词 */}
            <Card className="shadow-xl flex-1">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-green-500" />
                  导出纯台词
                </CardTitle>
                <CardDescription>
                  仅包含台词内容，已移除括号中的提示
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[270px] w-full pr-4 rounded-lg border bg-gray-50 dark:bg-gray-800 p-4">
                  <pre className="text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                    {generateDialogueContent().slice(0, 500)}...
                  </pre>
                </ScrollArea>
                <div className="mt-4 flex gap-3">
                  <Button
                    onClick={() => copyToClipboard(generateDialogueContent(), 'dialogue')}
                    variant="outline"
                    className="flex-1"
                  >
                    {copied === 'dialogue' ? (
                      <>
                        <Check className="mr-2 h-4 w-4" />
                        已复制
                      </>
                    ) : (
                      <>
                        <Copy className="mr-2 h-4 w-4" />
                        复制到剪贴板
                      </>
                    )}
                  </Button>
                  <Button
                    onClick={() => downloadText(generateDialogueContent(), `${script.title}_纯台词.txt`)}
                    className="flex-1"
                  >
                    <Download className="mr-2 h-4 w-4" />
                    下载文件
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Toast 提示 */}
      <ToastContainer toasts={toasts} />
    </div>
  );
}
