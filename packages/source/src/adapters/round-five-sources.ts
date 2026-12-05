import type { SourceAdapter } from '../types'
import { createFeedAdapter } from './feed-sources'

export const juejinFeedAdapter: SourceAdapter = createFeedAdapter('juejin-feed')

export const poJieFeedAdapter: SourceAdapter = createFeedAdapter('52pojie-feed')

export const chongbuluoFeedAdapter: SourceAdapter = createFeedAdapter('chongbuluo-feed')

export const freebufFeedAdapter: SourceAdapter = createFeedAdapter('freebuf-feed')

export const techmemeFeedAdapter: SourceAdapter = createFeedAdapter('techmeme-feed')

export const aihotFeedAdapter: SourceAdapter = createFeedAdapter('aihot-feed')
