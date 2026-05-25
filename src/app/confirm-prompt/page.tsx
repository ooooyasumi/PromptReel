'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { HistoryDialog } from '@/components/HistoryDialog';
import { VersionControlDialog } from '@/components/VersionControlDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { useToast, ToastContainer } from '@/components/Toast';
import { useAutoSave, SAVE_STATUS_TEXT, SAVE_STATUS_COLOR } from '@/hooks/use-auto-save';
import { VideoScript, Scene, ChatMessage } from '@/types/video';
import { formatDuration } from '@/lib/format';
import { HistoryRecord } from '@/types/history';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { SceneTag, MessageContent, TagInput } from '@/components/scene-tag';
import { Loader2, Send, Edit2, Check, ArrowLeft, Sparkles, FileText, Save, Home, Copy, Cloud, CloudOff, Quote } from 'lucide-react';

export default function ConfirmPromptPage() {
  const router = useRouter();
  const [script, setScript] = useState<VideoScript | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [editedScene, setEditedScene] = useState<number | null>(null);
  const [editedPrompts, setEditedPrompts] = useState<{ [key: number]: { promptEn: string; promptZh: string } }>({});
  const [highlightedScenes, setHighlightedScenes] = useState<number[]>([]); // 高亮显示变化的分镜
  const [highlightedUuid, setHighlightedUuid] = useState<string | null>(null); // 高亮显示的分镜 uuid
  const [chatMode, setChatMode] = useState<'agent' | 'qa'>('agent'); // AI对话模式
  const chatContainerRef = useRef<HTMLDivElement>(null); // 对话容器引用
  const userScrolledRef = useRef(false); // 用户是否手动滚动
  const lastMessageIndexRef = useRef(chatMessages.length); // 上次消息数量

  // Toast 提示
  const { success, toasts } = useToast();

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
      setScript(JSON.parse(savedScript));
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

  // 自动滚动到底部 - 当新消息时
  useEffect(() => {
    if (chatMessages.length > lastMessageIndexRef.current) {
      // 只有在用户没有手动滚动时才自动滚动
      if (!userScrolledRef.current && chatContainerRef.current) {
        chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
      }
      lastMessageIndexRef.current = chatMessages.length;
    }
  }, [chatMessages]);

  // 检测用户手动滚动
  const handleScroll = useCallback(() => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    // 如果用户滚动到底部附近（20px以内），认为用户想要跟随
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 20;
    userScrolledRef.current = !isAtBottom;
  }, []);

  // 手动保存（立即保存，创建版本）
  const handleManualSave = useCallback(async () => {
    if (!script) {
      success('没有可保存的脚本');
      return;
    }
    // 手动保存时创建版本
    await flush();
    save({ createVersion: true, snapshotDescription: '用户手动保存', immediate: true });
  }, [script, flush, save, success]);

  // 选择历史记录
  const handleSelectHistory = (record: HistoryRecord) => {
    setScript(record.script);
    setHistoryId(record.id);
    sessionStorage.setItem('videoScript', JSON.stringify(record.script));
    sessionStorage.setItem('currentHistoryId', record.id);
    setChatMessages(record.chatMessages || []);
    success(`已加载历史记录：${record.title}`);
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
        // 当前页面，不做处理
        break;
      case 3:
        router.push('/export');
        break;
    }
  };

  // 复制功能
  const handleCopy = async (text: string, type: string = 'text') => {
    try {
      await navigator.clipboard.writeText(text);
      success(`${type}已复制到剪贴板`);
    } catch (error) {
      console.error('复制失败:', error);
      success('复制失败，请手动复制');
    }
  };

  const handleCopyDescription = async () => {
    if (!script) return;
    const tags = script.tags.map(tag => `#${tag}`).join(' ');
    const text = `${script.description} ${tags}`;
    await handleCopy(text, '简介');
  };

  // 复制分镜引用到对话框
  const handleCopyReference = async (scene: Scene) => {
    const reference = `[scene:${scene.uuid}]`;
    await navigator.clipboard.writeText(reference);
    success(`分镜引用已复制到剪贴板`);
    // 自动插入到对话框光标位置
    const insertFn = (window as any).__tagInputInsertRef;
    if (insertFn) {
      insertFn(reference);
    } else {
      setChatInput(prev => prev + reference);
    }
  };

  // 点击分镜引用跳转并高亮
  const handleSceneReferenceClick = (uuid: string) => {
    setHighlightedUuid(uuid);
    // 滚动到对应分镜
    const sceneIndex = script?.scenes.findIndex(s => s.uuid === uuid) ?? -1;
    if (sceneIndex !== -1) {
      setHighlightedScenes([script!.scenes[sceneIndex].id]);
    }
    // 3秒后取消高亮
    setTimeout(() => {
      setHighlightedUuid(null);
      setHighlightedScenes([]);
    }, 3000);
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
    
    // 用户发送消息后，自动跟随滚动
    userScrolledRef.current = false;

    try {
      // 使用非流式 API（稳定可靠）
      const response = await fetch('/api/script/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: chatInput.trim(),
          currentScript: script,
          mode: chatMode,
          conversationHistory: chatMessages.slice(-10),
        }),
      });

      const data = await response.json();

      // 每次必有反馈
      const aiReply = data.response || data.summary || '已收到你的消息';
      
      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: aiReply,
      };
      setChatMessages((prev) => [...prev, assistantMessage]);

      // 如果有操作执行，更新高亮显示
      if (data.changedScenes && data.changedScenes.length > 0) {
        setHighlightedScenes(data.changedScenes);
        setTimeout(() => setHighlightedScenes([]), 3000);
      }

      // 如果返回了更新后的脚本
      if (data.script) {
        setScript(data.script);
        sessionStorage.setItem('videoScript', JSON.stringify(data.script));
        
        if (data.validation) {
          const validationMessage: ChatMessage = {
            role: 'assistant',
            content: `📊 当前状态：${data.validation.sceneCount}个分镜，${data.validation.totalDuration}秒`,
          };
          setChatMessages((prev) => [...prev, validationMessage]);
        }
        
        save({ createVersion: true, snapshotDescription: 'AI 修改脚本', immediate: true });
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

  const handleEditPrompt = (sceneId: number, field: 'promptEn' | 'promptZh', value: string) => {
    setEditedPrompts((prev) => ({
      ...prev,
      [sceneId]: {
        ...prev[sceneId],
        [field]: value,
      },
    }));
  };

  const handleSavePrompt = (sceneId: number) => {
    if (!script) return;

    const updatedScenes = script.scenes.map((scene) => {
      if (scene.id === sceneId && editedPrompts[sceneId]) {
        return {
          ...scene,
          ...editedPrompts[sceneId],
        };
      }
      return scene;
    });

    const updatedScript = {
      ...script,
      scenes: updatedScenes,
    };

    setScript(updatedScript);
    sessionStorage.setItem('videoScript', JSON.stringify(updatedScript));
    setEditedScene(null);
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
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 dark:from-gray-900 dark:via-blue-900 dark:to-purple-900">
      <div className="container mx-auto px-4 py-8">
        {/* 头部导航 */}
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div className="flex flex-col justify-center">
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">灵感卷轴</h1>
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
                  success(`已回退到版本${snapshot.versionNumber}`);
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
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-white font-semibold">
                2
              </div>
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">确认提示词</span>
            </div>
            <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
            <div
              className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity"
              onClick={() => handleProgressClick(3)}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
                3
              </div>
              <span className="text-sm font-medium text-gray-500">导出脚本</span>
            </div>
          </div>

          {/* 右侧占位，保持进度居中 */}
          <div className="min-w-[100px]" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3 items-stretch">
          {/* 左侧：视频概览和AI对话 */}
          <div className="lg:col-span-1 space-y-6 sticky top-4 self-start">
            {/* 视频概览卡片 */}
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-purple-500" />
                  视频概览
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">标题</Label>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopy(script.title, '标题')}
                      className="h-8 w-8 p-0"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="mt-1 text-base text-gray-700 dark:text-gray-300">{script.title}</p>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">简介</Label>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleCopyDescription}
                      className="h-8 w-8 p-0"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">{script.description}</p>
                </div>
                <div>
                  <Label className="text-sm font-semibold">主题</Label>
                  <p className="mt-1 text-base text-gray-700 dark:text-gray-300">{script.theme}</p>
                </div>
                <div>
                  <Label className="text-sm font-semibold">类别</Label>
                  <p className="mt-1 text-base text-gray-700 dark:text-gray-300">{script.category}</p>
                </div>
                <div>
                  <Label className="text-sm font-semibold">标签</Label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {script.tags.map((tag, index) => (
                      <Badge key={index} variant="secondary" className="text-xs">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="pt-4 border-t">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">总时长</span>
                    <span className="text-lg font-bold text-purple-600">{formatDuration(script.totalDuration)}</span>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-sm font-semibold">分镜数量</span>
                    <span className="text-lg font-bold text-blue-600">{script.scenes.length}个</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* AI对话卡片 */}
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-purple-500" />
                  AI助手
                </CardTitle>
                <CardDescription>
                  与AI对话，修改脚本、增删分镜
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div 
                  ref={chatContainerRef}
                  onScroll={handleScroll}
                  className="h-[300px] overflow-y-auto pr-4 space-y-4"
                >
                  <div className="space-y-4">
                    {chatMessages.length === 0 ? (
                      <div className="flex items-center justify-center h-full text-sm text-gray-500">
                        开始与AI对话，我可以帮你修改脚本...
                      </div>
                    ) : (
                      chatMessages.map((msg, index) => (
                        <div
                          key={index}
                          className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[80%] rounded-lg p-3 text-sm overflow-x-hidden ${
                              msg.role === 'user'
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200'
                            }`}
                          >
                            {msg.role === 'user' ? (
                              // 用户消息：支持 [scene:xxx] 解析
                              <MessageContent
                                content={msg.content}
                                scenes={script?.scenes || []}
                                onSceneClick={handleSceneReferenceClick}
                              />
                            ) : (
                              // AI 消息：Markdown 渲染 + [scene:xxx] 解析
                              <div className="markdown-content [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold [&_em]:italic [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_li]:my-1 [&_table]:border-collapse [&_table]:w-full [&_th]:border [&_th]:border-gray-300 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-gray-300 [&_td]:px-2 [&_td]:py-1 [&_code]:bg-gray-200 [&_code]:dark:bg-gray-700 [&_code]:px-1 [&_code]:rounded [&_pre]:bg-gray-200 [&_pre]:dark:bg-gray-700 [&_pre]:p-2 [&_pre]:rounded [&_pre]:overflow-x-auto [&_pre_code]:bg-transparent">
                                <MarkdownRenderer>
                                  {msg.content || '*正在思考...*'}
                                </MarkdownRenderer>
                                {msg.content && /\[scene:\[^\]]+\]/.test(msg.content) && (
                                  <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-700">
                                    <span className="text-xs text-gray-500 mr-2">快速跳转：</span>
                                    <MessageContent
                                      content={msg.content}
                                      scenes={script?.scenes || []}
                                      onSceneClick={handleSceneReferenceClick}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <Separator className="my-4" />
                
                {/* AI 模式切换 */}
                <div className="flex items-center gap-2 mb-3">
                  <span className="text-xs text-gray-500">AI模式：</span>
                  <div className="flex rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setChatMode('agent')}
                      className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                        chatMode === 'agent'
                          ? 'bg-purple-500 text-white'
                          : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                      }`}
                    >
                      Agent模式
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatMode('qa')}
                      className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                        chatMode === 'qa'
                          ? 'bg-purple-500 text-white'
                          : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                      }`}
                    >
                      问答模式
                    </button>
                  </div>
                  <span className="text-xs text-gray-400">
                    {chatMode === 'agent' ? '可修改脚本' : '仅问答'}
                  </span>
                </div>
                
                <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <TagInput
                      value={chatInput}
                      onChange={setChatInput}
                      scenes={script?.scenes || []}
                      onSceneClick={handleSceneReferenceClick}
                      placeholder="输入你的需求... (Enter发送，Shift+Enter换行)"
                      disabled={isChatting}
                      onSend={handleChat}
                    />
                  </div>
                  <Button
                    onClick={handleChat}
                    disabled={isChatting || !chatInput.trim()}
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

          {/* 右侧：分镜列表 */}
          <div className="lg:col-span-2 h-full">
            <Card className="shadow-xl h-full flex flex-col">
              <CardHeader>
                <CardTitle>分镜头脚本</CardTitle>
                <CardDescription>
                  每个镜头的台词和视频生成提示词
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 min-h-0 relative">
                <ScrollArea className="absolute inset-0 w-full pr-4">
                  <div className="space-y-4">
                    {script.scenes.map((scene, index) => (
                      <Card 
                        key={scene.id} 
                        id={`scene-${scene.uuid}`}
                        className={`border-2 transition-all duration-500 ${
                          highlightedScenes.includes(scene.id) || highlightedUuid === scene.uuid
                            ? 'border-yellow-400 bg-yellow-50 dark:bg-yellow-900/20 ring-2 ring-yellow-400'
                            : 'border-gray-200 dark:border-gray-700'
                        }`}
                      >
                        <CardHeader className="pb-4">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-white font-bold">
                                {scene.id}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <CardTitle className="text-lg">镜头 {scene.id}</CardTitle>
                                  <SceneTag 
                                    uuid={scene.uuid} 
                                    sceneIndex={index}
                                    onClick={handleSceneReferenceClick}
                                   
                                  />
                                </div>
                                <div className="flex items-center gap-2 mt-1">
                                  <Badge variant="outline" className="text-xs">
                                    {scene.duration}秒
                                  </Badge>
                                  <Badge variant="secondary" className="text-xs">
                                    9:16竖屏
                                  </Badge>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              {/* 复制引用按钮 */}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleCopyReference(scene)}
                                title="复制引用到对话框"
                                className="h-8 w-8 p-0 text-purple-500 hover:text-purple-600 hover:bg-purple-50"
                              >
                                <Quote className="h-4 w-4" />
                              </Button>
                              {editedScene !== scene.id ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setEditedScene(scene.id)}
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleSavePrompt(scene.id)}
                                >
                                  <Check className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {/* 视觉描述 */}
                          <div>
                            <Label className="text-sm font-semibold">视觉描述</Label>
                            <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
                              {scene.visualDescription}
                            </p>
                          </div>

                          {/* 台词 */}
                          <div>
                            <Label className="text-sm font-semibold">台词</Label>
                            <p className="mt-1 text-base text-gray-900 dark:text-white font-medium">
                              {scene.dialogue}
                            </p>
                          </div>

                          {/* 英文提示词 */}
                          <div>
                            <div className="flex items-center justify-between">
                              <Label className="text-sm font-semibold">英文视频生成提示词</Label>
                              {editedScene !== scene.id && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleCopy(scene.promptEn, '英文提示词')}
                                  className="h-8 w-8 p-0"
                                >
                                  <Copy className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                            {editedScene === scene.id ? (
                              <Textarea
                                value={
                                  editedPrompts[scene.id]?.promptEn || scene.promptEn
                                }
                                onChange={(e) =>
                                  handleEditPrompt(scene.id, 'promptEn', e.target.value)
                                }
                                rows={3}
                                className="mt-1 text-sm resize-none"
                              />
                            ) : (
                              <div className="mt-1 rounded-lg bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                                {scene.promptEn}
                              </div>
                            )}
                          </div>

                          {/* 中文提示词 */}
                          <div>
                            <div className="flex items-center justify-between">
                              <Label className="text-sm font-semibold">中文视频生成提示词</Label>
                              {editedScene !== scene.id && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleCopy(scene.promptZh, '中文提示词')}
                                  className="h-8 w-8 p-0"
                                >
                                  <Copy className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                            {editedScene === scene.id ? (
                              <Textarea
                                value={
                                  editedPrompts[scene.id]?.promptZh || scene.promptZh
                                }
                                onChange={(e) =>
                                  handleEditPrompt(scene.id, 'promptZh', e.target.value)
                                }
                                rows={2}
                                className="mt-1 text-sm resize-none"
                              />
                            ) : (
                              <div className="mt-1 rounded-lg bg-gray-50 p-3 text-sm text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                                {scene.promptZh}
                              </div>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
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
