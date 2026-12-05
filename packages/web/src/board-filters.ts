export interface FilterableTopic {
  readonly id: string
  readonly firstSeenAt: number
  readonly platforms: readonly { readonly id: string; readonly name: string }[]
}

export function newTopicIds(
  topics: readonly FilterableTopic[],
  previousVisit: number | null,
): ReadonlySet<string> {
  if (previousVisit === null) return new Set()
  return new Set(topics.filter((topic) => topic.firstSeenAt > previousVisit).map((topic) => topic.id))
}

export function platformOptionsFrom(
  topics: readonly FilterableTopic[],
): { id: string; name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>()
  for (const topic of topics) {
    for (const platform of topic.platforms) {
      const entry = counts.get(platform.id) ?? { name: platform.name, count: 0 }
      entry.count += 1
      counts.set(platform.id, entry)
    }
  }
  return [...counts.entries()]
    .map(([id, entry]) => ({ id, name: entry.name, count: entry.count }))
    .sort((left, right) => right.count - left.count)
}

export interface BoardVisibleOptions {
  readonly hideRead: boolean
  readonly readIds: ReadonlySet<string>
  readonly newIds: ReadonlySet<string>
  readonly showNewOnly: boolean

  readonly savedIds: ReadonlyMap<string, unknown>
  readonly onlySaved: boolean
  readonly platformId: string

  readonly rangeHours: number

  readonly openedAt: number | null
}

export function visibleTopics<T extends FilterableTopic>(
  topics: readonly T[],
  options: BoardVisibleOptions,
): T[] {
  let list = options.hideRead
    ? topics.filter((topic) => !options.readIds.has(topic.id))
    : [...topics]
  if (options.rangeHours > 0 && options.openedAt !== null) {
    const since = options.openedAt - options.rangeHours * 3600
    list = list.filter((topic) => topic.firstSeenAt >= since)
  }
  if (options.showNewOnly) {
    list = list.filter((topic) => options.newIds.has(topic.id))
  }
  if (options.onlySaved) {
    list = list.filter((topic) => options.savedIds.has(topic.id))
  }
  if (options.platformId !== '') {
    list = list.filter((topic) =>
      topic.platforms.some((platform) => platform.id === options.platformId),
    )
  }
  return list
}

export function emptyBoardMessage(
  topics: readonly FilterableTopic[],
  options: BoardVisibleOptions,

  totalAny?: number,
): string {
  if (topics.length === 0) {

    if (totalAny !== undefined && totalAny > 0) {
      return (
        '看板上没有活跃话题。库里共 ' +
        String(totalAny) +
        ' 个话题，都已退场——去「已退场」页仍可回看。'
      )
    }
    return '还没有话题。跑一次 `hotlens run` 就有了。'
  }

  const revivesWith = (override: Partial<BoardVisibleOptions>): boolean =>
    visibleTopics(topics, { ...options, ...override }).length > 0

  if (options.onlySaved && revivesWith({ onlySaved: false })) {
    return '收藏里的话题都不在当前列表里——它们可能已经退场了。'
  }
  if (options.showNewOnly && revivesWith({ showNewOnly: false })) {
    return '上次访问之后没有新话题。取消勾选「只看新的」可以看到全部。'
  }
  if (options.rangeHours > 0 && revivesWith({ rangeHours: 0 })) {
    return '这个首发窗口内没有话题——窗口以打开页面的时刻为准，放宽或取消试试。'
  }
  if (options.hideRead && revivesWith({ hideRead: false })) {
    return '所有话题都标记为已读了。取消勾选「隐藏已读」可以再看一遍。'
  }
  if (options.platformId !== '' && revivesWith({ platformId: '' })) {
    return '这个平台没有参与当前列表的话题。'
  }
  return '几个筛选叠在一起后没有剩下话题，试试逐个放宽。'
}
