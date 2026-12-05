export interface CsvItemRow {
  readonly id: string
  readonly sourceId: string
  readonly sourceName: string
  readonly title: string
  readonly url: string
  readonly publishedAt: number | null
  readonly fetchedAt: number
  readonly topicId: string | null
}

export const ITEMS_CSV_HEADER =
  'id,sourceId,sourceName,title,url,publishedAt,fetchedAt,topicId'

export function toCsvLine(values: readonly (string | number | null)[]): string {
  return values
    .map((value) => {
      if (value === null) return ''
      const text =
        typeof value === 'string' && /^[=+\-@\t]/.test(value) ? "'" + value : String(value)
      return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text
    })
    .join(',')
}

export interface CsvTopicRow {
  readonly id: string
  readonly canonicalTitle: string
  readonly canonicalUrl: string
  readonly heat: number
  readonly platformCount: number
  readonly score: number
  readonly status: string
  readonly firstSeenAt: number
  readonly lastSeenAt: number
}

export const TOPICS_CSV_HEADER =
  'id,title,url,heat,platformCount,score,status,firstSeenAt,lastSeenAt'

export function topicsToCsv(topics: readonly CsvTopicRow[]): string {
  const lines: string[] = [TOPICS_CSV_HEADER]
  for (const topic of topics) {
    lines.push(
      toCsvLine([
        topic.id,
        topic.canonicalTitle,
        topic.canonicalUrl,
        topic.heat,
        topic.platformCount,
        topic.score,
        topic.status,
        topic.firstSeenAt,
        topic.lastSeenAt,
      ]),
    )
  }
  return lines.join('\n') + '\n'
}

export interface CsvSourceRow {
  readonly id: string
  readonly name: string
  readonly kind: string
  readonly url: string
  readonly category: string
  readonly weight: number
  readonly intervalMin: number
  readonly enabled: number
  readonly itemCount: number
}

export const SOURCES_CSV_HEADER =
  'id,name,kind,url,category,weight,intervalMin,enabled,itemCount'

export function sourcesToCsv(sources: readonly CsvSourceRow[]): string {
  const lines: string[] = [SOURCES_CSV_HEADER]
  for (const source of sources) {
    lines.push(
      toCsvLine([
        source.id,
        source.name,
        source.kind,
        source.url,
        source.category,
        source.weight,
        source.intervalMin,
        source.enabled,
        source.itemCount,
      ]),
    )
  }
  return lines.join('\n') + '\n'
}

export const TAGS_CSV_HEADER = 'tag,count'

export function tagsToCsv(tags: readonly { readonly tag: string; readonly count: number }[]): string {
  const lines: string[] = [TAGS_CSV_HEADER]
  for (const entry of tags) {
    lines.push(toCsvLine([entry.tag, entry.count]))
  }
  return lines.join('\n') + '\n'
}

export interface CsvRunRow {
  readonly id: number
  readonly trigger: string
  readonly startedAt: number

  readonly finishedAt: number | null
  readonly status: string
  readonly itemCount: number
  readonly topicCount: number
}

export const RUNS_CSV_HEADER = 'id,trigger,startedAt,finishedAt,status,itemCount,topicCount'

export function runsToCsv(runs: readonly CsvRunRow[]): string {
  const lines: string[] = [RUNS_CSV_HEADER]
  for (const run of runs) {
    lines.push(
      toCsvLine([
        run.id,
        run.trigger,
        run.startedAt,
        run.finishedAt ?? '',
        run.status,
        run.itemCount,
        run.topicCount,
      ]),
    )
  }
  return lines.join('\n') + '\n'
}

export interface CsvDigestRow {
  readonly id: number
  readonly window: string
  readonly startedAt: number
  readonly endedAt: number

  readonly topicCount: number

  readonly pushedTo: string
  readonly createdAt: number
}

export const DIGESTS_CSV_HEADER = 'id,window,startedAt,endedAt,topicCount,pushedTo,createdAt'

export function digestsToCsv(digests: readonly CsvDigestRow[]): string {
  const lines: string[] = [DIGESTS_CSV_HEADER]
  for (const digest of digests) {
    lines.push(
      toCsvLine([
        digest.id,
        digest.window,
        digest.startedAt,
        digest.endedAt,
        digest.topicCount,
        digest.pushedTo,
        digest.createdAt,
      ]),
    )
  }
  return lines.join('\n') + '\n'
}

export function itemsToCsv(items: readonly CsvItemRow[]): string {
  const lines: string[] = [ITEMS_CSV_HEADER]
  for (const item of items) {
    lines.push(
      toCsvLine([
        item.id,
        item.sourceId,
        item.sourceName,
        item.title,
        item.url,
        item.publishedAt,
        item.fetchedAt,
        item.topicId,
      ]),
    )
  }
  return lines.join('\n') + '\n'
}
