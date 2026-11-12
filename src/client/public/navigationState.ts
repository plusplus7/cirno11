export function isActivePath(current: string, target: string): boolean {
  if (target === '/') return current === '/';
  return current.startsWith(target);
}
