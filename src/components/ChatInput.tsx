'use client';

import { useState, useRef, useEffect } from 'react';
import { convertMentionsToSceneRefs } from './MentionInput';
import { Button } from '@/components/ui/button';
import { Send, Loader2, Square } from 'lucide-react';

interface ChatInputProps {
  onSend: (message: string) => void;
  isStreaming: boolean;
  onStop?: () => void;
  disabled?: boolean;
  placeholder?: string;
  scenes?: Array<{ id: number; uuid: string; dialogue: string }>;
}

function AutoGrowTextarea({
  value, onChange, onSend, placeholder, disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  placeholder: string;
  disabled: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const maxHeight = 160;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!disabled) onSend();
    }
  };

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      disabled={false} // Always allow typing even while streaming
      rows={1}
      className="w-full bg-transparent border-0 outline-none resize-none px-4 py-2.5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 text-sm md:text-[15px]"
      style={{ minHeight: '40px', maxHeight: `${maxHeight}px`, overflowY: 'auto' }}
    />
  );
}

export function ChatInput({ onSend, isStreaming, onStop, disabled, placeholder, scenes = [] }: ChatInputProps) {
  const [value, setValue] = useState('');

  const handleSend = () => {
    if (!value.trim() || isStreaming) return;
    const converted = convertMentionsToSceneRefs(value, scenes);
    onSend(converted);
    setValue('');
  };

  return (
    <div className="px-4 pb-4">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-end gap-1.5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-lg focus-within:border-purple-400 dark:focus-within:border-purple-500 focus-within:shadow-xl transition-all">
          <div className="flex-1 min-w-0">
            <AutoGrowTextarea
              value={value}
              onChange={setValue}
              onSend={handleSend}
              placeholder={placeholder || '输入消息... (Enter 发送，Shift+Enter 换行)'}
              disabled={false}
            />
          </div>

          {/* Stop button — visible when streaming */}
          {isStreaming && onStop && (
            <Button
              onClick={onStop}
              size="icon"
              variant="destructive"
              className="h-8 w-8 rounded-lg shrink-0 mb-1.5 animate-pulse"
              title="停止生成"
            >
              <Square className="h-3.5 w-3.5" fill="currentColor" />
            </Button>
          )}

          {/* Send button — disabled when streaming */}
          <Button
            onClick={handleSend}
            disabled={!value.trim() || isStreaming || disabled}
            size="icon"
            className="h-8 w-8 rounded-xl shrink-0 mb-1.5 mr-1.5"
          >
            {isStreaming ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          </Button>
        </div>

        {scenes.length > 0 && (
          <p className="text-[10px] md:text-xs text-gray-400 mt-1.5 text-center">
            输入 @分镜N 引用场景 · Enter 发送
          </p>
        )}
      </div>
    </div>
  );
}
