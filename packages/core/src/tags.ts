export interface TagCount {
  readonly tag: string
  readonly count: number
}

export function countTags(tagsPerItem: readonly (readonly string[])[]): TagCount[] {
  const counts = new Map<string, number>()
  for (const tags of tagsPerItem) {
    const seen = new Set<string>()
    for (const tag of tags) {
      const trimmed = tag.trim()
      if (trimmed === '' || seen.has(trimmed)) continue
      seen.add(trimmed)
      counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1)
    }
  }

  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}
