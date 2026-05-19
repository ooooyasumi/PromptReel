/**
 * 格式化时长显示
 * - 小于60秒：显示 "X秒"
 * - 大于等于60秒：显示 "X分X秒"
 */
export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}秒`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  if (remainingSeconds === 0) {
    return `${minutes}分`;
  }
  return `${minutes}分${remainingSeconds}秒`;
}

/**
 * 格式化时长为纯数字（用于某些需要数字的地方）
 */
export function formatDurationMinutes(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}`;
}
