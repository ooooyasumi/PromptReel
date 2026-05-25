'use client';

import { useState, useRef, useEffect } from 'react';
import { convertMentionsToSceneRefs } from './MentionInput';
import { Button } from '@/components/ui/button';
import { Send, Loader2 } from 'lucide-react';

interface ChatInputProps {
  onSend: (message: string) => void;
  isStreaming: boolean;
  disabled?: boolean;
  placeholder?: string;
  scenes?: Array<{ id: number; uuid: string; dialogue: string }>;
}

function AutoGrowTextarea({
  value,
  onChange,
  onSend,
  placeholder,
  disabled,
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
    const newHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${newHeight}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      disabled={disabled}
      rows={1}
      className="w-full bg-transparent border-0 outline-none resize-none px-4 py-2.5 text-gray-900 dark:text-gray-100 placeholder:text-gray-400 disabled:opacity-50 text-sm md:text-[15px]"
      style={{ minHeight: '40px', maxHeight: `${maxHeight}px`, overflowY: 'auto' }}
    />
  );
}

export function ChatInput({ onSend, isStreaming, disabled, placeholder, scenes = [] }: ChatInputProps) {
  const [value, setValue] = useState('');

  const handleSend = () => {
    if (!value.trim() || isStreaming || disabled) return;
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
              disabled={isStreaming || disabled || false}
            />
          </div>
          <Button
            onClick={handleSend}
            disabled={!value.trim() || isStreaming || disabled}
            size="icon"
            className="h-9 w-9 rounded-xl shrink-0 mb-1.5 mr-1.5"
          >
            {isStreaming ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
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
