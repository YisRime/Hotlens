import type { SourceAdapter } from '../types'
import { createFeedAdapter } from './feed-sources'

export const ifanrAdapter: SourceAdapter = createFeedAdapter('ifanr-feed')

export const qbitaiAdapter: SourceAdapter = createFeedAdapter('qbitai-feed')

export const geekparkAdapter: SourceAdapter = createFeedAdapter('geekpark-feed')

export const leiphoneAdapter: SourceAdapter = createFeedAdapter('leiphone-feed')

export const xueqiuHotAdapter: SourceAdapter = createFeedAdapter('xueqiu-hot')

export const githubBlogAdapter: SourceAdapter = createFeedAdapter('github-blog')

export const rustBlogAdapter: SourceAdapter = createFeedAdapter('rust-blog')

export const kubernetesBlogAdapter: SourceAdapter = createFeedAdapter('kubernetes-blog')

export const phoronixAdapter: SourceAdapter = createFeedAdapter('phoronix')

export const lwnHeadlinesAdapter: SourceAdapter = createFeedAdapter('lwn-headlines')

export const theVergeAdapter: SourceAdapter = createFeedAdapter('theverge')

export const arsTechnicaAdapter: SourceAdapter = createFeedAdapter('arstechnica')

export const theHackerNewsAdapter: SourceAdapter = createFeedAdapter('thehackernews')

export const krebsAdapter: SourceAdapter = createFeedAdapter('krebs')

export const physOrgAdapter: SourceAdapter = createFeedAdapter('phys-org')
