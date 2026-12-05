export function countNewTopics(firstSeenAt: readonly number[], since: number): number {
  return firstSeenAt.filter((at) => at >= since).length
}
