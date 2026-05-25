'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { ThinkingBlock } from './ThinkingBlock';
import { ToolCallCard } from './ToolCallCard';
import { ChatInput } from '@/components/ChatInput';
import { VideoScript, Scene } from '@/types/video';
import { Loader2, Bot, User } from 'lucide-react';

// ============================================================================
// Types
// ============================================================================

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  thinking?: string;
  toolCalls?: ToolCallEvent[];
  isStreaming?: boolean;
}

interface ToolCallEvent {
  toolName: string;
  arguments?: Record<string, any>;
  success?: boolean;
  summary?: string;
  isExecuting?: boolean;
}

interface ChatAreaProps {
  sessionId: string | null;
  skillId?: string;
  script: VideoScript | null;
  onScriptChange: (script: VideoScript) => void;
  messages: ChatMessage[];
  onMessagesChange: (messages: ChatMessage[]) => void;
  isStreaming: boolean;
  onStreamingChange: (v: boolean) => void;
}

// ============================================================================
// Component
// ============================================================================

export function ChatArea({
  sessionId,
  skillId,
  script,
  onScriptChange,
  messages,
  onMessagesChange,
  isStreaming,
  onStreamingChange,
}: ChatAreaProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = useCallback(async (message: string) => {
    if (isStreaming || !message.trim()) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: message,
    };
    const msgs = [...messagesRef.current, userMsg];
    onMessagesChange(msgs);
    onStreamingChange(true);

    const assistantId = `assistant-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      thinking: '',
      toolCalls: [],
      isStreaming: true,
    };
    onMessagesChange([...msgs, assistantMsg]);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, skillId, message }),
      });

      if (!response.ok) throw new Error('请求失败');

      const reader = response.body?.getReader();
      if (!reader) throw new Error('无法获取响应流');

      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';
      let currentThinking = '';
      let currentContent = '';
      let currentToolCalls: ToolCallEvent[] = [];
      let pendingToolCall: ToolCallEvent | null = null;

      const updateAssistant = (updates: Partial<ChatMessage>) => {
        onMessagesChange(messagesRef.current.map(m =>
          m.id === assistantId ? { ...m, ...updates } : m
        ));
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          if (trimmed.startsWith('event: ')) {
            currentEvent = trimmed.slice(7).trim();
            continue;
          }

          if (!trimmed.startsWith('data: ')) continue;
          const jsonStr = trimmed.slice(6);

          try {
            const data = JSON.parse(jsonStr);

            switch (currentEvent) {
              case 'status':
              case 'thinking':
                if (data.message) {
                  currentThinking += data.message + '\n';
                  updateAssistant({ thinking: currentThinking });
                }
                if (data.content !== undefined) {
                  currentThinking += data.content;
                  updateAssistant({ thinking: currentThinking });
                }
                break;

              case 'content':
                if (data.content !== undefined) {
                  currentContent += data.content;
                  updateAssistant({ content: currentContent });
                }
                break;

              case 'tool_call':
                pendingToolCall = {
                  toolName: data.toolName,
                  arguments: data.arguments,
                  isExecuting: true,
                };
                currentToolCalls.push(pendingToolCall);
                updateAssistant({ toolCalls: [...currentToolCalls] });
                break;

              case 'tool_result':
                if (pendingToolCall) {
                  pendingToolCall.isExecuting = false;
                  pendingToolCall.success = data.success;
                  pendingToolCall.summary = data.summary;
                  pendingToolCall = null;
                }
                updateAssistant({ toolCalls: [...currentToolCalls] });
                if (data.script) onScriptChange(data.script);
                break;

              case 'session_created':
                // Session was auto-created
                break;

              case 'done':
                updateAssistant({
                  content: data.response || currentContent,
                  isStreaming: false,
                });
                if (data.script) onScriptChange(data.script);
                break;

              case 'error':
                updateAssistant({
                  content: `错误: ${data.message}`,
                  isStreaming: false,
                });
                break;
            }
          } catch {
            // Skip unparseable lines
          }
        }
      }

      updateAssistant({ isStreaming: false });

    } catch (error: any) {
      onMessagesChange(messagesRef.current.map(m =>
        m.id === assistantId
          ? { ...m, content: `请求失败: ${error.message}`, isStreaming: false }
          : m
      ));
    } finally {
      onStreamingChange(false);
    }
  }, [sessionId, skillId, isStreaming, onMessagesChange, onStreamingChange, onScriptChange]);

  const scenesForMention = script?.scenes?.map((s: Scene) => ({
    id: s.id,
    uuid: s.uuid,
    dialogue: s.dialogue || '',
  })) || [];

  return (
    <div className="relative flex flex-col h-full">
      {/* Messages area — takes full height with bottom padding for floating input */}
      <div className="flex-1 overflow-y-auto" ref={scrollRef}>
        <div className="px-4 pt-4 pb-28 space-y-4">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                <Bot className="h-12 w-12 mb-4 opacity-30" />
                <p className="text-lg font-medium">开始对话</p>
                <p className="text-sm mt-1">
                  {script?.scenes?.length
                    ? '你可以修改脚本、调整分镜，或者讨论创作方向'
                    : '描述你的视频想法，我来帮你创建脚本'}
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex gap-2.5 max-w-[80%] ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  {/* Avatar */}
                  <div className={`flex h-7 w-7 items-center justify-center rounded-full shrink-0 ${
                    msg.role === 'user'
                      ? 'bg-purple-500 text-white'
                      : 'bg-gradient-to-br from-purple-500 to-pink-500 text-white'
                  }`}>
                    {msg.role === 'user' ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
                  </div>

                  {/* Bubble */}
                  <div className={`rounded-2xl px-3.5 py-2.5 ${
                    msg.role === 'user'
                      ? 'bg-purple-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                  }`}>
                    {/* Thinking (collapsible) */}
                    {msg.role === 'assistant' && msg.thinking && (
                      <ThinkingBlock content={msg.thinking} />
                    )}

                    {/* Tool calls */}
                    {msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="mb-2 space-y-1">
                        {msg.toolCalls.map((tc, i) => (
                          <ToolCallCard key={i} {...tc} />
                        ))}
                      </div>
                    )}

                    {/* Content */}
                    {msg.content ? (
                      msg.role === 'user' ? (
                        <p className="whitespace-pre-wrap text-sm md:text-[15px]">{msg.content}</p>
                      ) : (
                        <div className="prose prose-sm md:prose-base dark:prose-invert max-w-none text-sm md:text-[15px]">
                          <MarkdownRenderer>{msg.content}</MarkdownRenderer>
                        </div>
                      )
                    ) : msg.isStreaming ? (
                      <div className="flex items-center gap-2 text-gray-500">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-sm">思考中...</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}

            <div ref={bottomRef} />
        </div>
      </div>

      {/* Floating input — overlaid at bottom */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-white dark:from-gray-950 via-white/95 dark:via-gray-950/95 to-transparent pt-6">
        <ChatInput
          onSend={handleSend}
          isStreaming={isStreaming}
          scenes={scenesForMention}
        />
      </div>
    </div>
  );
}
