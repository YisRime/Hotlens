import type { SourceAdapter } from '../types'
import { createFeedAdapter } from './feed-sources'

export const nodejsBlogAdapter: SourceAdapter = createFeedAdapter('nodejs-blog')

export const stackOverflowBlogAdapter: SourceAdapter = createFeedAdapter('stackoverflow-blog')

export const vercelBlogAdapter: SourceAdapter = createFeedAdapter('vercel-blog')

export const cloudflareBlogAdapter: SourceAdapter = createFeedAdapter('cloudflare-blog')

export const schneierAdapter: SourceAdapter = createFeedAdapter('schneier')

export const wiredAdapter: SourceAdapter = createFeedAdapter('wired')
