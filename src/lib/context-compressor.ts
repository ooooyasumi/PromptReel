/**
 * 上下文压缩器
 *
 * 当对话消息超过 token 阈值时，自动压缩早期消息为摘要。
 * 保留最近的消息完整，旧消息用 LLM 生成摘要后注入 system prompt。
 */

import { createLLMClient } from '@/lib/llm';
import {
  getSessionById, updateSession,
  getRecentMessages,
} from '@/storage/database/client';

const DEFAULT_TOKEN_THRESHOLD = 8000;  // 超过此 token 数时触发压缩
const KEEP_RECENT = 20;               // 保留最近 N 条消息不压缩

/** 粗略估算 token 数（按字符数 / 2，中文约 1 char = 1 token，英文约 4 chars = 1 token） */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  // 简单估算：中文字符 ~1 token，英文单词 ~1.3 token，平均取字符数 / 2.5
  return Math.ceil(text.length / 2.5);
}

export interface CompressionResult {
  summary: string;                   // 压缩后的摘要
  summarizedCount: number;          // 被压缩的消息数
  keptCount: number;                // 保留的消息数
}

/**
 * 压缩 session 的早期消息，返回摘要
 */
export async function compressSessionContext(
  sessionId: string,
  options: {
    tokenThreshold?: number;
    keepRecent?: number;
  } = {},
): Promise<CompressionResult | null> {
  const { tokenThreshold = DEFAULT_TOKEN_THRESHOLD, keepRecent = KEEP_RECENT } = options;

  const session = getSessionById(sessionId);
  if (!session) return null;

  const allMessages = getRecentMessages(sessionId, 200);

  // 估算总 token
  let totalTokens = 0;
  for (const msg of allMessages) {
    totalTokens += estimateTokens(msg.content) + (msg.thinking ? estimateTokens(msg.thinking) : 0);
  }

  if (totalTokens < tokenThreshold) {
    return null; // 不需要压缩
  }

  // 保留最近 N 条
  const recentMessages = allMessages.slice(-keepRecent);
  const oldMessages = allMessages.slice(0, allMessages.length - keepRecent);

  if (oldMessages.length === 0) return null;

  // 如果已有摘要，合并旧摘要
  let existingSummary = session.summary || '';

  // 构建压缩 prompt
  const oldContext = oldMessages.map(m => {
    const role = m.role === 'user' ? '用户' : '助手';
    let text = `${role}: ${m.content.substring(0, 200)}`;
    if (m.tool_calls) {
      try {
        const calls = JSON.parse(m.tool_calls);
        text += ` [使用了工具: ${calls.map((c: any) => c.toolName).join(', ')}]`;
      } catch {}
    }
    return text;
  }).join('\n');

  const compressPrompt = `你是一个对话摘要专家。请将以下对话历史压缩为简洁的摘要（不超过 300 字）。

${existingSummary ? `之前的摘要:\n${existingSummary}\n\n` : ''}
最近的对话:\n${oldContext}

请用一段文字概括：
1. 用户创建/修改了什么脚本
2. 重要的修改和决策
3. 用户的偏好和风格要求
4. 关键的对话转折点

摘要（不超过 300 字）:`;

  const llmClient = createLLMClient();
  const resp = await llmClient.invoke([
    { role: 'system', content: '你是一个专业的对话摘要专家。请简洁准确地总结对话历史。' },
    { role: 'user', content: compressPrompt },
  ], { temperature: 0.1, max_tokens: 500 });

  const newSummary = resp.content.trim().substring(0, 600);

  // 合并摘要
  const combinedSummary = existingSummary
    ? `${existingSummary}\n\n---\n\n${newSummary}`
    : newSummary;

  // 更新 session
  const summarizedIds = oldMessages.map(m => m.id);
  const existingIds: string[] = (() => {
    try { return JSON.parse(session.summarized_message_ids || '[]'); } catch { return []; }
  })();
  const allSummarizedIds = [...existingIds, ...summarizedIds];

  updateSession(sessionId, {
    summary: combinedSummary,
    summarized_message_ids: JSON.stringify(allSummarizedIds),
  });

  return {
    summary: combinedSummary,
    summarizedCount: oldMessages.length,
    keptCount: recentMessages.length,
  };
}

/**
 * 获取 session 的上下文摘要（用于注入 system prompt）
 */
export function getContextSummary(sessionId: string): string {
  const session = getSessionById(sessionId);
  if (!session?.summary) return '';
  return session.summary;
}
