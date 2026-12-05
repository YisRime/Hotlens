export interface SourceSignature {
  readonly itemCount: number
  readonly titleRatio: number
  readonly urlRatio: number
  readonly publishedRatio: number
}

export interface SignatureItem {
  readonly title: string
  readonly url: string
  readonly publishedAt?: number | null
}

export type DriftCode =
  | 'empty'
  | 'item_count'
  | 'title_presence'
  | 'url_presence'
  | 'published_presence'

export interface SignatureDrift {
  readonly code: DriftCode
  readonly message: string
}

const COUNT_DROP_RATIO = 0.5

const COUNT_BASELINE_MIN = 10

const RATIO_TOLERANCE = 0.1

const PUBLISHED_BASELINE_MIN = 0.8
const PUBLISHED_CURRENT_MIN = 0.5

export function buildSourceSignature(items: readonly SignatureItem[]): SourceSignature {
  const total = items.length
  if (total === 0) {
    return { itemCount: 0, titleRatio: 0, urlRatio: 0, publishedRatio: 0 }
  }
  let titles = 0
  let urls = 0
  let published = 0
  for (const item of items) {
    if (item.title.trim() !== '') titles += 1
    if (item.url.trim() !== '') urls += 1
    if (item.publishedAt !== null && item.publishedAt !== undefined) published += 1
  }
  return {
    itemCount: total,
    titleRatio: titles / total,
    urlRatio: urls / total,
    publishedRatio: published / total,
  }
}

function percent(value: number): string {
  return (value * 100).toFixed(1) + '%'
}

export function compareSourceSignature(baseline: SourceSignature, current: SourceSignature): SignatureDrift[] {
  const alerts: SignatureDrift[] = []

  if (current.itemCount === 0) {

    return baseline.itemCount > 0
      ? [{ code: 'empty', message: '形状从 ' + String(baseline.itemCount) + ' 条变成 0 条（选择器失效或源停更）' }]
      : []
  }

  if (
    baseline.itemCount >= COUNT_BASELINE_MIN &&
    current.itemCount < baseline.itemCount * COUNT_DROP_RATIO
  ) {
    alerts.push({
      code: 'item_count',
      message:
        '条数从 ' + String(baseline.itemCount) + ' 跌到 ' + String(current.itemCount) +
        '（低于基线 ' + percent(COUNT_DROP_RATIO) + '）',
    })
  }

  if (baseline.titleRatio - current.titleRatio > RATIO_TOLERANCE) {
    alerts.push({
      code: 'title_presence',
      message: '标题覆盖率从 ' + percent(baseline.titleRatio) + ' 降到 ' + percent(current.titleRatio),
    })
  }
  if (baseline.urlRatio - current.urlRatio > RATIO_TOLERANCE) {
    alerts.push({
      code: 'url_presence',
      message: '外链覆盖率从 ' + percent(baseline.urlRatio) + ' 降到 ' + percent(current.urlRatio),
    })
  }
  if (baseline.publishedRatio >= PUBLISHED_BASELINE_MIN && current.publishedRatio < PUBLISHED_CURRENT_MIN) {
    alerts.push({
      code: 'published_presence',
      message:
        '发布时间覆盖率从 ' + percent(baseline.publishedRatio) + ' 降到 ' +
        percent(current.publishedRatio) + '（时间排序会失真）',
    })
  }

  return alerts
}
