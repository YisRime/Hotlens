export interface GoldPair {
  readonly a: string
  readonly b: string

  readonly same: boolean
}

export function reviewPairs(titles: readonly string[]): { a: string; b: string }[] {
  const unique = [...new Set(titles.map((title) => title.trim()).filter((title) => title !== ''))]
  const pairs: { a: string; b: string }[] = []

  for (let i = 0; i < unique.length; i += 1) {
    for (let j = i + 1; j < unique.length; j += 1) {
      const a = unique[i]
      const b = unique[j]
      if (a === undefined || b === undefined) continue
      pairs.push({ a, b })
    }
  }

  return pairs
}

export function formatGoldLine(pair: GoldPair): string {
  return JSON.stringify({ a: pair.a, b: pair.b, same: pair.same })
}

export function parseGoldLine(line: string): GoldPair | undefined {
  const trimmed = line.trim()
  if (trimmed === '') return undefined

  try {
    const raw: unknown = JSON.parse(trimmed)
    if (typeof raw !== 'object' || raw === null) return undefined
    const record = raw as Record<string, unknown>
    if (typeof record['a'] !== 'string' || typeof record['b'] !== 'string') return undefined
    if (typeof record['same'] !== 'boolean') return undefined
    return { a: record['a'], b: record['b'], same: record['same'] }
  } catch {
    return undefined
  }
}

function pairKey(a: string, b: string): string {
  return a <= b ? a + '\u0000' + b : b + '\u0000' + a
}

export function newGoldPairs(
  existing: readonly GoldPair[],
  incoming: readonly GoldPair[],
): GoldPair[] {
  const seen = new Set<string>()
  for (const pair of existing) {
    seen.add(pairKey(pair.a, pair.b))
  }

  const fresh: GoldPair[] = []
  for (const pair of incoming) {
    const key = pairKey(pair.a, pair.b)
    if (seen.has(key)) continue
    seen.add(key)
    fresh.push(pair)
  }

  return fresh
}
