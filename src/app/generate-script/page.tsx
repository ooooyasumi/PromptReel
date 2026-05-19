'use client';

import { useState, useEffect, useCallback } from 'react';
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
import { AgentSelector } from '@/components/AgentSelector';
import { AgentDialog } from '@/components/AgentDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { useToast, ToastContainer } from '@/components/Toast';
import { useAutoSave, SAVE_STATUS_TEXT, SAVE_STATUS_COLOR } from '@/hooks/use-auto-save';
import { VideoScript, ChatMessage } from '@/types/video';
import { HistoryRecord } from '@/types/history';
import { Agent } from '@/types/agent';
import { Loader2, Sparkles, FileText, MessageSquare, Send, Check, Save, Cloud, CloudOff } from 'lucide-react';

export default function GenerateScriptPage() {
  const router = useRouter();

  // Toast 提示
  const { success: successToast, error: errorToast, toasts } = useToast();

  const [theme, setTheme] = useState('');
  const [style, setStyle] = useState('');
  const [customRequirements, setCustomRequirements] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  // 流式生成进度状态
  const [generationProgress, setGenerationProgress] = useState<{
    step: number; // 思维链步骤 1-4
    totalSteps: number;
    phase: 'thinking' | 'intent' | 'outline' | 'generating' | 'optimizing' | 'complete';
    current: number;
    total: number;
    message: string;
    detail?: string;
    data?: any; // 意图数据或大纲数据
    scenes?: any[];
    script?: VideoScript;
  } | null>(null);

  // 智能体相关
  const [currentAgent, setCurrentAgent] = useState<Agent | null>(null);
  const [agentDialogOpen, setAgentDialogOpen] = useState(false);

  // 历史记录相关
  const [currentScript, setCurrentScript] = useState<VideoScript | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  // AI对话相关状态
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [suggestedThemes, setSuggestedThemes] = useState<Array<{theme: string, style?: string, requirements?: string}>>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState<number | null>(null);
  
  // 分镜数量选项（可选）
  const [sceneCount, setSceneCount] = useState<number | null>(null);

  // 自动保存 Hook
  const {
    saveStatus,
    save,
    flush,
    historyId,
    setHistoryId,
  } = useAutoSave(currentScript, chatMessages, {
    debounceMs: 1500, // 1.5秒防抖
    saveOnUnmount: true,
    onSaveSuccess: (result) => {
      if (result.historyId) {
        sessionStorage.setItem('currentHistoryId', result.historyId);
      }
    },
    onSaveError: (error) => {
      console.error('自动保存失败:', error);
    },
  });

  // 初始化：从sessionStorage加载或从历史记录加载
  useEffect(() => {
    const savedScript = sessionStorage.getItem('videoScript');
    const savedHistoryId = sessionStorage.getItem('currentHistoryId');
    const savedAgentId = sessionStorage.getItem('currentAgentId');
    const savedChatMessages = sessionStorage.getItem('chatMessages');

    if (savedScript) {
      setCurrentScript(JSON.parse(savedScript));
      setTheme(JSON.parse(savedScript).theme);
    }
    if (savedHistoryId) {
      setHistoryId(savedHistoryId);
    }
    if (savedChatMessages) {
      setChatMessages(JSON.parse(savedChatMessages));
    }

    // 加载当前智能体
    if (savedAgentId) {
      loadCurrentAgent(savedAgentId);
    }
  }, [setHistoryId]);

  // 保存chatMessages到sessionStorage
  useEffect(() => {
    sessionStorage.setItem('chatMessages', JSON.stringify(chatMessages));
  }, [chatMessages]);

  // 自动保存：监听脚本变化
  useEffect(() => {
    if (currentScript) {
      // 同步到 sessionStorage
      sessionStorage.setItem('videoScript', JSON.stringify(currentScript));
      // 触发自动保存
      save();
    }
  }, [currentScript, save]);

  // 自动保存：监听聊天记录变化（只保存，不触发防抖重置）
  useEffect(() => {
    if (currentScript && chatMessages.length > 0) {
      // 聊天记录变化时触发保存
      save();
    }
  }, [chatMessages, currentScript, save]);

  // 加载当前智能体
  const loadCurrentAgent = async (agentId: string) => {
    try {
      const response = await fetch(`/api/agents/${agentId}`);
      if (response.ok) {
        const agent = await response.json();
        setCurrentAgent(agent);
      }
    } catch (error) {
      console.error('加载智能体失败:', error);
    }
  };

  // 手动保存（立即保存，跳过防抖）
  const handleManualSave = useCallback(async () => {
    if (!currentScript) {
      errorToast('没有可保存的脚本');
      return;
    }
    await flush();
  }, [currentScript, flush, errorToast]);

  // 选择历史记录
  const handleSelectHistory = (record: HistoryRecord) => {
    setCurrentScript(record.script);
    setHistoryId(record.id);
    sessionStorage.setItem('videoScript', JSON.stringify(record.script));
    sessionStorage.setItem('currentHistoryId', record.id);
    setTheme(record.script.theme);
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
    if (currentScript) {
      await flush();
    }

    // 跳转到对应页面
    switch (step) {
      case 1:
        router.push('/generate-script');
        break;
      case 2:
        if (currentScript) {
          router.push('/confirm-prompt');
        } else {
          errorToast('请先生成脚本');
        }
        break;
      case 3:
        if (currentScript) {
          router.push('/export');
        } else {
          errorToast('请先生成脚本');
        }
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

    // 构建请求参数
    const requestParams: any = {
      theme: theme.trim(),
      style: style.trim(),
      customRequirements: customRequirements.trim(),
      agentId: currentAgent?.id,
      stream: true,
    };

    // 只有用户明确指定分镜数量时才传参
    if (sceneCount !== null && sceneCount > 0) {
      requestParams.totalScenes = sceneCount;
      setGenerationProgress({
        step: 1,
        totalSteps: 4,
        phase: 'thinking',
        current: 0,
        total: sceneCount,
        message: '正在理解创作需求...',
      });
    } else {
      setGenerationProgress({
        step: 1,
        totalSteps: 4,
        phase: 'thinking',
        current: 0,
        total: 10, // 默认10个分镜
        message: '正在理解创作需求...',
      });
    }

    try {
      // 使用 fetch + ReadableStream 进行流式请求
      const response = await fetch('/api/generate-script', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestParams),
      });

      if (!response.ok) {
        throw new Error('生成请求失败');
      }

      // 获取 Reader
      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('无法获取响应流');
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let finalScript: VideoScript | null = null;

      // 处理流数据
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        
        // 处理缓冲区中的所有完整消息
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // 保留未完成的部分

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;

          try {
            const data = JSON.parse(line.slice(6));
            
            switch (data.type) {
              case 'thinking':
                // 思维链分析阶段
                setGenerationProgress({
                  step: data.step || 1,
                  totalSteps: data.totalSteps || 4,
                  phase: 'thinking',
                  current: 0,
                  total: 100,
                  message: data.message || 'AI思考中...',
                  detail: data.detail,
                });
                break;

              case 'intent':
                // 意图解析完成
                setGenerationProgress({
                  step: data.step || 1,
                  totalSteps: data.totalSteps || 4,
                  phase: 'intent',
                  current: 0,
                  total: 100,
                  message: data.message || '意图解析完成',
                  detail: data.detail,
                  data: data.data,
                });
                break;

              case 'outline':
                // 大纲生成完成
                setGenerationProgress({
                  step: data.step || 2,
                  totalSteps: data.totalSteps || 4,
                  phase: 'outline',
                  current: 0,
                  total: 100,
                  message: data.message || '大纲生成完成',
                  detail: data.detail,
                  data: data.data,
                });
                break;

              case 'progress':
                setGenerationProgress({
                  step: data.step || 3,
                  totalSteps: data.totalSteps || 4,
                  phase: 'generating',
                  current: data.current || 0,
                  total: data.total || 100,
                  message: data.message || `正在生成分镜 ${data.current}/${data.total}...`,
                  detail: data.detail,
                });
                break;

              case 'batch':
                setGenerationProgress({
                  step: data.step || 3,
                  totalSteps: data.totalSteps || 4,
                  phase: 'generating',
                  current: data.current || 0,
                  total: data.total || 100,
                  message: data.message || `已完成 ${data.current}/${data.total} 个分镜`,
                  detail: data.detail,
                });
                break;

              case 'optimize':
                setGenerationProgress({
                  step: data.step || 4,
                  totalSteps: data.totalSteps || 4,
                  phase: 'optimizing',
                  current: 100,
                  total: 100,
                  message: '正在优化提示词...',
                });
                break;

              case 'complete':
                finalScript = data.script;
                setGenerationProgress({
                  step: data.step || 4,
                  totalSteps: data.totalSteps || 4,
                  phase: 'complete',
                  current: data.script?.scenes?.length || 0,
                  total: data.script?.scenes?.length || 0,
                  message: '生成完成！',
                  detail: data.detail,
                  script: data.script,
                });
                break;

              case 'error':
                throw new Error(data.message || '生成过程中发生错误');
            }
          } catch (parseError) {
            // 忽略解析错误，继续处理下一条消息
            console.warn('消息解析失败:', parseError);
          }
        }
      }

      // 如果没有收到完整的脚本，抛出错误
      if (!finalScript) {
        throw new Error('未收到完整的生成结果');
      }

      // 保存脚本到 sessionStorage
      sessionStorage.setItem('videoScript', JSON.stringify(finalScript));

      // 更新脚本状态
      setCurrentScript(finalScript);

      // 手动触发立即保存（创建新记录）
      const saveResponse = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: finalScript.title,
          theme: finalScript.theme,
          script: finalScript,
          chatMessages: chatMessages,
        }),
      });

      if (saveResponse.ok) {
        const saveData = await saveResponse.json();
        setHistoryId(saveData.record.id);
        sessionStorage.setItem('currentHistoryId', saveData.record.id);
      }

      // 延迟跳转，让用户看到完成状态
      setTimeout(() => {
        router.push('/confirm-prompt');
      }, 1000);

    } catch (err) {
      setError(err instanceof Error ? err.message : '生成脚本失败，请稍后重试');
      setGenerationProgress(null);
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
            <div className="flex flex-col justify-center">
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">灵感卷轴</h1>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Prompt Reel</p>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <HistoryDialog
              script={currentScript}
              currentScript={currentScript}
              onSelectHistory={handleSelectHistory}
              onBeforeSelectHistory={() => flush()}
              onSaveHistory={() => handleManualSave()}
            />
            <SettingsDialog />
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
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-500 text-white font-semibold">
                1
              </div>
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">生成脚本</span>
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
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-300 text-gray-600 font-semibold">
                3
              </div>
              <span className="text-sm font-medium text-gray-500">导出脚本</span>
            </div>
          </div>

          {/* 右侧占位，保持进度居中 */}
          <div className="min-w-[100px]" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* 左侧：AI对话 */}
          <div className="lg:col-span-1">
            {/* 智能体选择器 */}
            <AgentSelector
              agent={currentAgent}
              onOpenDialog={() => setAgentDialogOpen(true)}
            />

            <Card className="shadow-xl h-full mt-4">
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
                输入你的视频主题，AI将为你自动生成符合短视频特征的分镜头脚本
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

              {/* 生成进度显示 - 思维链版本 */}
              {isGenerating && generationProgress && (
                <div className="rounded-lg bg-gradient-to-r from-purple-50 to-blue-50 p-4 dark:from-purple-900/30 dark:to-blue-900/30 space-y-4">
                  {/* 思维链步骤指示器 */}
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin text-purple-500" />
                      <span className="font-medium text-purple-700 dark:text-purple-300">
                        AI思维链生成中
                      </span>
                    </div>
                    <span className="text-xs text-gray-500">
                      步骤 {generationProgress.step}/{generationProgress.totalSteps}
                    </span>
                  </div>

                  {/* 思维链步骤条 */}
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`flex-1 h-2 rounded-full transition-all duration-300 ${
                          step < generationProgress.step
                            ? 'bg-green-500'
                            : step === generationProgress.step
                            ? 'bg-purple-500 animate-pulse'
                            : 'bg-gray-200 dark:bg-gray-700'
                        }`}
                      />
                    ))}
                  </div>

                  {/* 当前步骤说明 */}
                  <div className="bg-white/50 dark:bg-gray-800/50 rounded-lg p-3">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-sm font-medium ${
                        generationProgress.phase === 'thinking' ? 'text-amber-600' :
                        generationProgress.phase === 'intent' ? 'text-blue-600' :
                        generationProgress.phase === 'outline' ? 'text-green-600' :
                        generationProgress.phase === 'generating' ? 'text-purple-600' :
                        generationProgress.phase === 'complete' ? 'text-green-600' :
                        'text-gray-600'
                      }`}>
                        {generationProgress.phase === 'thinking' && '🧠 深度思考'}
                        {generationProgress.phase === 'intent' && '🎯 意图解析'}
                        {generationProgress.phase === 'outline' && '📋 内容规划'}
                        {generationProgress.phase === 'generating' && '🎬 生成分镜'}
                        {generationProgress.phase === 'optimizing' && '✨ 优化提示词'}
                        {generationProgress.phase === 'complete' && '✅ 生成完成'}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 dark:text-gray-300">
                      {generationProgress.message}
                    </p>
                    {generationProgress.detail && (
                      <p className="text-xs text-gray-500 mt-1">
                        {generationProgress.detail}
                      </p>
                    )}
                  </div>

                  {/* 意图解析结果显示 */}
                  {generationProgress.phase === 'intent' && generationProgress.data && (
                    <div className="bg-blue-50 dark:bg-blue-900/30 rounded-lg p-3 space-y-1">
                      <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">📊 意图解析结果</p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <span className="text-gray-600 dark:text-gray-400">类型：</span>
                        <span className="text-gray-900 dark:text-gray-200">{generationProgress.data.type || '-'}</span>
                        <span className="text-gray-600 dark:text-gray-400">时长：</span>
                        <span className="text-gray-900 dark:text-gray-200">{generationProgress.data.duration ? `${generationProgress.data.duration}秒` : '-'}</span>
                        <span className="text-gray-600 dark:text-gray-400">分镜：</span>
                        <span className="text-gray-900 dark:text-gray-200">{generationProgress.data.sceneCount || '-'}</span>
                        <span className="text-gray-600 dark:text-gray-400">生成方式：</span>
                        <span className="text-gray-900 dark:text-gray-200">
                          {generationProgress.data.generationStrategy?.mode === 'batch' ? '分批生成' : '一次性生成'}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* 进度条（分镜生成时显示） */}
                  {(generationProgress.phase === 'generating') && (
                    <div>
                      <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>{generationProgress.message}</span>
                        <span>{generationProgress.current}/{generationProgress.total} 分镜</span>
                      </div>
                      <div className="h-2 bg-gray-200 rounded-full overflow-hidden dark:bg-gray-700">
                        <div 
                          className="h-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all duration-300"
                          style={{ 
                            width: `${generationProgress.total > 0 ? (generationProgress.current / generationProgress.total) * 100 : 0}%` 
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* 完成时显示分镜信息 */}
                  {generationProgress.phase === 'complete' && (
                    <div className="text-sm text-gray-600 dark:text-gray-400">
                      <p>已生成 {generationProgress.total} 个分镜</p>
                      <p className="text-xs mt-1">即将跳转到脚本确认页面...</p>
                    </div>
                  )}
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
                    生成中...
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
                  <li>支持各类内容类型：短视频、微电影、Vlog、采访、知识讲解等</li>
                  <li>如需生成长脚本（16+分镜），可在"自定义需求"中注明，如"请生成30个分镜"</li>
                  <li>AI会智能分析你的需求，自动推断内容类型、时长和分镜数量</li>
                  <li>生成的视频将是9:16竖屏格式，适用于短视频平台</li>
                  <li>在下一步可以修改脚本和提示词，与AI对话调整内容</li>
                </ul>
              </div>
            </CardContent>
          </Card>
          </div>
        </div>
      </div>

      {/* Toast 提示 */}
      <ToastContainer toasts={toasts} />

      {/* 智能体对话框 */}
      <AgentDialog
        open={agentDialogOpen}
        onOpenChange={setAgentDialogOpen}
        currentAgent={currentAgent}
        onSelectAgent={(agent) => {
          // 保存选择的智能体
          if (agent.id) {
            setCurrentAgent(agent);
            sessionStorage.setItem('currentAgentId', agent.id);
          } else {
            setCurrentAgent(null);
            sessionStorage.removeItem('currentAgentId');
          }
        }}
      />
    </div>
  );
}
