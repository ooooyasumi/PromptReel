/**
 * 自动保存管理器
 * 
 * 功能：
 * 1. 防抖保存 - 避免频繁请求
 * 2. 版本快照 - 为版本回退做铺垫
 * 3. 状态追踪 - 实时反馈保存状态
 * 4. 错误重试 - 网络异常自动重试
 * 5. 离线队列 - 断网时缓存待保存数据
 */

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'pending';

export interface SaveOptions {
  /** 防抖延迟时间（毫秒），默认 1000ms */
  debounceMs?: number;
  /** 是否创建版本快照，默认 false */
  createSnapshot?: boolean;
  /** 是否创建版本记录（增量存储），默认 false */
  createVersion?: boolean;
  /** 快照描述 */
  snapshotDescription?: string;
  /** 最大重试次数，默认 3 */
  maxRetries?: number;
  /** 是否强制立即保存（跳过防抖），默认 false */
  immediate?: boolean;
}

/** 内部使用的完整选项类型 */
interface InternalSaveOptions {
  debounceMs: number;
  createSnapshot: boolean;
  createVersion: boolean;
  snapshotDescription?: string;
  maxRetries: number;
  immediate: boolean;
}

export interface Snapshot {
  id: string;
  historyId: string;
  script: any;
  description?: string;
  createdAt: string;
}

export interface SaveResult {
  success: boolean;
  historyId?: string;
  snapshotId?: string;
  error?: string;
}

export type SaveStatusListener = (status: SaveStatus, result?: SaveResult) => void;

interface PendingSave {
  data: SaveData;
  options: InternalSaveOptions;
  retryCount: number;
}

interface SaveData {
  id?: string;
  title: string;
  theme: string;
  script: any;
  chatMessages?: any[];
}

class AutoSaveManager {
  private debounceTimer: NodeJS.Timeout | null = null;
  private pendingSave: PendingSave | null = null;
  private status: SaveStatus = 'idle';
  private listeners: Set<SaveStatusListener> = new Set();
  private isOnline: boolean = true;

  // 默认配置
  private readonly defaultOptions: InternalSaveOptions = {
    debounceMs: 1000,
    createSnapshot: false,
    createVersion: false,
    maxRetries: 3,
    immediate: false,
  };

