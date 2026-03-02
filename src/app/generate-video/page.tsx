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
import { VideoScript, Scene, ChatMessage, GeneratedVideo } from '@/types/video';
import { Loader2, Play, Download, ArrowLeft, Video, CheckCircle2, XCircle, Send, MessageSquare, Edit2 } from 'lucide-react';

export default function GenerateVideoPage() {
  const router = useRouter();
  const [script, setScript] = useState<VideoScript | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatedVideos, setGeneratedVideos] = useState<GeneratedVideo[]>([]);
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);

  useEffect(() => {
    // 从sessionStorage加载脚本
    const savedScript = sessionStorage.getItem('videoScript');
    const savedVideos = sessionStorage.getItem('generatedVideos');

    if (savedScript) {
      const scriptData: VideoScript = JSON.parse(savedScript);
      setScript(scriptData);

      // 初始化视频生成状态
      let initialVideos: GeneratedVideo[];
      if (savedVideos) {
        try {
          initialVideos = JSON.parse(savedVideos) as GeneratedVideo[];
          // 确保数据格式正确
          initialVideos = initialVideos.map(v => ({
            ...v,
            status: (v.status as any) || 'pending',
          }));
        } catch {
          initialVideos = scriptData.scenes.map((scene) => ({
            sceneId: scene.id,
            videoUrl: null,
            status: 'pending' as const,
          }));
        }
      } else {
        initialVideos = scriptData.scenes.map((scene) => ({
          sceneId: scene.id,
          videoUrl: null,
          status: 'pending' as const,
        }));
      }
      setGeneratedVideos(initialVideos);
      setLoading(false);
    } else {
      router.push('/generate-script');
    }
  }, [router]);

  const handleChat = async () => {
    if (!chatInput.trim() || isChatting || !script) return;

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
          messages: [
            ...chatMessages,
            userMessage,
          ],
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

  const generateVideo = async (scene: Scene) => {
    setGeneratedVideos((prev) =>
      prev.map((v) =>
        v.sceneId === scene.id ? { ...v, status: 'generating', error: undefined } : v
      )
    );

    try {
      const response = await fetch('/api/generate-video', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          promptZh: scene.promptZh,
          promptEn: scene.promptEn,
          duration: scene.duration,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.videoUrl) {
        throw new Error(data.error || '视频生成失败');
      }

      const updatedVideos: GeneratedVideo[] = generatedVideos.map((v) =>
        v.sceneId === scene.id
          ? { ...v, status: 'completed', videoUrl: data.videoUrl }
          : v
      );
      setGeneratedVideos(updatedVideos);
      sessionStorage.setItem('generatedVideos', JSON.stringify(updatedVideos));
    } catch (error) {
      const updatedVideos: GeneratedVideo[] = generatedVideos.map((v) =>
        v.sceneId === scene.id
          ? {
              ...v,
              status: 'failed',
              error: error instanceof Error ? error.message : '视频生成失败',
            }
          : v
      );
      setGeneratedVideos(updatedVideos);
      sessionStorage.setItem('generatedVideos', JSON.stringify(updatedVideos));
    }
  };

  const generateAllVideos = async () => {
    if (!script) return;

    setIsGeneratingAll(true);

    // 逐个生成视频
    for (const scene of script.scenes) {
      if (generatedVideos.find((v) => v.sceneId === scene.id)?.status === 'completed') {
        continue;
      }
      await generateVideo(scene);
    }

    setIsGeneratingAll(false);
  };

  const downloadVideo = (videoUrl: string, sceneId: number) => {
    const link = document.createElement('a');
    link.href = videoUrl;
    link.download = `video_scene_${sceneId}.mp4`;
    link.click();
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
    <div className="min-h-screen bg-gradient-to-br from-pink-50 via-purple-50 to-blue-50 dark:from-gray-900 dark:via-pink-900 dark:to-purple-900">
      <div className="container mx-auto px-4 py-8">
        {/* 头部导航 */}
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-blue-500 text-white">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">生成视频</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400">流程3/4：生成视频</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => router.back()}
              className="rounded-full"
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              返回上一步
            </Button>
          </div>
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
          <div className="flex items-center gap-2 opacity-50">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
              2
            </div>
            <span className="text-sm font-medium text-gray-500">确认提示词</span>
          </div>
          <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-pink-500 text-white font-semibold">
              3
            </div>
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">生成视频</span>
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
          {/* 左侧：视频信息和AI对话 */}
          <div className="lg:col-span-1 space-y-6">
            {/* 视频信息卡片 */}
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Video className="h-5 w-5 text-pink-500" />
                  视频信息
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
                  <p className="text-sm text-gray-600 dark:text-gray-400">总时长</p>
                  <p className="mt-1 text-lg font-bold text-pink-600">{script.totalDuration}秒</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-400">分镜数量</p>
                  <p className="mt-1 text-lg font-bold text-blue-600">{script.scenes.length}个</p>
                </div>

                <div className="pt-4 border-t">
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">生成进度</p>
                  <div className="space-y-2">
                    {generatedVideos.map((v) => {
                      const scene = script.scenes.find((s) => s.id === v.sceneId);
                      return (
                        <div key={v.sceneId} className="flex items-center justify-between">
                          <span className="text-sm">镜头 {v.sceneId}</span>
                          <div className="flex items-center gap-1">
                            {v.status === 'completed' && (
                              <CheckCircle2 className="h-4 w-4 text-green-500" />
                            )}
                            {v.status === 'generating' && (
                              <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                            )}
                            {v.status === 'failed' && (
                              <XCircle className="h-4 w-4 text-red-500" />
                            )}
                            {v.status === 'pending' && (
                              <span className="text-xs text-gray-400">待生成</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <Button
                  onClick={generateAllVideos}
                  disabled={isGeneratingAll}
                  className="w-full bg-gradient-to-r from-pink-500 to-blue-500 hover:from-pink-600 hover:to-blue-600"
                >
                  {isGeneratingAll ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      生成中...
                    </>
                  ) : (
                    <>
                      <Video className="mr-2 h-4 w-4" />
                      生成全部视频
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* AI对话卡片 */}
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-blue-500" />
                  AI助手
                </CardTitle>
                <CardDescription>
                  与AI对话，全局优化脚本内容和提示词
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <ScrollArea className="h-[300px] w-full pr-4">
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
                          className={`max-w-[80%] rounded-lg p-3 ${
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

                <div className="flex gap-2">
                  <Input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleChat();
                      }
                    }}
                    placeholder="输入修改要求..."
                    disabled={isChatting}
                  />
                  <Button
                    onClick={handleChat}
                    disabled={!chatInput.trim() || isChatting}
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

          {/* 右侧：视频列表 */}
          <div className="lg:col-span-2">
            <Card className="shadow-xl">
              <CardHeader>
                <CardTitle>分镜视频</CardTitle>
                <CardDescription>
                  每个镜头的视频生成结果
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[800px] w-full pr-4">
                  <div className="space-y-6">
                    {script.scenes.map((scene) => {
                      const videoData = generatedVideos.find((v) => v.sceneId === scene.id);
                      return (
                        <Card key={scene.id} className="border-2">
                          <CardHeader className="pb-4">
                            <div className="flex items-start justify-between">
                              <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-pink-500 to-blue-500 text-white font-bold">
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
                              <div className="flex items-center gap-2">
                                {videoData?.status === 'pending' && (
                                  <Badge variant="secondary">待生成</Badge>
                                )}
                                {videoData?.status === 'generating' && (
                                  <Badge className="bg-blue-500">生成中</Badge>
                                )}
                                {videoData?.status === 'completed' && (
                                  <Badge className="bg-green-500">已完成</Badge>
                                )}
                                {videoData?.status === 'failed' && (
                                  <Badge variant="destructive">失败</Badge>
                                )}
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {/* 台词 */}
                            <div>
                              <p className="text-sm font-semibold text-gray-600 dark:text-gray-400">台词</p>
                              <p className="mt-1 text-base text-gray-900 dark:text-white">
                                {scene.dialogue}
                              </p>
                            </div>

                            {/* 提示词 */}
                            <div>
                              <p className="text-sm font-semibold text-gray-600 dark:text-gray-400">提示词</p>
                              <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">
                                {scene.promptZh}
                              </p>
                            </div>

                            {/* 视频预览 */}
                            <div>
                              {videoData?.status === 'generating' && (
                                <div className="flex flex-col items-center justify-center rounded-lg bg-gray-50 p-8 dark:bg-gray-800">
                                  <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
                                  <p className="text-sm text-gray-600 dark:text-gray-400">
                                    正在生成视频，请稍候...
                                  </p>
                                </div>
                              )}

                              {videoData?.status === 'completed' && videoData.videoUrl && (
                                <div className="space-y-2">
                                  <div className="rounded-lg overflow-hidden bg-black aspect-[9/16] max-w-[240px]">
                                    <video
                                      src={videoData.videoUrl}
                                      controls
                                      className="w-full h-full"
                                    />
                                  </div>
                                  <Button
                                    onClick={() => downloadVideo(videoData.videoUrl!, scene.id)}
                                    variant="outline"
                                    className="w-full"
                                  >
                                    <Download className="mr-2 h-4 w-4" />
                                    下载视频
                                  </Button>
                                </div>
                              )}

                              {videoData?.status === 'failed' && (
                                <div className="rounded-lg bg-red-50 p-4 dark:bg-red-900/20">
                                  <div className="flex items-start gap-2">
                                    <XCircle className="h-5 w-5 text-red-500 mt-0.5" />
                                    <div>
                                      <p className="text-sm font-semibold text-red-700 dark:text-red-400">
                                        生成失败
                                      </p>
                                      <p className="text-sm text-red-600 dark:text-red-400 mt-1">
                                        {videoData.error?.includes('限流') || videoData.error?.includes('too many requests')
                                          ? '请求过于频繁，已自动重试。请稍后再试或等待几分钟。'
                                          : (videoData.error || '未知错误')}
                                      </p>
                                    </div>
                                  </div>
                                  <Button
                                    onClick={() => generateVideo(scene)}
                                    variant="outline"
                                    className="mt-3 w-full"
                                    size="sm"
                                  >
                                    重试
                                  </Button>
                                </div>
                              )}

                              {videoData?.status === 'pending' && (
                                <Button
                                  onClick={() => generateVideo(scene)}
                                  className="w-full"
                                  disabled={isGeneratingAll}
                                >
                                  <Play className="mr-2 h-4 w-4" />
                                  生成视频
                                </Button>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            {/* 继续按钮 */}
            <div className="mt-6">
              <Button
                onClick={() => router.push('/export')}
                className="h-12 w-full rounded-lg bg-gradient-to-r from-pink-500 to-blue-500 text-lg font-semibold hover:from-pink-600 hover:to-blue-600"
              >
                <Download className="mr-2 h-5 w-5" />
                前往导出与结算
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
