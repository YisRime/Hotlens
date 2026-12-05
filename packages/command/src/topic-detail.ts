import { buildTopicTimeline, countTags, explainCluster, findRelatedTopics, utcDayKeyOf } from '@hotlens/core'
import {
  getTopicWithItems,
  listBoardTopics,
  listDigestsForTopic,
  listSources,
  type HotlensDatabase,
} from '@hotlens/database'
import { err, ok, parseScoreBreakdown, type Result } from '@hotlens/util'

import { printJson } from './output'

export function runTopicDetail(
  database: HotlensDatabase,
  options: { id: string; json: boolean },
): Result<number, 'not_found'> {
  const detail = getTopicWithItems(database, options.id)
  if (detail === undefined) {
    return err('not_found', '话题不存在: ' + options.id)
  }

  const { topic, items } = detail
  const sourceNameById = new Map(
    listSources(database).map((source) => [source.id, source.name] as const),
  )
  const nameOf = (sourceId: string): string => sourceNameById.get(sourceId) ?? sourceId

  const firstTimeBySource = new Map<string, number>()
  for (const item of items) {
    const at = item.publishedAt ?? topic.firstSeenAt
    const known = firstTimeBySource.get(item.sourceId)
    if (known === undefined || at < known) {
      firstTimeBySource.set(item.sourceId, at)
    }
  }
  const spread = [...firstTimeBySource.entries()].sort((left, right) => left[1] - right[1])
  const timeline = buildTopicTimeline(
    items.map((item) => ({
      id: item.id,
      title: item.title,
      sourceId: item.sourceId,
      publishedAt: item.publishedAt ?? null,
    })),
    topic.firstSeenAt,
  )

  const day = utcDayKeyOf(topic.firstSeenAt)
  const sameDay = listBoardTopics(database, { day, limit: 200, status: 'any' })
    .filter((candidate) => candidate.id !== topic.id)
    .map((candidate) => ({ id: candidate.id, title: candidate.canonicalTitle, status: candidate.status }))

  const related = findRelatedTopics(
    { id: topic.id, title: topic.canonicalTitle },
    listBoardTopics(database, { limit: 200, status: 'any' }).map((candidate) => ({
      id: candidate.id,
      title: candidate.canonicalTitle,
      score: candidate.score,
    })),
    { limit: 5 },
  )

  const digests = listDigestsForTopic(database, topic.id, 5)

  const breakdown = parseScoreBreakdown(topic.scoreBreakdown)
  const explanation = explainCluster(items.map((item) => item.title))

  const topicTags = countTags(items.map((item) => item.tags))

  if (options.json) {
    printJson({
      id: topic.id,
      title: topic.canonicalTitle,
      status: topic.status,
      platformCount: topic.platformCount,
      heat: topic.heat,
      score: topic.score,
      firstSeenAt: topic.firstSeenAt,
      day,
      items: items.length,
      breakdown,
      sharedEntities: explanation.sharedEntities,
      tags: topicTags,
      spread: spread.map(([sourceId, at]) => ({ sourceId, at })),
      sameDay,
      related: related.map((item) => ({ id: item.id, title: item.title })),
      digests: digests.map((digest) => digest.id),

      itemRows: items.map((item) => ({
        id: item.id,
        title: item.title,
        url: item.url,
        sourceId: item.sourceId,
        publishedAt: item.publishedAt,
      })),
    })
    return ok(0)
  }

  const lines: string[] = [
    (topic.status === 'faded' ? '[已退场] ' : '') + topic.canonicalTitle,
    String(topic.platformCount) +
      ' 个平台 · 归一化热度 ' +
      topic.heat.toFixed(1) +
      ' · score ' +
      topic.score.toFixed(2) +
      ' · 首发日 ' +
      day,
  ]
  if (breakdown !== null) {
    lines.push(
      '分数拆解 热度分项 ' +
        breakdown.heat.toFixed(2) +
        '（归一化 ' +
        breakdown.heatNorm.toFixed(2) +
        '）' +
        ' · 新鲜度 ' +
        breakdown.freshness.toFixed(2) +
        ' · 来源权重 ' +
        breakdown.sourceWeight.toFixed(2) +
        ' · 个人 ' +
        breakdown.personal.toFixed(2) +
        (breakdown.penalty > 0 ? ' · 扣分 ' + breakdown.penalty.toFixed(2) : '') +
        (breakdown.matchedFilters.length === 0 ? '' : ' · 命中规则 ' + breakdown.matchedFilters.join('、')),
    )
    if (breakdown.weights !== null) {
      const w = breakdown.weights
      lines.push(
        '加权贡献 热度分项 ' +
          w.heat.toFixed(2) +
          '×' +
          breakdown.heat.toFixed(2) +
          '=' +
          (w.heat * breakdown.heat).toFixed(2) +
          ' · 新鲜度 ' +
          w.freshness.toFixed(2) +
          '×' +
          breakdown.freshness.toFixed(2) +
          '=' +
          (w.freshness * breakdown.freshness).toFixed(2) +
          ' · 个人 ' +
          w.personal.toFixed(2) +
          '×' +
          breakdown.personal.toFixed(2) +
          '=' +
          (w.personal * breakdown.personal).toFixed(2) +
          ' · 源权重 ' +
          w.sourceWeight.toFixed(2) +
          '×' +
          breakdown.sourceWeight.toFixed(2) +
          '=' +
          (w.sourceWeight * breakdown.sourceWeight).toFixed(2),
      )
    }
  }
  if (explanation.sharedEntities.length > 0) {
    lines.push(
      '合并依据 ' +
        explanation.sharedEntities.join('、') +
        '（' +
        String(explanation.considered) +
        ' 条原文的共同片段）',
    )
  }
  lines.push('')

  if (topicTags.length > 0) {
    lines.push('相关标签（' + String(topicTags.length) + '）')
    lines.push('  ' + topicTags.map((entry) => entry.tag + ' ×' + String(entry.count)).join(' · '))
    lines.push('')
  }

  if (spread.length > 0) {
    lines.push('传播顺序（' + String(spread.length) + ' 个平台）')
    const start = spread[0]?.[1] ?? topic.firstSeenAt
    for (const [sourceId, at] of spread) {
      const minutes = Math.round((at - start) / 60)
      const delta = minutes <= 0 ? '最早' : '+' + String(minutes) + ' 分'
      lines.push('  ' + nameOf(sourceId) + '  ' + delta)
    }
    lines.push('')
  }

  if (timeline.entries.length > 0) {
    lines.push('事件脉络（' + String(timeline.entries.length) + ' 条原文 / ' + String(timeline.sourceCount) + ' 个平台）')
    for (const entry of timeline.entries) {
      const delta = entry.deltaSeconds <= 0 ? '最早' : '+' + String(Math.round(entry.deltaSeconds / 60)) + ' 分'
      const flags = (entry.sameDayAsPrevious ? ' [同日]' : '') + (entry.titleChanged ? ' [标题有变化]' : '')
      lines.push('  ' + delta + '  ' + nameOf(entry.sourceId) + '  ' + entry.title + flags)
    }
    lines.push('')
  }

  if (sameDay.length > 0) {

    const SAME_DAY_SHOWN = 6
    lines.push('同一天首发（' + String(sameDay.length) + '）')
    for (const candidate of sameDay.slice(0, SAME_DAY_SHOWN)) {
      lines.push('  · ' + candidate.title + (candidate.status === 'faded' ? '（已退场）' : ''))
    }
    if (sameDay.length > SAME_DAY_SHOWN) {
      lines.push(
        '  …另有 ' +
          String(sameDay.length - SAME_DAY_SHOWN) +
          ' 个（这一天全部话题：hotlens days --json 里的 ' +
          day +
          '，或网页 /days/' +
          day +
          '）',
      )
    }
    lines.push('')
  }

  if (related.length > 0) {
    lines.push('相关话题（' + String(related.length) + '）')
    for (const item of related) {
      lines.push('  · ' + item.title)
    }
    lines.push('')
  }

  if (digests.length > 0) {
    lines.push('出现在日报里（最近 ' + String(digests.length) + ' 期）')
    lines.push('  #' + digests.map((digest) => String(digest.id)).join(' #'))
    lines.push('')
  }

  lines.push('各平台条目（' + String(items.length) + '）')
  for (const item of items) {
    const when = item.publishedAt === null ? '时间未知' : utcDayKeyOf(item.publishedAt)
    lines.push('  · [' + nameOf(item.sourceId) + '] ' + item.title)
    lines.push('    ' + item.url + '  ' + when)
  }

  process.stdout.write(lines.join('\n').replace(/\n+$/, '\n'))
  return ok(0)
}
