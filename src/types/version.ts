import { VideoScript, ChatMessage } from './video';

/**
 * 版本快照
 * 用于版本控制和回退功能
 */
export interface VersionSnapshot {
  id: string;
  historyId: string;
  versionNumber: number;
  changeSummary: string;        // AI总结的更改内容（10-25字）
  wordCountDiff: number;        // 字数变化（正数为增加，负数为减少）
  sceneCountDiff: number;       // 分镜数量变化
  totalWords: number;           // 当前版本总字数
  totalScenes: number;          // 当前版本总分镜数
  script: VideoScript;          // 脚本快照
  chatMessages: ChatMessage[];  // 对话记录
  isActive: boolean;            // 是否激活（回退后变灰）
  createdAt: string;
}

/**
 * 创建版本请求
 */
export interface CreateVersionRequest {
  historyId: string;
  script: VideoScript;
  chatMessages: ChatMessage[];
  previousSnapshotId?: string;  // 上一个版本的ID，用于计算差异
}

/**
 * 版本列表响应
 */
export interface VersionListResponse {
  versions: VersionSnapshot[];
  total: number;
  currentVersionId: string | null;
  currentVersionNumber: number;
}

/**
 * 版本回退响应
 */
export interface VersionRevertResponse {
  success: boolean;
  snapshot: VersionSnapshot;
  affectedVersions: string[];   // 被影响的版本ID列表（变灰的版本）
}

/**
 * 版本差异信息
 */
export interface VersionDiff {
  wordCountDiff: number;
  sceneCountDiff: number;
  totalWords: number;
  totalScenes: number;
}
