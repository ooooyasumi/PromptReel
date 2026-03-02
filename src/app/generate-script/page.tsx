'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { VideoScript, ChatMessage } from '@/types/video';
import { Loader2, Sparkles, FileText, MessageSquare, Send, Check } from 'lucide-react';

export default function GenerateScriptPage() {
  const router = useRouter();
  const [theme, setTheme] = useState('');
  const [style, setStyle] = useState('');
  const [customRequirements, setCustomRequirements] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  // AI对话相关状态
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [suggestedThemes, setSuggestedThemes] = useState<Array<{theme: string, style?: string, requirements?: string}>>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState<number | null>(null);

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
          mode: 'suggest-themes',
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

      // 如果返回了主题建议
      if (data.suggestions && Array.isArray(data.suggestions)) {
        setSuggestedThemes(data.suggestions);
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

  const handleSelectSuggestion = (index: number) => {
    setSelectedSuggestion(index);
    const suggestion = suggestedThemes[index];

    // 用户点击后高亮显示，但不自动填入
    // 等用户确认后再填入
  };

  const handleConfirmSuggestion = () => {
    if (selectedSuggestion === null) return;

    const suggestion = suggestedThemes[selectedSuggestion];
    setTheme(suggestion.theme);
    if (suggestion.style) {
      setStyle(suggestion.style);
    }
    if (suggestion.requirements) {
      setCustomRequirements(suggestion.requirements);
    }

    // 清空建议
    setSuggestedThemes([]);
    setSelectedSuggestion(null);

    // 添加确认消息
    const confirmMessage: ChatMessage = {
      role: 'assistant',
      content: `已确认选择主题：${suggestion.theme}。我已为你自动填入了相关信息，你可以继续修改或直接生成脚本。`,
    };
    setChatMessages((prev) => [...prev, confirmMessage]);
  };

  const handleGenerate = async () => {
    if (!theme.trim()) {
      setError('视频主题为必填项');
      return;
    }

    setError('');
    setIsGenerating(true);

    try {
      const response = await fetch('/api/generate-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          theme: theme.trim(),
          style: style.trim(),
          customRequirements: customRequirements.trim(),
        }),
      });

      const data: VideoScript | { error: string } = await response.json();

      if (!response.ok) {
        throw new Error('error' in data ? data.error : '生成失败');
      }

      // 保存脚本到 sessionStorage，并跳转到确认页面
      sessionStorage.setItem('videoScript', JSON.stringify(data));
      router.push('/confirm-prompt');
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成脚本失败，请稍后重试');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-blue-50 to-pink-50 dark:from-gray-900 dark:via-purple-900 dark:to-blue-900">
      <div className="container mx-auto px-4 py-8">
        {/* 头部导航 */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">AI视频脚本生成</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400">流程1/4：生成脚本</p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={() => router.push('/')}
            className="rounded-full"
          >
            返回首页
          </Button>
        </div>

        {/* 进度指示器 */}
        <div className="mb-8 flex items-center justify-center gap-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-500 text-white font-semibold">
              1
            </div>
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">生成脚本</span>
          </div>
          <div className="h-0.5 w-12 bg-gray-300 dark:bg-gray-700" />
          <div className="flex items-center gap-2 opacity-50">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
              2
            </div>
            <span className="text-sm font-medium text-gray-500">确认提示词</span>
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
          {/* 左侧：AI对话 */}
          <div className="lg:col-span-1">
            <Card className="shadow-xl h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-purple-500" />
                  AI主题助手
                </CardTitle>
                <CardDescription>
                  与AI对话，获取视频主题推荐
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 flex flex-col">
                {/* 对话历史 */}
                <ScrollArea className="h-[300px] w-full pr-4 flex-1">
                  <div className="space-y-4">
                    {chatMessages.length === 0 && (
                      <div className="text-center py-8 text-sm text-gray-500">
                        <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                        <p>开始与AI对话，获取主题推荐</p>
                        <p className="mt-2 text-xs">例如："帮我推荐一些健康科普类视频主题"</p>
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
                              ? 'bg-purple-500 text-white'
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

                {/* 建议列表 */}
                {suggestedThemes.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <Label className="text-sm font-semibold">选择推荐主题</Label>
                      <ScrollArea className="h-[350px] w-full pr-4">
                        <div className="space-y-2">
                          {suggestedThemes.map((suggestion, index) => (
                            <Card
                              key={index}
                              className={`cursor-pointer transition-all ${
                                selectedSuggestion === index
                                  ? 'border-purple-500 border-2 bg-purple-50 dark:bg-purple-900/20'
                                  : 'hover:border-purple-300'
                              }`}
                              onClick={() => handleSelectSuggestion(index)}
                            >
                              <CardContent className="p-3">
                                <div className="flex items-start gap-2">
                                  <div className="mt-0.5">
                                    {selectedSuggestion === index ? (
                                      <Check className="h-4 w-4 text-purple-500" />
                                    ) : (
                                      <div className="h-4 w-4 rounded-full border-2 border-gray-300" />
                                    )}
                                  </div>
                                  <div className="flex-1">
                                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                                      {suggestion.theme}
                                    </p>
                                    {suggestion.style && (
                                      <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">
                                        风格：{suggestion.style}
                                      </p>
                                    )}
                                    {suggestion.requirements && (
                                      <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                                        {suggestion.requirements.slice(0, 50)}...
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))}
                        </div>
                      </ScrollArea>
                      {selectedSuggestion !== null && (
                        <Button
                          onClick={handleConfirmSuggestion}
                          className="w-full bg-gradient-to-r from-purple-500 to-pink-500"
                        >
                          <Check className="mr-2 h-4 w-4" />
                          确认选择并填入
                        </Button>
                      )}
                    </div>
                  </>
                )}

                {/* 输入框 */}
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
                    placeholder="询问主题推荐..."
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

          {/* 右侧：表单 */}
          <div className="lg:col-span-2">
            <Card className="border-2 shadow-xl">
            <CardHeader className="space-y-3">
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Sparkles className="h-6 w-6 text-purple-500" />
                创建视频脚本
              </CardTitle>
              <CardDescription className="text-base">
                输入你的视频主题，AI将为你自动生成符合抖音短视频特征的分镜头脚本
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* 视频主题 */}
              <div className="space-y-2">
                <Label htmlFor="theme" className="text-base font-semibold">
                  视频主题 <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="theme"
                  placeholder="例如：健康科普、生活常识、情绪管理..."
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  disabled={isGenerating}
                  className="h-12 text-base"
                />
              </div>

              {/* 视频风格 */}
              <div className="space-y-2">
                <Label htmlFor="style" className="text-base font-semibold">
                  视频风格 <span className="text-gray-400">(可选)</span>
                </Label>
                <Input
                  id="style"
                  placeholder="例如：赛博仙侠、温馨治愈、科技未来..."
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  disabled={isGenerating}
                  className="h-12 text-base"
                />
              </div>

              {/* 其他需求 */}
              <div className="space-y-2">
                <Label htmlFor="requirements" className="text-base font-semibold">
                  其他自定义需求 <span className="text-gray-400">(可选)</span>
                </Label>
                <Textarea
                  id="requirements"
                  placeholder="例如：希望视频节奏快一些，重点突出情感共鸣..."
                  value={customRequirements}
                  onChange={(e) => setCustomRequirements(e.target.value)}
                  disabled={isGenerating}
                  rows={4}
                  className="text-base resize-none"
                />
              </div>

              {/* 错误提示 */}
              {error && (
                <div className="rounded-lg bg-red-50 p-4 text-red-600 dark:bg-red-900/20 dark:text-red-400">
                  {error}
                </div>
              )}

              {/* 生成按钮 */}
              <Button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="h-12 w-full rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 text-lg font-semibold hover:from-purple-600 hover:to-pink-600"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    正在生成脚本...
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-5 w-5" />
                    开始生成脚本
                  </>
                )}
              </Button>

              {/* 提示信息 */}
              <div className="rounded-lg bg-blue-50 p-4 text-sm text-blue-700 dark:bg-blue-900/20 dark:text-blue-300">
                <p className="font-semibold mb-2">💡 提示：</p>
                <ul className="list-inside list-disc space-y-1">
                  <li>生成的视频将是9:16竖屏格式，适用于抖音等短视频平台</li>
                  <li>总时长控制在20-40秒，每个镜头5或10秒</li>
                  <li>AI会根据主题创作拟人化角色，通过角色状态变化展示主题</li>
                  <li>在下一步可以修改脚本和提示词，与AI对话调整内容</li>
                </ul>
              </div>
            </CardContent>
          </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
