import { type HotlensDatabase } from '@hotlens/database'

export interface FreshnessReport {

  readonly lastSuccessAt: number | null

  readonly ageHours: number | null
  readonly stale: boolean

  readonly message: string
}

function describeAge(hours: number): string {
  if (hours < 1) return String(Math.round(hours * 60)) + ' 分钟'
  if (hours < 48) return hours.toFixed(1) + ' 小时'
  return (hours / 24).toFixed(1) + ' 天'
}

export function assessFreshness(
  database: HotlensDatabase,
  options: { now: number; maxAgeHours: number },
): FreshnessReport {

  const row = database.sqlite
    .prepare('SELECT MAX(started_at) AS at FROM runs WHERE item_count > 0')
    .get() as { at: number | null }

  if (row.at === null) {
    return {
      lastSuccessAt: null,
      ageHours: null,
      stale: true,
      message: '从未有一轮抓到过数据，检查源配置或网络。',
    }
  }

  const ageHours = Math.max(0, (options.now - row.at) / 3600)
  const stale = ageHours > options.maxAgeHours

  return {
    lastSuccessAt: row.at,
    ageHours,
    stale,
    message: stale
      ? '最近一次抓到数据是 ' + describeAge(ageHours) + ' 前，超过 ' +
        String(options.maxAgeHours) + ' 小时的阈值。'
      : '数据新鲜：最近一次抓到数据是 ' + describeAge(ageHours) + ' 前。',
  }
}
