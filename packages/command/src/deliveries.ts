import type { HotlensDatabase } from '@hotlens/database'
import { getDelivery, getDigestById, listDeliveries, recordDelivery } from '@hotlens/database'
import { loadRankingConfig } from './config'

import { pushDigestToChannels, resolvePushChannels } from './digest'

export type DeliveriesAction =
  | { readonly kind: 'list'; readonly status: 'sent' | 'dead' | 'all'; readonly limit: number; readonly json: boolean }
  | { readonly kind: 'replay'; readonly id: number; readonly json: boolean }

export function parseDeliveriesAction(args: readonly string[]): DeliveriesAction | { readonly error: string } {
  let status: 'sent' | 'dead' | 'all' = 'dead'
  let limit = 20
  let json = false
  let replayId: number | undefined
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '--json') json = true
    else if (arg === '--status') {
      const value = args[++i]
      if (value !== 'sent' && value !== 'dead' && value !== 'all') return { error: '--status 只能是 sent / dead / all' }
      status = value
    } else if (arg === '--limit') {
      const value = Number(args[++i])
      if (!Number.isInteger(value) || value < 1) return { error: '--limit 必须是正整数' }
      limit = value
    } else if (arg === '--db' || arg === '--config') {
      i += 1
    } else if (arg === '--replay') {
      const value = Number(args[++i])
      if (!Number.isInteger(value) || value < 1) return { error: '--replay 需要正整数的投递 id' }
      replayId = value
    } else return { error: '未知参数: ' + String(arg) }
  }
  return replayId === undefined
    ? { kind: 'list', status, limit, json }
    : { kind: 'replay', id: replayId, json }
}

export async function runDeliveries(
  database: HotlensDatabase,
  action: DeliveriesAction,
  configPath?: string,
): Promise<number> {
  if (action.kind === 'list') {
    const rows = listDeliveries(database, action.status, action.limit)
    if (action.json) {
      process.stdout.write(JSON.stringify(rows, null, 2) + '\n')
      return 0
    }
    if (rows.length === 0) {
      process.stdout.write('没有投递记录（状态：' + action.status + '）\n')
      return 0
    }
    for (const row of rows) {
      process.stdout.write(
        '#' + String(row.id) + ' 日报 ' + String(row.digestId) + ' · ' + row.channel + ' · ' + row.status +
          ' · ' + String(row.attempts) + ' 次' + (row.lastError === null ? '' : ' · ' + row.lastError) + '\n',
      )
    }
    return 0
  }

  const delivery = getDelivery(database, action.id)
  if (delivery === undefined) {
    process.stderr.write('找不到投递记录 #' + String(action.id) + '\n')
    return 1
  }
  const digest = getDigestById(database, delivery.digestId)
  if (digest === undefined) {
    process.stderr.write('找不到日报 #' + String(delivery.digestId) + '\n')
    return 1
  }
  const channels = resolvePushChannels(loadRankingConfig(configPath).config.digest.channels)
  const channel = channels.find((item) => item.name === delivery.channel)
  if (channel === undefined) {
    process.stderr.write('当前配置里没有通道 ' + delivery.channel + '（改配置后再重放）\n')
    return 1
  }
  const [result] = await pushDigestToChannels([channel], digest.markdown)
  if (result === undefined) return 1
  recordDelivery(database, {
    digestId: delivery.digestId,
    channel: delivery.channel,
    url: channel.url,
    status: result.ok ? 'sent' : 'dead',
    attempts: result.attempts ?? 1,
    lastError: result.ok ? null : result.message,
    at: Math.floor(Date.now() / 1000),
  })
  if (action.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n')
  } else {
    process.stdout.write((result.ok ? '重放成功：' : '重放失败：') + result.message + '\n')
  }
  return result.ok ? 0 : 1
}
