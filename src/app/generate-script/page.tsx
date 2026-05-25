'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { HistoryDialog } from '@/components/HistoryDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { useToast, ToastContainer } from '@/components/Toast';
import { useAutoSave } from '@/hooks/use-auto-save';
import { VideoScript, ChatMessage } from '@/types/video';
import { HistoryRecord } from '@/types/history';
import { Loader2, Sparkles, FileText, Send, Cloud, CloudOff } from 'lucide-react';

export default function GenerateScriptPage() {
  const router = useRouter();
  const { success: successToast, error: errorToast, toasts } = useToast();

  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState('');

  const [generationProgress, setGenerationProgress] = useState<{
    step: number;
    totalSteps: number;
    phase: 'thinking' | 'intent' | 'outline' | 'generating' | 'optimizing' | 'complete';
    current: number;
    total: number;
    message: string;
    detail?: string;
    data?: any;
    script?: VideoScript;
  } | null>(null);

  const [currentScript, setCurrentScript] = useState<VideoScript | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const {
    saveStatus,
    save,
    flush,
    historyId,
    setHistoryId,
  } = useAutoSave(currentScript, chatMessages, {
    debounceMs: 1500,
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

  // 初始化
  useEffect(() => {
    const savedScript = sessionStorage.getItem('videoScript');
    const savedHistoryId = sessionStorage.getItem('currentHistoryId');
    const savedChatMessages = sessionStorage.getItem('chatMessages');

    if (savedScript) {
      const parsed = JSON.parse(savedScript);
      setCurrentScript(parsed);
      setInput(parsed.theme || '');
    }
    if (savedHistoryId) setHistoryId(savedHistoryId);
    if (savedChatMessages) setChatMessages(JSON.parse(savedChatMessages));
  }, [setHistoryId]);

  useEffect(() => {
    if (currentScript) {
      sessionStorage.setItem('videoScript', JSON.stringify(currentScript));
      save();
    }
  }, [currentScript, save]);

  const handleManualSave = useCallback(async () => {
    if (!currentScript) { errorToast('没有可保存的脚本'); return; }
    await flush();
  }, [currentScript, flush, errorToast]);

  // Ctrl+S 保存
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

  const handleSelectHistory = (record: HistoryRecord) => {
    setCurrentScript(record.script);
    setHistoryId(record.id);
    sessionStorage.setItem('videoScript', JSON.stringify(record.script));
    sessionStorage.setItem('currentHistoryId', record.id);
    setInput(record.script.theme);
    setChatMessages(record.chatMessages || []);
    successToast(`已加载项目：${record.title}`);
    router.push('/confirm-prompt');
  };

  const handleGenerate = async () => {
    if (!input.trim()) {
      setError('请输入你的视频主题或想法');
      return;
    }

    setError('');
    setIsGenerating(true);
    setGenerationProgress({
      step: 1, totalSteps: 4, phase: 'thinking',
      current: 0, total: 10, message: '正在理解创作需求...',
    });

    try {
      const response = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: input.trim(), stream: true }),
      });

      if (!response.ok) throw new Error('生成请求失败');

      const reader = response.body?.getReader();
      if (!reader) throw new Error('无法获取响应流');

      const decoder = new TextDecoder();
      let buffer = '';
      let finalScript: VideoScript | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          try {
            const data = JSON.parse(line.slice(6));
            switch (data.type) {
              case 'thinking':
                setGenerationProgress({
                  step: data.step || 1, totalSteps: data.totalSteps || 4,
                  phase: 'thinking', current: 0, total: 100,
                  message: data.message || 'AI思考中...', detail: data.detail,
                });
                break;
              case 'intent':
                setGenerationProgress({
                  step: data.step || 1, totalSteps: data.totalSteps || 4,
                  phase: 'intent', current: 0, total: 100,
                  message: data.message || '意图解析完成', detail: data.detail, data: data.data,
                });
                break;
              case 'outline':
                setGenerationProgress({
                  step: data.step || 2, totalSteps: data.totalSteps || 4,
                  phase: 'outline', current: 0, total: 100,
                  message: data.message || '大纲生成完成', detail: data.detail, data: data.data,
                });
                break;
              case 'progress':
                setGenerationProgress({
                  step: data.step || 3, totalSteps: data.totalSteps || 4,
                  phase: 'generating', current: data.current || 0, total: data.total || 100,
                  message: data.message || `正在生成分镜 ${data.current}/${data.total}...`,
                });
                break;
              case 'batch':
                setGenerationProgress({
                  step: data.step || 3, totalSteps: data.totalSteps || 4,
                  phase: 'generating', current: data.current || 0, total: data.total || 100,
                  message: data.message || `已完成 ${data.current}/${data.total} 个分镜`,
                });
                break;
              case 'optimize':
                setGenerationProgress({
                  step: data.step || 4, totalSteps: data.totalSteps || 4,
                  phase: 'optimizing', current: 100, total: 100,
                  message: '正在优化提示词...',
                });
                break;
              case 'complete':
                finalScript = data.script;
                setGenerationProgress({
                  step: 4, totalSteps: 4, phase: 'complete',
                  current: data.script?.scenes?.length || 0,
                  total: data.script?.scenes?.length || 0,
                  message: '生成完成！', script: data.script,
                });
                break;
              case 'error':
                throw new Error(data.message || '生成过程中发生错误');
            }
          } catch (parseError) {
            console.warn('消息解析失败:', parseError);
          }
        }
      }

      if (!finalScript) throw new Error('未收到完整的生成结果');

      sessionStorage.setItem('videoScript', JSON.stringify(finalScript));
      setCurrentScript(finalScript);

      const saveResponse = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: finalScript.title,
          theme: finalScript.theme,
          script: finalScript,
          chatMessages,
        }),
      });

      if (saveResponse.ok) {
        const saveData = await saveResponse.json();
        setHistoryId(saveData.record.id);
        sessionStorage.setItem('currentHistoryId', saveData.record.id);
      }

      setTimeout(() => router.push('/confirm-prompt'), 800);

    } catch (err) {
      setError(err instanceof Error ? err.message : '生成脚本失败，请稍后重试');
      setGenerationProgress(null);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-blue-50 to-pink-50 dark:from-gray-900 dark:via-purple-900 dark:to-blue-900">
      <div className="container mx-auto px-4 py-8 max-w-3xl">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-white">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900 dark:text-white bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent">
                灵感卷轴
              </h1>
              <p className="text-xs text-gray-600 dark:text-gray-400">Prompt Reel</p>
            </div>
          </div>
          <div className="flex gap-2 items-center">
            <div className="flex items-center gap-1.5 text-sm text-gray-500 mr-2">
              {saveStatus === 'saving' && <><Loader2 className="h-3 w-3 animate-spin" />保存中...</>}
              {saveStatus === 'saved' && <><Cloud className="h-3 w-3" />已同步</>}
              {saveStatus === 'error' && <><CloudOff className="h-3 w-3 text-red-500" />保存失败</>}
            </div>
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

        {/* Progress indicator */}
        <div className="mb-12 flex items-center justify-center gap-4">
          {[
            { num: 1, label: '生成脚本', active: true },
            { num: 2, label: '确认编辑', active: !!currentScript },
            { num: 3, label: '导出脚本', active: !!currentScript },
          ].map((step, i, arr) => (
            <div key={step.num} className="flex items-center gap-2">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full font-semibold text-sm cursor-pointer transition-colors ${
                  step.active
                    ? 'bg-purple-500 text-white'
                    : 'bg-gray-200 text-gray-400 dark:bg-gray-700'
                }`}
                onClick={() => {
                  if (step.num === 2 && currentScript) router.push('/confirm-prompt');
                  if (step.num === 3 && currentScript) router.push('/export');
                }}
              >
                {step.num}
              </div>
              <span className={`text-sm ${step.active ? 'font-medium text-gray-700 dark:text-gray-300' : 'text-gray-400'}`}>
                {step.label}
              </span>
              {i < arr.length - 1 && <div className="h-0.5 w-8 bg-gray-300 dark:bg-gray-700" />}
            </div>
          ))}
        </div>

        {/* Main input area */}
        <div className="space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
              你想创建一个什么样的视频？
            </h2>
            <p className="text-gray-500 dark:text-gray-400">
              描述你的想法，AI 会自动分析并生成对应的分镜头脚本
            </p>
          </div>

          <div className="relative">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder="例如：做一个30秒的美食科普视频，介绍意面的做法..."
              disabled={isGenerating}
              rows={4}
              className="text-lg py-6 px-6 resize-none rounded-2xl shadow-lg border-2 border-purple-200 dark:border-purple-800 focus:border-purple-500 transition-colors"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-4 text-red-600 dark:bg-red-900/20 dark:text-red-400 text-sm">
              {error}
            </div>
          )}

          {/* Generation progress */}
          {isGenerating && generationProgress && (
            <div className="rounded-xl bg-white dark:bg-gray-800 shadow-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-purple-500" />
                  <span className="font-medium text-purple-700 dark:text-purple-300">
                    AI 思维链生成中
                  </span>
                </div>
                <span className="text-xs text-gray-500">
                  步骤 {generationProgress.step}/{generationProgress.totalSteps}
                </span>
              </div>

              <div className="flex gap-1">
                {[1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={`flex-1 h-2 rounded-full transition-all duration-300 ${
                      step < generationProgress.step ? 'bg-green-500'
                        : step === generationProgress.step ? 'bg-purple-500 animate-pulse'
                        : 'bg-gray-200 dark:bg-gray-700'
                    }`}
                  />
                ))}
              </div>

              <div className="bg-purple-50 dark:bg-purple-900/20 rounded-lg p-3">
                <p className="text-sm text-gray-700 dark:text-gray-300">{generationProgress.message}</p>
                {generationProgress.detail && (
                  <p className="text-xs text-gray-500 mt-1">{generationProgress.detail}</p>
                )}
              </div>

              {generationProgress.phase === 'intent' && generationProgress.data && (
                <div className="grid grid-cols-2 gap-2 text-xs bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3">
                  <span className="text-gray-500">类型</span><span>{generationProgress.data.type || '-'}</span>
                  <span className="text-gray-500">时长</span><span>{generationProgress.data.duration ? `${generationProgress.data.duration}秒` : '-'}</span>
                  <span className="text-gray-500">分镜数</span><span>{generationProgress.data.sceneCount || '-'}</span>
                </div>
              )}

              {generationProgress.phase === 'generating' && (
                <div>
                  <div className="flex justify-between text-xs text-gray-500 mb-1">
                    <span>生成进度</span>
                    <span>{generationProgress.current}/{generationProgress.total}</span>
                  </div>
                  <div className="h-2 bg-gray-200 rounded-full overflow-hidden dark:bg-gray-700">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 to-blue-500 transition-all duration-300"
                      style={{ width: `${generationProgress.total > 0 ? (generationProgress.current / generationProgress.total) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              )}

              {generationProgress.phase === 'complete' && (
                <div className="text-sm text-green-600 dark:text-green-400">
                  已生成 {generationProgress.total} 个分镜，即将跳转...
                </div>
              )}
            </div>
          )}

          <div className="flex justify-center">
            <Button
              onClick={handleGenerate}
              disabled={isGenerating || !input.trim()}
              className="h-14 px-12 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 text-lg font-semibold hover:from-purple-600 hover:to-pink-600 shadow-lg disabled:opacity-50"
            >
              {isGenerating ? (
                <><Loader2 className="mr-2 h-5 w-5 animate-spin" />生成中...</>
              ) : (
                <><Sparkles className="mr-2 h-5 w-5" />生成脚本</>
              )}
            </Button>
          </div>

          <p className="text-center text-xs text-gray-400">
            AI 会自动分析你的需求，推断内容类型、时长和分镜数量。按 Cmd/Ctrl+Enter 快速生成。
          </p>
        </div>
      </div>

      <ToastContainer toasts={toasts} />
    </div>
  );
}
