import type { Item, RawItem, Result, SourceKind } from '@hotlens/util'

export type SourceErrorCode =
  | 'timeout'
  | 'network'
  | 'http_error'
  | 'parse_error'
  | 'rate_limit'
  | 'blocked'
  | 'empty'
  | 'internal'

export type FetchOutcome = Result<RawItem[], SourceErrorCode>

export interface FetchContext {

  readonly sourceId: string

  readonly url: string

  readonly config: Record<string, unknown>

  readonly userAgent: string

  readonly timeoutMs: number

  readonly now: number
}

export interface NormalizeContext {

  readonly now: number
  readonly userAgent: string
}

export interface SourceAdapter {
  readonly id: string
  readonly kind: SourceKind

  fetch(ctx: FetchContext): Promise<FetchOutcome>

  normalize(raw: RawItem, ctx: NormalizeContext): Item
}
