'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { HistoryDialog } from '@/components/HistoryDialog';
import { SettingsDialog } from '@/components/SettingsDialog';
import { useToast, ToastContainer } from '@/components/Toast';
import { useAutoSave } from '@/hooks/use-auto-save';
import { VideoScript, Scene, ChatMessage, ensureSceneUuids } from '@/types/video';
import { HistoryRecord } from '@/types/history';
import { ChatArea } from '@/components/chat/ChatArea';
import { SessionSidebar } from '@/components/chat/SessionSidebar';
import { Loader2, Edit2, Check, Sparkles, FileText, Copy, Cloud, CloudOff, PanelRightClose, PanelRightOpen, Menu } from 'lucide-react';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  thinking?: string;
  toolCalls?: Array<{
    toolName: string;
    arguments?: Record<string, any>;
    success?: boolean;
    summary?: string;
    isExecuting?: boolean;
  }>;
  isStreaming?: boolean;
}

export default function ConfirmPromptPage() {
  const router = useRouter();
  const { success: successToast, toasts } = useToast();

  const [script, setScript] = useState<VideoScript | null>(null);
  const [loading, setLoading] = useState(true);
  const [editedScene, setEditedScene] = useState<number | null>(null);
  const [highlightedUuid, setHighlightedUuid] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [showScriptPanel, setShowScriptPanel] = useState(true);
  const [showSidebar, setShowSidebar] = useState(false); // mobile overlay

  // Resizable panel: default 50% of available width
  const [scriptPanelWidth, setScriptPanelWidth] = useState(() => {
    if (typeof window !== 'undefined') {
      return Math.round((window.innerWidth - 260) / 2); // 260 = sidebar width
    }
    return 480;
  });
  const isDragging = useRef(false);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const {
    saveStatus, save, flush, historyId, setHistoryId,
  } = useAutoSave(script, chatMessages, {
    debounceMs: 1500,
    saveOnUnmount: true,
    onSaveSuccess: (result) => {
      if (result.historyId) sessionStorage.setItem('currentHistoryId', result.historyId);
    },
  });

  // Init
  useEffect(() => {
    const savedScript = sessionStorage.getItem('videoScript');
    const savedHistoryId = sessionStorage.getItem('currentHistoryId');
    const savedChatMessages = sessionStorage.getItem('chatMessages');
    const savedSessionId = sessionStorage.getItem('currentSessionId');

    if (savedScript) {
      setScript(ensureSceneUuids(JSON.parse(savedScript)));
      setLoading(false);
    } else {
      router.push('/generate-script');
    }
    if (savedHistoryId) setHistoryId(savedHistoryId);
    if (savedChatMessages) setChatMessages(JSON.parse(savedChatMessages));
    if (savedSessionId) {
      setSessionId(savedSessionId);
      // 从 DB 恢复对话历史
      loadMessagesFromDB(savedSessionId);
    }
  }, [router, setHistoryId]);

  // 从 DB 加载历史消息恢复对话
  const loadMessagesFromDB = async (sid: string) => {
    try {
      const res = await fetch(`/api/sessions/${sid}`);
      const data = await res.json();
      if (data.success && data.messages?.length) {
        const loaded: ChatMsg[] = data.messages.map((m: any) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          thinking: m.thinking || undefined,
          toolCalls: m.tool_calls ? JSON.parse(m.tool_calls) : undefined,
          isStreaming: false,
        }));
        setMessages(loaded);
      }
    } catch (err) {
      console.error('加载历史消息失败:', err);
    }
  };

  useEffect(() => {
    if (script) {
      sessionStorage.setItem('videoScript', JSON.stringify(script));
      save();
    }
  }, [script, save]);

  useEffect(() => {
    if (script && chatMessages.length > 0) save();
  }, [chatMessages, script, save]);

  useEffect(() => {
    if (sessionId) sessionStorage.setItem('currentSessionId', sessionId);
  }, [sessionId]);

  const handleScriptChange = useCallback((newScript: VideoScript) => {
    setScript(newScript);
    sessionStorage.setItem('videoScript', JSON.stringify(newScript));
  }, []);

  const handleSelectHistory = async (record: HistoryRecord) => {
    setScript(record.script);
    setHistoryId(record.id);
    sessionStorage.setItem('videoScript', JSON.stringify(record.script));
    sessionStorage.setItem('currentHistoryId', record.id);
    setChatMessages(record.chatMessages || []);
    successToast(`已加载项目：${record.title}`);
  };

  const handleSelectSession = async (session: any) => {
    // 设置新 session
    setSessionId(session.id);
    sessionStorage.setItem('currentSessionId', session.id);
    // 解析并设置脚本（即使是空的也设置）
    try {
      const parsed = JSON.parse(session.script);
      const scriptWithUuids = ensureSceneUuids(parsed);
      setScript(scriptWithUuids);
      sessionStorage.setItem('videoScript', JSON.stringify(scriptWithUuids));
    } catch {
      // 解析失败则设空脚本
      const empty = ensureSceneUuids({ title: '', description: '', tags: [], theme: '', type: '短视频', category: '短视频', scenes: [], totalDuration: 0 });
      setScript(empty);
    }
    // 清空旧消息并加载新 session 的消息
    setMessages([]);
    loadMessagesFromDB(session.id);
    setShowSidebar(false);
  };

  // 删除当前 session 后清理
  const handleDeleteSession = (deletedId: string) => {
    if (deletedId === sessionId) {
      setSessionId(null);
      sessionStorage.removeItem('currentSessionId');
      setMessages([]);
    }
  };

  const updateSceneField = (sceneId: number, field: keyof Scene, value: any) => {
    if (!script) return;
    const newScript = {
      ...script,
      scenes: script.scenes.map(s =>
        s.id === sceneId ? { ...s, [field]: value } : s
      ),
    };
    if (field === 'duration') {
      newScript.totalDuration = newScript.scenes.reduce((sum, s) => sum + s.duration, 0);
    }
    setScript(newScript);
    sessionStorage.setItem('videoScript', JSON.stringify(newScript));
  };

  const copySceneContent = (scene: Scene, field: 'dialogue' | 'promptZh') => {
    const text = scene[field] || '';
    navigator.clipboard.writeText(text).then(() => {
      const labels: Record<string, string> = { dialogue: '台词', promptZh: '提示词' };
      successToast(`已复制${labels[field]}`);
    });
  };

  const copySceneReference = (scene: Scene) => {
    navigator.clipboard.writeText(`@分镜${scene.id}`).then(() => {
      successToast(`已复制: @分镜${scene.id}`);
    });
  };

  const handleGoToExport = () => {
    if (!script) return;
    sessionStorage.setItem('videoScript', JSON.stringify(script));
    flush();
    router.push('/export');
  };

  const handleManualSave = useCallback(async () => {
    if (!script) return;
    await flush();
    successToast('已保存');
  }, [script, flush, successToast]);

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

  // Resize drag
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;
    dragStartX.current = e.clientX;
    dragStartWidth.current = scriptPanelWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [scriptPanelWidth]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging.current) return;
      const delta = dragStartX.current - e.clientX;
      const containerWidth = containerRef.current?.offsetWidth || window.innerWidth;
      // Min: 280px, Max: 60% of container
      const newWidth = Math.max(280, Math.min(containerWidth * 0.6, dragStartWidth.current + delta));
      setScriptPanelWidth(newWidth);
    };
    const handleMouseUp = () => {
      if (isDragging.current) {
        isDragging.current = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-purple-500" />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-white dark:bg-gray-950">
      {/* Header */}
      <header className="flex items-center justify-between px-3 md:px-4 py-2 border-b bg-white dark:bg-gray-950 shrink-0">
        <div className="flex items-center gap-2 md:gap-3">
          {/* Mobile sidebar toggle */}
          <Button variant="ghost" size="icon" className="h-8 w-8 md:hidden" onClick={() => setShowSidebar(!showSidebar)}>
            <Menu className="h-4 w-4" />
          </Button>
          <div className="hidden md:flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-purple-500 to-pink-500 text-white">
            <FileText className="h-4 w-4" />
          </div>
          <h1 className="text-base md:text-lg font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent hidden md:block">
            灵感卷轴
          </h1>
          {/* Progress */}
          <div className="flex items-center gap-1.5 md:gap-2 ml-1 md:ml-4">
            {[
              { num: 1, label: '生成', path: '/generate-script' },
              { num: 2, label: '编辑', path: '/confirm-prompt', active: true },
              { num: 3, label: '导出', path: '/export' },
            ].map((step, i, arr) => (
              <div key={step.num} className="flex items-center gap-1">
                <div
                  className={`flex h-5 w-5 md:h-6 md:w-6 items-center justify-center rounded-full text-[10px] md:text-xs font-semibold cursor-pointer transition-colors ${
                    step.active
                      ? 'bg-purple-500 text-white'
                      : 'bg-gray-200 text-gray-500 dark:bg-gray-700 hover:bg-purple-300'
                  }`}
                  onClick={() => router.push(step.path)}
                >
                  {step.num}
                </div>
                <span className={`text-[10px] md:text-xs ${step.active ? 'font-medium text-gray-700 dark:text-gray-300' : 'text-gray-400'}`}>
                  {step.label}
                </span>
                {i < arr.length - 1 && <div className="h-0.5 w-2 md:w-4 bg-gray-300 dark:bg-gray-700" />}
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 md:gap-2">
          <div className="hidden md:flex items-center gap-1.5 text-xs text-gray-500 mr-1">
            {saveStatus === 'saving' && <><Loader2 className="h-3 w-3 animate-spin" />保存中...</>}
            {saveStatus === 'saved' && <><Cloud className="h-3 w-3" />已同步</>}
            {saveStatus === 'error' && <><CloudOff className="h-3 w-3 text-red-500" />保存失败</>}
          </div>
          <Button variant="outline" size="sm" className="h-7 md:h-8 text-xs" onClick={handleManualSave}>保存</Button>
          <Button size="sm" className="h-7 md:h-8 text-xs bg-gradient-to-r from-purple-500 to-pink-500 text-white" onClick={handleGoToExport}>
            导出
          </Button>
          <HistoryDialog
            script={script}
            currentScript={script}
            onSelectHistory={handleSelectHistory}
            onBeforeSelectHistory={() => flush()}
            onSaveHistory={() => handleManualSave()}
          />
          <SettingsDialog />
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex overflow-hidden relative" ref={containerRef}>
        {/* Mobile sidebar backdrop */}
        {showSidebar && (
          <div className="md:hidden fixed inset-0 bg-black/30 z-10" onClick={() => setShowSidebar(false)} />
        )}

        {/* Left: Session Sidebar — hidden on mobile, overlay when toggled */}
        <div className={`shrink-0 border-r bg-gray-50/50 dark:bg-gray-900/50
          ${showSidebar ? 'fixed left-0 top-0 bottom-0 z-20 w-64 shadow-xl' : 'hidden'}
          md:relative md:block md:w-64`}
        >
          <SessionSidebar
            activeSessionId={sessionId}
            onSelectSession={handleSelectSession}
            onNewSession={() => {}}
            onDeleteSession={handleDeleteSession}
          />
        </div>

        {/* Center: Chat Area */}
        <div className="flex-1 flex flex-col min-w-0">
          <ChatArea
            sessionId={sessionId}
            script={script}
            onScriptChange={handleScriptChange}
            onSessionCreated={(newSid) => {
              setSessionId(newSid);
              sessionStorage.setItem('currentSessionId', newSid);
            }}
            messages={messages}
            onMessagesChange={setMessages}
            isStreaming={isStreaming}
            onStreamingChange={setIsStreaming}
          />
        </div>

        {/* Resize Handle */}
        {showScriptPanel && (
          <div
            className="hidden md:flex w-1.5 bg-gray-200 dark:bg-gray-700 hover:bg-purple-400 dark:hover:bg-purple-500 cursor-col-resize shrink-0 transition-colors items-center justify-center group"
            onMouseDown={handleResizeStart}
          />
        )}

        {/* Right: Script Preview */}
        {showScriptPanel && (
          <div
            className="shrink-0 border-l bg-gray-50/30 dark:bg-gray-900/30 flex flex-col"
            style={{ width: `min(${scriptPanelWidth}px, 100vw)` }}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b shrink-0">
              <h2 className="text-xs md:text-sm font-semibold text-gray-700 dark:text-gray-300">
                脚本 {script && <Badge variant="secondary" className="ml-1.5 text-[10px] md:text-xs">{script.scenes.length}镜</Badge>}
              </h2>
              <div className="flex items-center gap-1">
                <span className="hidden md:inline text-[10px] text-gray-400">拖拽分隔线调整</span>
                <Button variant="ghost" size="icon" className="h-5 w-5 md:h-6 md:w-6" onClick={() => setShowScriptPanel(false)}>
                  <PanelRightClose className="h-3 w-3 md:h-4 md:w-4" />
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <div className="p-2 md:p-3 space-y-2 md:space-y-3">
                {script && (
                  <>
                    {/* Script info */}
                    <div className="px-1 space-y-0.5">
                      <p className="font-semibold text-xs md:text-sm">{script.title || '(无标题)'}</p>
                      <p className="text-[10px] md:text-xs text-gray-500">
                        {script.totalDuration}秒 · {script.type || '短视频'}
                      </p>
                    </div>
                    <Separator />

                    {/* Scene cards */}
                    {script.scenes.map((scene) => (
                      <Card
                        key={scene.uuid || scene.id}
                        className={`transition-all ${
                          highlightedUuid === scene.uuid ? 'ring-2 ring-purple-400 shadow-lg' : 'hover:shadow-sm'
                        }`}
                        id={`scene-${scene.id}`}
                      >
                        <CardContent className="p-2 md:p-3 space-y-1.5 md:space-y-2">
                          {/* Header row */}
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="default" className="h-4 md:h-5 px-1 md:px-1.5 text-[10px] md:text-xs">#{scene.id}</Badge>
                              <span className="text-[10px] md:text-xs text-gray-500">{scene.duration}秒</span>
                            </div>
                            <div className="flex items-center gap-0.5">
                              <button onClick={() => copySceneReference(scene)} className="text-gray-400 hover:text-purple-500 p-0.5" title="复制引用">
                                <Copy className="h-2.5 w-2.5 md:h-3 md:w-3" />
                              </button>
                            </div>
                          </div>

                          {editedScene === scene.id ? (
                            /* Edit mode */
                            <div className="space-y-1.5">
                              <div>
                                <label className="text-[9px] md:text-[10px] text-gray-400 font-medium">提示词</label>
                                <Textarea
                                  value={scene.promptZh}
                                  onChange={(e) => updateSceneField(scene.id, 'promptZh', e.target.value)}
                                  className="text-[11px] md:text-xs resize-none mt-0.5"
                                  rows={2}
                                  placeholder="输入提示词..."
                                />
                              </div>
                              <div>
                                <label className="text-[9px] md:text-[10px] text-gray-400 font-medium">台词</label>
                                <Textarea
                                  value={scene.dialogue}
                                  onChange={(e) => updateSceneField(scene.id, 'dialogue', e.target.value)}
                                  className="text-[11px] md:text-xs resize-none mt-0.5"
                                  rows={2}
                                  placeholder="输入台词..."
                                />
                              </div>
                              <div className="flex items-center gap-2">
                                <label className="text-[9px] md:text-[10px] text-gray-400 font-medium">时长(秒)</label>
                                <input
                                  type="number"
                                  value={scene.duration}
                                  onChange={(e) => updateSceneField(scene.id, 'duration', Math.max(1, parseInt(e.target.value) || 5))}
                                  className="w-14 text-[11px] md:text-xs px-1.5 py-0.5 border rounded"
                                  min={1} max={60}
                                />
                              </div>
                              <Button size="sm" className="h-6 md:h-7 text-[10px] md:text-xs w-full" onClick={() => setEditedScene(null)}>
                                <Check className="h-3 w-3 mr-1" />完成编辑
                              </Button>
                            </div>
                          ) : (
                            /* Display mode */
                            <>
                              {/* PromptZh */}
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-[11px] md:text-xs text-gray-700 dark:text-gray-300 leading-relaxed flex-1 line-clamp-3">
                                  {scene.promptZh || <span className="text-gray-400 italic">(无提示词)</span>}
                                </p>
                                <button
                                  onClick={() => copySceneContent(scene, 'promptZh')}
                                  className="text-gray-300 hover:text-purple-400 shrink-0 mt-0.5"
                                  title="复制提示词"
                                >
                                  <Copy className="h-2.5 w-2.5 md:h-3 md:w-3" />
                                </button>
                              </div>

                              {/* Dialogue */}
                              <div className="flex items-start justify-between gap-1">
                                <p className="text-[11px] md:text-xs text-gray-500 leading-relaxed flex-1 line-clamp-2">
                                  {scene.dialogue || <span className="text-gray-400 italic">(无台词)</span>}
                                </p>
                                <button
                                  onClick={() => copySceneContent(scene, 'dialogue')}
                                  className="text-gray-300 hover:text-purple-400 shrink-0 mt-0.5"
                                  title="复制台词"
                                >
                                  <Copy className="h-2.5 w-2.5 md:h-3 md:w-3" />
                                </button>
                              </div>

                              {/* Edit button */}
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-5 md:h-6 text-[10px] md:text-xs"
                                onClick={() => setEditedScene(scene.id)}
                              >
                                <Edit2 className="h-2.5 w-2.5 md:h-3 md:w-3 mr-1" />编辑
                              </Button>
                            </>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Toggle when panel collapsed */}
        {!showScriptPanel && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-0 top-1/2 -translate-y-1/2 h-8 w-8 rounded-l-lg border bg-white dark:bg-gray-900 shadow-md z-10"
            onClick={() => setShowScriptPanel(true)}
          >
            <PanelRightOpen className="h-4 w-4" />
          </Button>
        )}
      </div>

      <ToastContainer toasts={toasts} />
    </div>
  );
}
