export function nextListIndex(current: number, total: number, step: number): number {
  if (total <= 0) return -1
  if (current < 0) return step >= 0 ? 0 : total - 1
  return (current + step + total) % total
}

export function scrollStorageKey(pathname: string): string {
  return 'hotlens.boardScroll:' + pathname
}
