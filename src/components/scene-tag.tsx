'use client';

import React, { useRef } from 'react';
import { Textarea } from '@/components/ui/textarea';

interface SceneTagProps {
  uuid: string;
  sceneIndex?: number;
  onClick?: (uuid: string) => void;
  invalid?: boolean;
}

/**
 * SceneTag 组件 - Tag 样式（只读）
 */
export function SceneTag({ uuid, sceneIndex, onClick, invalid = false }: SceneTagProps) {
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!invalid && onClick) {
      onClick(uuid);
    }
  };

  const displayText = sceneIndex !== undefined ? `分镜${sceneIndex + 1}` : uuid.slice(0, 10);

  return (
    <span
      onClick={handleClick}
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded
        ${invalid 
          ? 'bg-gray-200 text-gray-500 dark:bg-gray-700 dark:text-gray-400 cursor-not-allowed' 
          : 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 cursor-pointer hover:bg-purple-200 dark:hover:bg-purple-900/50'
        } transition-colors`}
      title={invalid ? `分镜不存在: ${uuid}` : `点击跳转到分镜${sceneIndex !== undefined ? sceneIndex + 1 : ''}`}
    >
      <span className="text-purple-500 dark:text-purple-400 font-bold">#</span>
      <span>{displayText}</span>
    </span>
  );
}

/**
 * 解析并获取分镜索引
 */
export function parseSceneTagsWithIndex(
  text: string, 
  scenes: Array<{ uuid: string }>
): Array<{ type: 'text' | 'scene'; content: string; uuid?: string; sceneIndex?: number }> {
  if (!text) return [];
  
  const parts: Array<{ type: 'text' | 'scene'; content: string; uuid?: string; sceneIndex?: number }> = [];
  const regex = /\[scene:([^\]]+)\]/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    const uuid = match[1];
    const index = scenes.findIndex(s => s.uuid === uuid);
    parts.push({ 
      type: 'scene', 
      content: match[0], 
      uuid,
      sceneIndex: index !== -1 ? index : undefined 
    });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', content: text.slice(lastIndex) });
  }

  return parts;
}

/**
 * 解析文本中的 [scene:xxx] 标签位置
 */
export function findSceneTags(text: string): Array<{ start: number; end: number; uuid: string }> {
  const tags: Array<{ start: number; end: number; uuid: string }> = [];
  const regex = /\[scene:([^\]]+)\]/g;
  let match;

  while ((match = regex.exec(text)) !== null) {
    tags.push({
      start: match.index,
      end: match.index + match[0].length,
      uuid: match[1]
    });
  }

  return tags;
}

/**
 * 可编辑的标签输入框 - 原生 textarea
 * 显示 [scene:xxx] 原生格式
 */
interface TagInputProps {
  value: string;
  onChange: (value: string) => void;
  scenes?: Array<{ uuid: string }>;
  onSceneClick?: (uuid: string) => void;
  placeholder?: string;
  disabled?: boolean;
  onSend?: () => void;
}

export function TagInput({ 
  value, 
  onChange, 
  scenes = [], 
  onSceneClick,
  placeholder = '输入...',
  disabled = false,
  onSend
}: TagInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // 处理输入
  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
  };

  // 处理键盘事件
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;

    // Enter 发送（Shift+Enter 换行）
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (onSend) {
        onSend();
      }
    }
  };

  return (
    <Textarea
      ref={textareaRef}
      value={value}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      disabled={disabled}
      placeholder={placeholder}
      className="flex-1 min-h-[40px] max-h-[120px] resize-none"
      rows={1}
    />
  );
}

/**
 * 渲染带有分镜标签的消息内容（只读模式）
 */
interface MessageContentProps {
  content: string;
  scenes?: Array<{ uuid: string }>;
  onSceneClick?: (uuid: string) => void;
}

export function MessageContent({ content, scenes = [], onSceneClick }: MessageContentProps) {
  const parts = parseSceneTagsWithIndex(content, scenes);

  return (
    <p className="text-sm whitespace-pre-wrap">
      {parts.map((part, index) => {
        if (part.type === 'scene' && part.uuid) {
          const isValid = part.sceneIndex !== undefined;
          return (
            <SceneTag
              key={index}
              uuid={part.uuid}
              sceneIndex={part.sceneIndex}
              onClick={onSceneClick}
              invalid={!isValid}
            />
          );
        }
        return <span key={index}>{part.content}</span>;
      })}
    </p>
  );
}

export default SceneTag;