  constructor() {
    // 监听网络状态
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
      this.isOnline = navigator.onLine;
    }
  }

  /**
   * 合并用户选项与默认选项
   */
  private mergeOptions(options: SaveOptions): InternalSaveOptions {
    return {
      debounceMs: options.debounceMs ?? this.defaultOptions.debounceMs,
      createSnapshot: options.createSnapshot ?? this.defaultOptions.createSnapshot,
      createVersion: options.createVersion ?? this.defaultOptions.createVersion,
      snapshotDescription: options.snapshotDescription,
      maxRetries: options.maxRetries ?? this.defaultOptions.maxRetries,
      immediate: options.immediate ?? this.defaultOptions.immediate,
    };
  }

  /**
   * 保存脚本（自动防抖）
   */
  save(data: SaveData, options: SaveOptions = {}): void {
    const opts = this.mergeOptions(options);

    // 如果立即保存，跳过防抖
    if (opts.immediate) {
      this.executeSave(data, opts);
      return;
    }

    // 清除之前的定时器
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    // 设置新的防抖定时器
    this.pendingSave = { data, options: opts, retryCount: 0 };
    this.updateStatus('pending');

    this.debounceTimer = setTimeout(() => {
      this.executeSave(data, opts);
    }, opts.debounceMs);
  }

  /**
   * 强制立即保存所有待保存的数据
   */
  async flush(): Promise<void> {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    if (this.pendingSave) {
      const { data, options } = this.pendingSave;
      await this.executeSave(data, options);
    }
  }

  /**
   * 获取当前保存状态
   */
  getStatus(): SaveStatus {
    return this.status;
  }

  /**
   * 监听保存状态变化
   */
  subscribe(listener: SaveStatusListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * 执行保存操作
   */
  private async executeSave(data: SaveData, options: InternalSaveOptions): Promise<SaveResult> {
    try {
      this.updateStatus('saving');

      // 检查网络状态
      if (!this.isOnline) {
        console.log('[AutoSave] 离线状态，保存请求已排队');
        this.pendingSave = { data, options, retryCount: 0 };
        this.updateStatus('pending');
        return { success: false, error: '离线状态' };
      }

      // 调用保存 API
      const response = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: data.id,
          title: data.title,
          theme: data.theme,
          script: data.script,
          chatMessages: data.chatMessages,
        }),
      });

      if (!response.ok) {
        throw new Error(`保存失败: ${response.status}`);
      }

      const result = await response.json();
      const historyId = result.record.id;

      // 如果需要创建快照
      let snapshotId: string | undefined;
      if (options.createSnapshot && historyId) {
        try {
          const snapshotResponse = await fetch('/api/snapshots', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              historyId,
              script: data.script,
              description: options.snapshotDescription,
            }),
          });

          if (snapshotResponse.ok) {
            const snapshotResult = await snapshotResponse.json();
            snapshotId = snapshotResult.snapshot?.id;
          }
        } catch (snapshotError) {
          console.error('[AutoSave] 创建快照失败:', snapshotError);
          // 快照失败不影响主保存流程
        }
      }

      // 如果需要创建版本（增量存储）
      if (options.createVersion && historyId) {
        try {
          await fetch('/api/versions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              historyId,
              script: data.script,
              chatMessages: data.chatMessages,
              changeSummary: options.snapshotDescription || '用户保存',
            }),
          });
        } catch (versionError) {
          console.error('[AutoSave] 创建版本失败:', versionError);
          // 版本创建失败不影响主保存流程
        }
      }

      this.updateStatus('saved', { success: true, historyId, snapshotId });
      this.pendingSave = null;

      // 保持已同步状态，不清除

      return { success: true, historyId, snapshotId };
    } catch (error) {
      console.error('[AutoSave] 保存失败:', error);

      // 检查是否需要重试
      if (this.pendingSave && this.pendingSave.retryCount < options.maxRetries) {
        this.pendingSave.retryCount++;
        console.log(`[AutoSave] 准备重试 (${this.pendingSave.retryCount}/${options.maxRetries})`);
        
        // 指数退避重试
        const delay = Math.min(1000 * Math.pow(2, this.pendingSave.retryCount), 10000);
        setTimeout(() => {
          if (this.pendingSave) {
            this.executeSave(this.pendingSave.data, this.pendingSave.options);
          }
        }, delay);
        
        return { success: false, error: '正在重试...' };
      }

      this.updateStatus('error', { success: false, error: String(error) });

      // 自动清除错误状态
      setTimeout(() => {
        if (this.status === 'error') {
          this.updateStatus('idle');
        }
      }, 3000);

      return { success: false, error: String(error) };
    }
  }

  /**
   * 更新状态并通知监听器
   */
  private updateStatus(status: SaveStatus, result?: SaveResult): void {
    this.status = status;
    this.listeners.forEach(listener => {
      try {
        listener(status, result);
      } catch (e) {
        console.error('[AutoSave] 监听器错误:', e);
      }
    });
  }

  /**
   * 处理网络恢复
   */
  private handleOnline = (): void => {
    console.log('[AutoSave] 网络已恢复');
    this.isOnline = true;

    // 如果有待保存的数据，立即保存
    if (this.pendingSave) {
      this.executeSave(this.pendingSave.data, this.pendingSave.options);
    }
  };

  /**
   * 处理网络断开
   */
  private handleOffline = (): void => {
    console.log('[AutoSave] 网络已断开');
    this.isOnline = false;
  };

  /**
   * 清理资源
   */
  destroy(): void {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }
    
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
    
    this.listeners.clear();
  }
}

// 单例模式
let autoSaveManagerInstance: AutoSaveManager | null = null;

export function getAutoSaveManager(): AutoSaveManager {
  if (!autoSaveManagerInstance) {
    autoSaveManagerInstance = new AutoSaveManager();
  }
  return autoSaveManagerInstance;
}

export { AutoSaveManager };
