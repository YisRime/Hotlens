import type { SourceAdapter } from '../types'
import { createFeedAdapter } from './feed-sources'

export const sciencedailyFeedAdapter: SourceAdapter = createFeedAdapter('sciencedaily-feed')

export const nasaFeedAdapter: SourceAdapter = createFeedAdapter('nasa-feed')

export const spacecomFeedAdapter: SourceAdapter = createFeedAdapter('spacecom-feed')

export const thenewstackFeedAdapter: SourceAdapter = createFeedAdapter('thenewstack-feed')

export const cssTricksFeedAdapter: SourceAdapter = createFeedAdapter('css-tricks-feed')

export const awsFeedAdapter: SourceAdapter = createFeedAdapter('aws-feed')

export const deepmindFeedAdapter: SourceAdapter = createFeedAdapter('deepmind-feed')

export const darkreadingFeedAdapter: SourceAdapter = createFeedAdapter('darkreading-feed')

export const nineTo5MacFeedAdapter: SourceAdapter = createFeedAdapter('9to5mac-feed')

export const gsmarenaFeedAdapter: SourceAdapter = createFeedAdapter('gsmarena-feed')
