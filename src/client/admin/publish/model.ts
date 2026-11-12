export function publishStateLabel(state: string): string {
  const labels: Record<string, string> = {
    idle: '空闲',
    pending: '构建中',
    succeeded: '成功',
    failed: '失败',
  };
  return labels[state] ?? state;
}
