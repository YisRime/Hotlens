import { xApiAdapter } from '@hotlens/source'

export interface XSmokeOptions {
  readonly query: string
  readonly limit: number
  readonly json: boolean
}

export function parseXSmokeArgs(args: readonly string[]): XSmokeOptions {
  let query = 'from:OpenAI'
  let limit = 10
  let json = false
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '--json') { json = true; continue }
    if (arg === '--query') {
      const value = args[i + 1]
      if (value === undefined || value === '') throw new Error('--query 需要非空值')
      query = value; i += 1; continue
    }
    if (arg === '--limit') {
      const value = Number(args[i + 1])
      if (!Number.isInteger(value) || value < 10 || value > 100) throw new Error('--limit 需要 10–100 的整数')
      limit = value; i += 1; continue
    }
    throw new Error('未知参数：' + arg)
  }
  return { query, limit, json }
}

export async function runXSmoke(options: XSmokeOptions): Promise<number> {
  if ((process.env.X_BEARER_TOKEN ?? '').trim() === '') {
    const message = 'X smoke 跳过：未配置 X_BEARER_TOKEN（只读官方 API；不登录、不存 cookie）'
    if (options.json) process.stdout.write(JSON.stringify({ skipped: true, reason: message }) + '\n')
    else process.stdout.write(message + '\n')
    return 0
  }
  const result = await xApiAdapter.fetch({
    sourceId: 'x-api',
    url: 'https://x.com',
    config: { query: options.query, item_limit: options.limit },
    userAgent: 'Hotlens/0.1',
    timeoutMs: 15_000,
    now: Math.floor(Date.now() / 1000),
  })
  if (!result.ok) {
    process.stderr.write('X smoke 失败 [' + result.code + '] ' + result.message + '\n')
    return 1
  }
  if (options.json) {
    process.stdout.write(JSON.stringify({ skipped: false, count: result.data.length, items: result.data.map((item) => ({ title: item.title, url: item.url })) }) + '\n')
  } else {
    process.stdout.write('X API smoke：' + String(result.data.length) + ' 条\n')
    for (const item of result.data.slice(0, 5)) process.stdout.write('· ' + item.title + '\n  ' + item.url + '\n')
  }
  return 0
}
