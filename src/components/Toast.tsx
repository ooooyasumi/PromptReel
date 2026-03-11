'use client';

import { useEffect, useState, createContext, useContext } from 'react';
import { Check, X, AlertCircle, Info, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastType = 'success' | 'error' | 'info' | 'loading';

export interface ToastProps {
  message: string;
  type?: ToastType;
  duration?: number;
  onClose?: () => void;
}

export function Toast({
  message,
  type = 'info',
  duration = 3000,
  onClose,
}: ToastProps) {
  const [visible, setVisible] = useState(false);
  const [slideOut, setSlideOut] = useState(false);

  useEffect(() => {
    // 进入动画
    setVisible(true);

    // 自动消失
    const timer = setTimeout(() => {
      handleSlideOut();
    }, duration);

    return () => clearTimeout(timer);
  }, [duration]);

  const handleSlideOut = () => {
    setSlideOut(true);
    setTimeout(() => {
      setVisible(false);
      onClose?.();
    }, 300); // 等待退出动画完成
  };

  const getIcon = () => {
    switch (type) {
      case 'success':
        return <Check className="h-5 w-5 text-green-500" />;
      case 'error':
        return <X className="h-5 w-5 text-red-500" />;
      case 'loading':
        return <Loader2 className="h-5 w-5 text-blue-500 animate-spin" />;
      default:
        return <Info className="h-5 w-5 text-blue-500" />;
    }
  };

  const getBgColor = () => {
    switch (type) {
      case 'success':
        return 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800';
      case 'error':
        return 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800';
      case 'loading':
        return 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800';
      default:
        return 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700';
    }
  };

  if (!visible) return null;

  return (
    <div
      className={cn(
        'flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg border',
        'transition-all duration-300 ease-in-out',
        'min-w-[300px] max-w-[400px]',
        getBgColor(),
        slideOut ? '-translate-x-full opacity-0' : 'translate-x-0 opacity-100'
      )}
    >
      {getIcon()}
      <p className="text-sm font-medium text-gray-900 dark:text-gray-100 flex-1">
        {message}
      </p>
      {type !== 'loading' && (
        <button
          onClick={handleSlideOut}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

// Toast 管理器
let toastId = 0;
let toasts: Map<number, React.ReactNode> = new Map();

export function useToast() {
  const [toastList, setToastList] = useState<Map<number, React.ReactNode>>(new Map());

  const addToast = (message: string, type: ToastType = 'info', duration: number = 3000) => {
    const id = toastId++;
    const component = (
      <Toast
        key={id}
        message={message}
        type={type}
        duration={duration}
        onClose={() => removeToast(id)}
      />
    );
    toasts.set(id, component);
    setToastList(new Map(toasts));
  };

  const removeToast = (id: number) => {
    toasts.delete(id);
    setToastList(new Map(toasts));
  };

  const success = (message: string, duration?: number) => addToast(message, 'success', duration);
  const error = (message: string, duration?: number) => addToast(message, 'error', duration);
  const info = (message: string, duration?: number) => addToast(message, 'info', duration);
  const loading = (message: string, duration?: number) => addToast(message, 'loading', duration);

  return {
    toast: addToast,
    success,
    error,
    info,
    loading,
    toasts: Array.from(toastList.values()),
  };
}

// Toast 容器组件
export function ToastContainer({ toasts }: { toasts: React.ReactNode[] }) {
  return (
    <div className="fixed top-4 left-4 z-50 flex flex-col gap-2">
      {toasts.map((toast, index) => (
        <div key={index} className="transition-all duration-300">
          {toast}
        </div>
      ))}
    </div>
  );
}
