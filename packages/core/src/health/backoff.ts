import { classifySourceFailure, type FailureCategory } from './failure'

export const BACKOFF_CAP_SECONDS = 86_400

const BLOCKED_CAP_SECONDS = 43_200

const DEFAULT_CAP_SECONDS = 21_600

const GROWTH = {
  rate_limit: 4,
  blocked: 2,
  network: 2,
  internal: 2,
  unknown: 2,
  parse: 1,
  empty: 1,
} satisfies Record<FailureCategory, number>

function capSeconds(category: FailureCategory): number {
  if (category === 'rate_limit') return BACKOFF_CAP_SECONDS
  if (category === 'blocked') return BLOCKED_CAP_SECONDS
  return DEFAULT_CAP_SECONDS
}

export interface BackoffInput {

  readonly intervalMinutes: number

  readonly consecutiveFailures: number

  readonly errorCode: string | null

  readonly retryAfterSeconds?: number | null

  readonly jitterSeed?: string
}

export interface BackoffPlan {

  readonly delaySeconds: number

  readonly category: FailureCategory
  readonly growth: number

  readonly capped: boolean

  readonly retryAfterSeconds: number | null

  readonly jitterSeconds: number
}

export function planSourceBackoff(input: BackoffInput): BackoffPlan {
  const minutes = Number.isFinite(input.intervalMinutes) && input.intervalMinutes > 0
    ? Math.trunc(input.intervalMinutes)
    : 1
  const baseSeconds = minutes * 60
  const category = classifySourceFailure(input.errorCode, null).category
  const growth = GROWTH[category]

  if (input.consecutiveFailures <= 0) {
    return {
      delaySeconds: baseSeconds,
      category,
      growth: 1,
      capped: false,
      retryAfterSeconds: null,
      jitterSeconds: 0,
    }
  }

  const cap = capSeconds(category)

  const exponent = Math.min(input.consecutiveFailures - 1, 6)
  const raw = baseSeconds * Math.pow(growth, exponent)
  const retryAfter =
    input.retryAfterSeconds !== undefined &&
    input.retryAfterSeconds !== null &&
    Number.isFinite(input.retryAfterSeconds) &&
    input.retryAfterSeconds >= 0
      ? Math.floor(input.retryAfterSeconds)
      : null

  const baseDelay = Math.min(raw, cap)
  const withRetryAfter = retryAfter === null ? baseDelay : Math.min(Math.max(baseDelay, retryAfter), BACKOFF_CAP_SECONDS)
  const jitter = input.jitterSeed === undefined || input.jitterSeed === '' ? 0 : jitterFromSeed(input.jitterSeed, baseDelay)
  return {
    delaySeconds: Math.min(withRetryAfter + jitter, BACKOFF_CAP_SECONDS),
    category,
    growth,
    capped: raw > cap,
    retryAfterSeconds: retryAfter,
    jitterSeconds: jitter,
  }
}

export function retryAfterSecondsFromMessage(message: string | null): number | null {
  if (message === null) return null
  const match = /retry-after:\s*(\d+)/i.exec(message)
  if (match === null) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

function jitterFromSeed(seed: string, delaySeconds: number): number {
  let hash = 0
  for (const ch of seed) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0
  return Math.floor((delaySeconds * (hash % 101)) / 1000)
}
