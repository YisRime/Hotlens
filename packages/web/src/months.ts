export interface MonthGroup<T> {
  readonly month: string
  readonly items: readonly T[]
}

export function groupByMonth<T>(
  items: readonly T[],
  monthOf: (item: T) => string,
): MonthGroup<T>[] {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const month = monthOf(item)
    const bucket = groups.get(month)
    if (bucket === undefined) groups.set(month, [item])
    else bucket.push(item)
  }
  return [...groups.entries()].map(([month, grouped]) => ({ month, items: grouped }))
}

export function monthKeyOf(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000)
  return String(date.getFullYear()) + '-' + String(date.getMonth() + 1).padStart(2, '0')
}
