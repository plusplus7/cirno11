export function isMobileCarriage(
  userAgent: string,
  width: number,
  coarsePointer: boolean,
): boolean {
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
    (width < 900 && coarsePointer)
  );
}
