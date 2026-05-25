'use client';

import React, { useState, useRef, useCallback, useEffect, useLayoutEffect } from 'react';

interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  scenes: Array<{ uuid: string; id: number; dialogue: string }>;
  placeholder?: string;
  disabled?: boolean;
  onSend?: () => void;
}

const MAX_HEIGHT = 200;

export function MentionInput({
  value,
  onChange,
  scenes,
  placeholder = '输入...',
  disabled = false,
  onSend,
}: MentionInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [dropdownIndex, setDropdownIndex] = useState(0);
  const [mentionStart, setMentionStart] = useState(-1);
  const [mentionQuery, setMentionQuery] = useState('');
  const [dropdownAbove, setDropdownAbove] = useState(false);

  const filteredScenes = mentionQuery
    ? scenes.filter(
        (s) =>
          `分镜${s.id}`.includes(mentionQuery) ||
          s.dialogue?.includes(mentionQuery),
      )
    : scenes;

  const closeDropdown = useCallback(() => {
    setShowDropdown(false);
    setDropdownIndex(0);
    setMentionStart(-1);
    setMentionQuery('');
  }, []);

  // 下拉弹窗自适应方向
  useLayoutEffect(() => {
    if (!showDropdown) {
      setDropdownAbove(false);
      return;
    }
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      const dd = dropdownRef.current;
      if (!ta || !dd) return;
      const taRect = ta.getBoundingClientRect();
      const ddHeight = dd.offsetHeight;
      const spaceBelow = window.innerHeight - taRect.bottom;
      const spaceAbove = taRect.top;
      // 下方空间不够且上方空间更大 → 往上弹
      setDropdownAbove(spaceBelow < ddHeight + 8 && spaceAbove > spaceBelow);
    });
  }, [showDropdown, filteredScenes]);

  const insertMention = useCallback(
    (scene: { uuid: string; id: number }) => {
      if (mentionStart < 0) return;
      const cursorPos = textareaRef.current?.selectionStart ?? mentionStart;
      const before = value.slice(0, mentionStart);
      const after = value.slice(cursorPos);
      const text = `@分镜${scene.id} `;
      const newValue = before + text + after;
      onChange(newValue);
      closeDropdown();
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          const pos = before.length + text.length;
          el.setSelectionRange(pos, pos);
        }
      });
    },
    [value, onChange, mentionStart, closeDropdown],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      const cursorPos = e.target.selectionStart ?? newValue.length;
      onChange(newValue);

      const beforeCursor = newValue.slice(0, cursorPos);
      const lastAtIndex = beforeCursor.lastIndexOf('@');

      if (lastAtIndex >= 0) {
        const charBeforeAt = lastAtIndex > 0 ? beforeCursor[lastAtIndex - 1] : ' ';
        const isValidTrigger = charBeforeAt === ' ' || charBeforeAt === '\n' || lastAtIndex === 0;
        if (isValidTrigger) {
          const query = beforeCursor.slice(lastAtIndex + 1);
          if (!query.includes(' ') && query.length < 30) {
            setMentionStart(lastAtIndex);
            setMentionQuery(query);
            setShowDropdown(true);
            setDropdownIndex(0);
            return;
          }
        }
      }
      closeDropdown();
    },
    [onChange, closeDropdown],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (disabled) return;

      // Ctrl+A / Cmd+A：只选中输入框内容，不影响页面
      if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
        // 不做任何事，让 textarea 原生行为处理（默认就是在 textarea 内全选）
        return;
      }

      if (showDropdown) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setDropdownIndex((prev) => (prev >= filteredScenes.length - 1 ? 0 : prev + 1));
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setDropdownIndex((prev) => (prev <= 0 ? filteredScenes.length - 1 : prev - 1));
          return;
        }
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          if (filteredScenes[dropdownIndex]) {
            insertMention(filteredScenes[dropdownIndex]);
          }
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          closeDropdown();
          return;
        }
      }

      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        onSend?.();
      }
    },
    [disabled, showDropdown, filteredScenes, dropdownIndex, insertMention, closeDropdown, onSend],
  );

  useEffect(() => {
    if (!showDropdown) return;
    const handler = (e: MouseEvent) => {
      if (textareaRef.current && !textareaRef.current.contains(e.target as Node)) {
        closeDropdown();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showDropdown, closeDropdown]);

  // 自动撑高
  const autoResize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, MAX_HEIGHT) + 'px';
  }, []);

  useEffect(() => {
    autoResize();
  }, [value, autoResize]);

  return (
    <div className="relative">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        className="block w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm resize-none placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        rows={1}
        style={{
          fontFamily: 'inherit',
          minHeight: '40px',
          maxHeight: `${MAX_HEIGHT}px`,
        }}
      />

      {showDropdown && filteredScenes.length > 0 && (
        <div
          ref={dropdownRef}
          className={`absolute z-50 left-2 min-w-[200px] max-h-[180px] overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md ${
            dropdownAbove ? 'bottom-full mb-1' : 'mt-1'
          }`}
        >
          <div className="p-1">
            {filteredScenes.map((scene, i) => (
              <button
                key={scene.uuid || scene.id}
                type="button"
                className={`w-full flex items-center gap-2 px-3 py-2 text-left rounded-md transition-colors ${
                  i === dropdownIndex
                    ? 'bg-accent text-accent-foreground'
                    : 'hover:bg-purple-50 dark:hover:bg-purple-900/20'
                }`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(scene);
                }}
              >
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 shrink-0">
                  <span className="font-bold">#</span>分镜{scene.id}
                </span>
                {scene.dialogue && (
                  <span className="text-xs text-muted-foreground truncate">
                    {scene.dialogue.slice(0, 25)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function convertMentionsToSceneRefs(
  text: string,
  scenes?: Array<{ uuid: string; id: number }>,
): string {
  let result = text;
  if (scenes) {
    result = result.replace(/@分镜(\d+)/g, (_match, idStr) => {
      const id = parseInt(idStr, 10);
      const scene = scenes.find((s) => s.id === id);
      return scene ? `[scene:${scene.uuid}]` : _match;
    });
  }
  result = result.replace(/@\[([^\]]+)\]\(([^)]+)\)/g, '[scene:$2]');
  return result;
}

export default MentionInput;
