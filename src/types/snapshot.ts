import { VideoScript } from './video';

/**
 * 版本快照
 * 用于版本回退功能
 */
export interface Snapshot {
  id: string;
  historyId: string;
  script: VideoScript;
  description?: string;
  createdAt: string;
}

/**
 * 创建快照请求
 */
export interface CreateSnapshotRequest {
  historyId: string;
  script: VideoScript;
  description?: string;
}

/**
 * 快照列表响应
 */
export interface SnapshotListResponse {
  snapshots: Snapshot[];
  total: number;
}

/**
 * 快照单条响应
 */
export interface SnapshotResponse {
  snapshot: Snapshot;
}

/**
 * 快照错误响应
 */
export interface SnapshotErrorResponse {
  error: string;
}
