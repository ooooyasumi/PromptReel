'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { VideoScript, Scene, ChatMessage } from '@/types/video';
import { Loader2, Send, Edit2, Check, ArrowLeft, Sparkles, FileText } from 'lucide-react';

export default function ConfirmPromptPage() {
  const router = useRouter();
  const [script, setScript] = useState<VideoScript | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [editedScene, setEditedScene] = useState<number | null>(null);
  const [editedPrompts, setEditedPrompts] = useState<{ [key: number]: { promptEn: string; promptZh: string } }>({});

  useEffect(() => {
    // 从sessionStorage加载脚本
    const savedScript = sessionStorage.getItem('videoScript');
    if (savedScript) {
      setScript(JSON.parse(savedScript));
      setLoading(false);
    } else {
      router.push('/generate-script');
    }
  }, [router]);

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
    router.push('/generate-video');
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
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">确认视频提示词</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400">流程2/4：确认提示词</p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => router.back()}
            className="rounded-full"
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            返回上一步
          </Button>
        </div>

        {/* 进度指示器 */}
        <div className="mb-8 flex items-center justify-center gap-4">
          <div className="flex items-center gap-2 opacity-50">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
              1
            </div>
            <span className="text-sm font-medium text-gray-500">生成脚本</span>
          </div>
          <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-white font-semibold">
              2
            </div>
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">确认提示词</span>
          </div>
          <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
          <div className="flex items-center gap-2 opacity-50">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
              3
            </div>
            <span className="text-sm font-medium text-gray-500">生成视频</span>
          </div>
          <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
          <div className="flex items-center gap-2 opacity-50">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
              4
            </div>
            <span className="text-sm font-medium text-gray-500">导出与结算</span>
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
                  <Label className="text-sm font-semibold">标题</Label>
                  <p className="mt-1 text-base text-gray-700 dark:text-gray-300">{script.title}</p>
                </div>
                <div>
                  <Label className="text-sm font-semibold">简介</Label>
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
                            <Label className="text-sm font-semibold">英文视频生成提示词</Label>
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
                            <Label className="text-sm font-semibold">中文视频生成提示词</Label>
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
                确认提示词，开始生成视频
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
