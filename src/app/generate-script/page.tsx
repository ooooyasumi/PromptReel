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
import { HistoryDialog } from '@/components/HistoryDialog';
import { AgentSelector } from '@/components/AgentSelector';
import { AgentDialog } from '@/components/AgentDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { useToast, ToastContainer } from '@/components/Toast';
import { VideoScript, ChatMessage } from '@/types/video';
import { HistoryRecord } from '@/types/history';
import { Agent } from '@/types/agent';
import { Loader2, Sparkles, FileText, MessageSquare, Send, Check, Save } from 'lucide-react';

export default function GenerateScriptPage() {
  const router = useRouter();

  // Toast 提示
  const { success: successToast, error: errorToast, toasts } = useToast();

  const [theme, setTheme] = useState('');
  const [style, setStyle] = useState('');
  const [customRequirements, setCustomRequirements] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  // 智能体相关
  const [currentAgent, setCurrentAgent] = useState<Agent | null>(null);
  const [agentDialogOpen, setAgentDialogOpen] = useState(false);

  // 历史记录相关
  const [currentScript, setCurrentScript] = useState<VideoScript | null>(null);
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);

  // AI对话相关状态
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);
  const [suggestedThemes, setSuggestedThemes] = useState<Array<{theme: string, style?: string, requirements?: string}>>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState<number | null>(null);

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
      setCurrentHistoryId(savedHistoryId);
    }
    if (savedChatMessages) {
      setChatMessages(JSON.parse(savedChatMessages));
    }

    // 加载当前智能体
    if (savedAgentId) {
      loadCurrentAgent(savedAgentId);
    }
  }, []);

  // 保存chatMessages到sessionStorage
  useEffect(() => {
    sessionStorage.setItem('chatMessages', JSON.stringify(chatMessages));
  }, [chatMessages]);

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

  // 保存到历史记录
  const saveToHistory = async (scriptId?: string) => {
    if (!currentScript) {
      errorToast('没有可保存的脚本');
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
          id: scriptId || currentHistoryId || undefined,
          title: currentScript.title,
          theme: currentScript.theme,
          script: currentScript,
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
    setCurrentScript(record.script);
    setCurrentHistoryId(record.id);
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
        saveToHistory(currentHistoryId || undefined);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentScript, currentHistoryId]);

  // 点击进度指示器时的处理
  const handleProgressClick = async (step: number) => {
    // 保存当前状态
    if (currentScript) {
      await saveToHistory(currentHistoryId || undefined);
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
          agentId: currentAgent?.id,
        }),
      });

      const data: VideoScript | { error: string } = await response.json();

      if (!response.ok) {
        throw new Error('error' in data ? data.error : '生成失败');
      }

      // 检查是否是错误响应
      if ('error' in data) {
        throw new Error(data.error);
      }

      // 保存脚本到 sessionStorage
      sessionStorage.setItem('videoScript', JSON.stringify(data));

      // 自动保存到历史记录
      setCurrentScript(data);
      const saveResponse = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: data.title,
          theme: data.theme,
          script: data,
          chatMessages: chatMessages,
        }),
      });
      if (saveResponse.ok) {
        const saveData = await saveResponse.json();
        setCurrentHistoryId(saveData.record.id);
        sessionStorage.setItem('currentHistoryId', saveData.record.id);
      }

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
            <div className="flex flex-col justify-center">
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">灵感卷轴</h1>
              <p className="text-xs text-gray-600 dark:text-gray-400 mt-1">Prompt Reel</p>
            </div>
          </div>
          <div className="flex gap-2">
            <HistoryDialog
              script={currentScript}
              currentScript={currentScript}
              onSelectHistory={handleSelectHistory}
              onBeforeSelectHistory={() => saveToHistory(currentHistoryId || undefined)}
              onSaveHistory={() => saveToHistory(currentHistoryId || undefined)}
            />
            <SettingsDialog />
            {currentScript && (
              <Button
                variant="outline"
                onClick={() => saveToHistory(currentHistoryId || undefined)}
                disabled={saveStatus === '保存中...'}
                className="rounded-full"
              >
                {saveStatus === '保存中...' ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {saveStatus}
                  </>
                ) : saveStatus ? (
                  <>
                    <Check className="mr-2 h-4 w-4" />
                    {saveStatus}
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    保存
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {/* 进度指示器 */}
        <div className="mb-8 flex items-center justify-center gap-4">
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
                  <li>生成的视频将是9:16竖屏格式，适用于短视频平台</li>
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
