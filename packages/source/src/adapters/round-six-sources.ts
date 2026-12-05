import type { SourceAdapter } from '../types'
import { createFeedAdapter } from './feed-sources'

export const tmtpostFeedAdapter: SourceAdapter = createFeedAdapter('tmtpost-feed')

export const mydriversFeedAdapter: SourceAdapter = createFeedAdapter('mydrivers-feed')

export const yystvFeedAdapter: SourceAdapter = createFeedAdapter('yystv-feed')

export const gcoresFeedAdapter: SourceAdapter = createFeedAdapter('gcores-feed')

export const chuappFeedAdapter: SourceAdapter = createFeedAdapter('chuapp-feed')

export const cnblogsFeedAdapter: SourceAdapter = createFeedAdapter('cnblogs-feed')

export const segmentfaultFeedAdapter: SourceAdapter = createFeedAdapter('segmentfault-feed')

export const mitTrFeedAdapter: SourceAdapter = createFeedAdapter('mit-tr-feed')

export const natureFeedAdapter: SourceAdapter = createFeedAdapter('nature-feed')

export const theDecoderFeedAdapter: SourceAdapter = createFeedAdapter('the-decoder-feed')
