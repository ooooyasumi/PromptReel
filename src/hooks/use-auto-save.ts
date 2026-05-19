'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { getAutoSaveManager, SaveStatus, SaveOptions, SaveResult } from '@/lib/auto-save';
import { VideoScript } from '@/types/video';
import { ChatMessage } from '@/types/video';

interface UseAutoSaveOptions {
  /** 防抖延迟时间（毫秒） */
  debounceMs?: number;
  /** 是否在组件卸载时强制保存 */
  saveOnUnmount?: boolean;
  /** 保存成功回调 */
  onSaveSuccess?: (result: SaveResult) => void;
  /** 保存失败回调 */
  onSaveError?: (error: string) => void;
  /** 是否在保存时创建版本记录（默认 false） */
  createVersion?: boolean;
}

interface UseAutoSaveReturn {
  /** 当前保存状态 */
  saveStatus: SaveStatus;
  /** 手动触发保存 */
  save: (options?: SaveOptions) => void;
  /** 强制立即保存 */
  flush: () => Promise<void>;
  /** 当前关联的历史记录 ID */
  historyId: string | null;
  /** 设置历史记录 ID */
  setHistoryId: (id: string | null) => void;
}

/**
 * 自动保存 Hook
 * 
 * @example
 * ```tsx
 * const { saveStatus, save, historyId, setHistoryId } = useAutoSave({
 *   debounceMs: 1000,
 *   onSaveSuccess: (result) => console.log('保存成功', result.historyId),
 * });
 * 
 * // 监听脚本变化
 * useEffect(() => {
 *   if (script) {
 *     save({ createSnapshot: true });
 *   }
 * }, [script]);
 * ```
 */
export function useAutoSave(
  script: VideoScript | null,
  chatMessages: ChatMessage[],
  options: UseAutoSaveOptions = {}
): UseAutoSaveReturn {
  const {
    debounceMs = 1000,
    saveOnUnmount = true,
    onSaveSuccess,
    onSaveError,
    createVersion = false,
  } = options;

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [historyId, setHistoryId] = useState<string | null>(null);
  const managerRef = useRef(getAutoSaveManager());
  const scriptRef = useRef(script);
  const chatMessagesRef = useRef(chatMessages);
  const historyIdRef = useRef(historyId);

  // 保持 ref 同步
  useEffect(() => {
    scriptRef.current = script;
  }, [script]);

  useEffect(() => {
    chatMessagesRef.current = chatMessages;
  }, [chatMessages]);

  useEffect(() => {
    historyIdRef.current = historyId;
  }, [historyId]);

  // 订阅保存状态
  useEffect(() => {
    const unsubscribe = managerRef.current.subscribe((status, result) => {
      setSaveStatus(status);

      if (status === 'saved' && result?.success && result.historyId) {
        setHistoryId(result.historyId);
        sessionStorage.setItem('currentHistoryId', result.historyId);
        onSaveSuccess?.(result);
      }

      if (status === 'error' && result?.error) {
        onSaveError?.(result.error);
      }
    });

    return unsubscribe;
  }, [onSaveSuccess, onSaveError]);

  // 保存函数
  const save = useCallback((saveOptions?: SaveOptions) => {
    const currentScript = scriptRef.current;
    if (!currentScript) return;

    managerRef.current.save(
      {
        id: historyIdRef.current || undefined,
        title: currentScript.title,
        theme: currentScript.theme,
        script: currentScript,
        chatMessages: chatMessagesRef.current,
      },
      {
        debounceMs,
        createVersion,
        ...saveOptions,
      }
    );
  }, [debounceMs, createVersion]);

  // 强制保存（立即保存）
  const flush = useCallback(async () => {
    const currentScript = scriptRef.current;
    if (!currentScript) return;

    await managerRef.current.flush();
  }, []);

  // 用于 beforeunload 事件的状态 ref
  const saveStatusRef = useRef(saveStatus);

  // 保持 saveStatusRef 同步
  useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  // 页面关闭确认：如果有未保存的内容，提示用户
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const status = saveStatusRef.current;
      if (status === 'pending' || status === 'saving' || status === 'error') {
        // 标准做法：设置 returnValue 会触发浏览器确认对话框
        e.preventDefault();
        e.returnValue = '有未保存的内容，确定要离开吗？';
        return e.returnValue;
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // 组件卸载时保存
  useEffect(() => {
    return () => {
      if (saveOnUnmount && scriptRef.current) {
        // 使用 navigator.sendBeacon 或同步请求
        // 由于 flush 是异步的，这里用 immediate 模式触发一次
        managerRef.current.save(
          {
            id: historyIdRef.current || undefined,
            title: scriptRef.current.title,
            theme: scriptRef.current.theme,
            script: scriptRef.current,
            chatMessages: chatMessagesRef.current,
          },
          { immediate: true }
        );
      }
    };
  }, [saveOnUnmount]);

  return {
    saveStatus,
    save,
    flush,
    historyId,
    setHistoryId,
  };
}

/**
 * 检查是否有未保存的内容
 */
export function hasUnsavedChanges(status: SaveStatus): boolean {
  return status === 'pending' || status === 'saving' || status === 'error';
}

/**
 * 保存状态指示器组件 Props
 */
interface SaveStatusIndicatorProps {
  status: SaveStatus;
  className?: string;
}

/**
 * 保存状态文字映射
 */
export const SAVE_STATUS_TEXT: Record<SaveStatus, string> = {
  idle: '未编辑',
  pending: '待保存',
  saving: '保存中...',
  saved: '已同步',
  error: '保存失败',
};

/**
 * 保存状态颜色映射 - 适配页面风格
 */
export const SAVE_STATUS_COLOR: Record<SaveStatus, string> = {
  idle: 'text-gray-400',
  pending: 'text-amber-600',
  saving: 'text-blue-500',
  saved: 'text-gray-700 dark:text-gray-300',
  error: 'text-red-500',
};
