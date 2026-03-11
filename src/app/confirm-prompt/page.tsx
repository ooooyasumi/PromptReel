'use client';

import { useState, useEffect, Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { HistoryDialog } from '@/components/HistoryDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { useToast, ToastContainer } from '@/components/Toast';
import { VideoScript, Scene, ChatMessage } from '@/types/video';
import { HistoryRecord } from '@/types/history';
import { Loader2, Send, Edit2, Check, ArrowLeft, Sparkles, FileText, Save, Home, Copy } from 'lucide-react';

export default function ConfirmPromptPage() {
  const router = useRouter();
  const [script, setScript] = useState<VideoScript | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [editedScene, setEditedScene] = useState<number | null>(null);
  const [editedPrompts, setEditedPrompts] = useState<{ [key: number]: { promptEn: string; promptZh: string } }>({});

  // 历史记录相关
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // Toast 提示
  const { success, toasts } = useToast();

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
      setCurrentHistoryId(savedHistoryId);
    }
    if (savedChatMessages) {
      setChatMessages(JSON.parse(savedChatMessages));
    }
  }, [router]);

  // 保存chatMessages到sessionStorage
  useEffect(() => {
    sessionStorage.setItem('chatMessages', JSON.stringify(chatMessages));
  }, [chatMessages]);

  // 保存到历史记录
  const saveToHistory = async () => {
    if (!script) {
      success('没有可保存的脚本');
      return;
    }

    try {
      setSaveStatus('保存中...');

      // 使用 POST 接口，传入 id（如果存在）
      // POST 接口会自动判断是更新还是创建
      const response = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentHistoryId || undefined,
          title: script.title,
          theme: script.theme,
          script,
          chatMessages: chatMessages,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        setCurrentHistoryId(data.record.id);
        sessionStorage.setItem('currentHistoryId', data.record.id);
        setSaveStatus('已保存');
        setTimeout(() => setSaveStatus(null), 2000);
      } else {
        throw new Error('保存失败');
      }
    } catch (error) {
      console.error('保存失败:', error);
      setSaveStatus('保存失败');
      setTimeout(() => setSaveStatus(null), 2000);
    }
  };

  // 选择历史记录
  const handleSelectHistory = (record: HistoryRecord) => {
    setScript(record.script);
    setCurrentHistoryId(record.id);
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
        saveToHistory();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [script, currentHistoryId]);

  // 点击进度指示器时的处理
  const handleProgressClick = async (step: number) => {
    // 保存当前状态
    await saveToHistory();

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

  const handleConfirm = () => {
    if (!script) return;
    sessionStorage.setItem('videoScript', JSON.stringify(script));
    router.push('/export');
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
          <div className="flex gap-2">
            <HistoryDialog
              onSelectHistory={handleSelectHistory}
              currentScript={script}
              onBeforeSelectHistory={() => saveToHistory()}
            />
            <SettingsDialog />
            <Button
              variant="outline"
              onClick={saveToHistory}
              className="rounded-full"
            >
              <Save className="mr-2 h-4 w-4" />
              保存
            </Button>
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

        {/* 进度指示器 */}
        <div className="mb-8 flex items-center justify-center gap-4">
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

        <div className="grid gap-6 lg:grid-cols-3">
          {/* 左侧：视频概览和AI对话 */}
          <div className="lg:col-span-1 space-y-6">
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
                    <span className="text-lg font-bold text-purple-600">{script.totalDuration}秒</span>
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
                <ScrollArea className="h-[300px] w-full pr-4">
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
                            className={`max-w-[80%] rounded-lg p-3 text-sm ${
                              msg.role === 'user'
                                ? 'bg-blue-500 text-white'
                                : 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200'
                            }`}
                          >
                            {msg.content}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
                <Separator className="my-4" />
                <div className="flex gap-2">
                  <Input
                    placeholder="输入你的需求..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleChat();
                    }}
                    disabled={isChatting}
                    className="flex-1"
                  />
                  <Button
                    onClick={handleChat}
                    disabled={isChatting || !chatInput.trim()}
                    size="icon"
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
          <div className="lg:col-span-2">
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle>分镜头脚本</CardTitle>
                <CardDescription>
                  每个镜头的台词和视频生成提示词
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[800px] w-full pr-4">
                  <div className="space-y-4">
                    {script.scenes.map((scene) => (
                      <Card key={scene.id} className="border-2">
                        <CardHeader className="pb-4">
                          <div className="flex items-start justify-between">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-white font-bold">
                                {scene.id}
                              </div>
                              <div>
                                <CardTitle className="text-lg">镜头 {scene.id}</CardTitle>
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

            {/* 确认按钮 */}
            <div className="mt-6">
              <Button
                onClick={handleConfirm}
                className="h-12 w-full rounded-lg bg-gradient-to-r from-blue-500 to-purple-500 text-lg font-semibold hover:from-blue-600 hover:to-purple-600"
              >
                <Sparkles className="mr-2 h-5 w-5" />
                前往导出
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Toast 提示 */}
      <ToastContainer toasts={toasts} />
    </div>
  );
}
