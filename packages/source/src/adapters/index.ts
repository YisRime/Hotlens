import type { AdapterRegistry } from '../registry'
import { defaultRegistry } from '../registry'
import { baiduHotAdapter } from './baidu-hot'
import {
  arxivAdapter,
  devtoAdapter,
  infoqAdapter,
  ithomeFeedAdapter,
  kr36FeedAdapter,
  oschinaAdapter,
  producthuntFeedAdapter,
  ruanyfWeeklyAdapter,
  solidotFeedAdapter,
  sspaiFeedAdapter,
  techcrunchAdapter,
} from './feed-sources'
import { githubReleasesAdapter } from './github-releases'
import { cankaoxiaoxiAdapter } from './cankaoxiaoxi'
import {
  doubanGroupAdapter,
  doubanMovieAdapter,
  gelonghuiAdapter,
  jianshuAdapter,
} from './html-list'
import {
  ifanrBuzzAdapter,
  juejinHotAdapter,
  neteaseNewsAdapter,
  sinaHotAdapter,
  thepaperHotAdapter,
  toutiaoHotAdapter,
  wallstreetcnLiveAdapter,
} from './json-list'
import {
  aihotFeedAdapter,
  chongbuluoFeedAdapter,
  freebufFeedAdapter,
  juejinFeedAdapter,
  poJieFeedAdapter,
  techmemeFeedAdapter,
} from './round-five-sources'
import {
  ifanrAdapter,
  qbitaiAdapter,
  geekparkAdapter,
  leiphoneAdapter,
  xueqiuHotAdapter,
  githubBlogAdapter,
  rustBlogAdapter,
  kubernetesBlogAdapter,
  phoronixAdapter,
  lwnHeadlinesAdapter,
  theVergeAdapter,
  arsTechnicaAdapter,
  theHackerNewsAdapter,
  krebsAdapter,
  physOrgAdapter,
} from './extra-feed-sources'
import {
  nodejsBlogAdapter,
  stackOverflowBlogAdapter,
  vercelBlogAdapter,
  cloudflareBlogAdapter,
  schneierAdapter,
  wiredAdapter,
} from './round-four-sources'
import { githubTrendingAdapter } from './github-trending'
import { hackernewsTopAdapter } from './hackernews-top'
import { lobstersHottestAdapter } from './lobsters-hottest'
import { nvdCveAdapter } from './nvd-cve'
import { xApiAdapter } from './x-api'
import { weiboHotAdapter, zhihuHotAdapter } from './aggregator-sources'
import {
  chuappFeedAdapter,
  cnblogsFeedAdapter,
  gcoresFeedAdapter,
  mitTrFeedAdapter,
  mydriversFeedAdapter,
  natureFeedAdapter,
  segmentfaultFeedAdapter,
  theDecoderFeedAdapter,
  tmtpostFeedAdapter,
  yystvFeedAdapter,
} from './round-six-sources'
import {
  awsFeedAdapter,
  cssTricksFeedAdapter,
  darkreadingFeedAdapter,
  deepmindFeedAdapter,
  gsmarenaFeedAdapter,
  nasaFeedAdapter,
  nineTo5MacFeedAdapter,
  sciencedailyFeedAdapter,
  spacecomFeedAdapter,
  thenewstackFeedAdapter,
} from './round-six-b2-sources'

export const BUILTIN_ADAPTERS = [
  hackernewsTopAdapter,
  sspaiFeedAdapter,
  githubTrendingAdapter,
  solidotFeedAdapter,
  ithomeFeedAdapter,
  ruanyfWeeklyAdapter,
  producthuntFeedAdapter,
  lobstersHottestAdapter,
  baiduHotAdapter,
  arxivAdapter,
  nvdCveAdapter,
  githubReleasesAdapter,
  infoqAdapter,
  oschinaAdapter,
  devtoAdapter,
  techcrunchAdapter,
  kr36FeedAdapter,
  ifanrAdapter,
  qbitaiAdapter,
  geekparkAdapter,
  leiphoneAdapter,
  xueqiuHotAdapter,
  githubBlogAdapter,
  rustBlogAdapter,
  kubernetesBlogAdapter,
  phoronixAdapter,
  lwnHeadlinesAdapter,
  theVergeAdapter,
  arsTechnicaAdapter,
  theHackerNewsAdapter,
  krebsAdapter,
  physOrgAdapter,
  nodejsBlogAdapter,
  stackOverflowBlogAdapter,
  vercelBlogAdapter,
  cloudflareBlogAdapter,
  schneierAdapter,
  wiredAdapter,
  thepaperHotAdapter,
  wallstreetcnLiveAdapter,
  neteaseNewsAdapter,
  sinaHotAdapter,
  ifanrBuzzAdapter,
  cankaoxiaoxiAdapter,
  juejinHotAdapter,
  toutiaoHotAdapter,
  juejinFeedAdapter,
  poJieFeedAdapter,
  chongbuluoFeedAdapter,
  freebufFeedAdapter,
  techmemeFeedAdapter,
  aihotFeedAdapter,
  doubanGroupAdapter,
  doubanMovieAdapter,
  jianshuAdapter,
  gelonghuiAdapter,
  xApiAdapter,
  weiboHotAdapter,
  zhihuHotAdapter,
  tmtpostFeedAdapter,
  mydriversFeedAdapter,
  yystvFeedAdapter,
  gcoresFeedAdapter,
  chuappFeedAdapter,
  cnblogsFeedAdapter,
  segmentfaultFeedAdapter,
  mitTrFeedAdapter,
  natureFeedAdapter,
  theDecoderFeedAdapter,
  sciencedailyFeedAdapter,
  nasaFeedAdapter,
  spacecomFeedAdapter,
  thenewstackFeedAdapter,
  cssTricksFeedAdapter,
  awsFeedAdapter,
  deepmindFeedAdapter,
  darkreadingFeedAdapter,
  nineTo5MacFeedAdapter,
  gsmarenaFeedAdapter,
] as const

export function registerBuiltinAdapters(registry: AdapterRegistry = defaultRegistry): void {
  for (const adapter of BUILTIN_ADAPTERS) {
    const result = registry.register(adapter)
    if (!result.ok && result.code !== 'duplicate_id') {
      throw new Error('注册适配器失败: ' + result.message)
    }
  }
}

export * from './baidu-hot'
export * from './aggregator-sources'
export * from './cankaoxiaoxi'
export * from './extra-feed-sources'
export * from './html-list'
export * from './json-list'
export * from './round-four-sources'
export * from './round-five-sources'
export * from './round-six-sources'
export * from './round-six-b2-sources'
export * from './feed-sources'
export * from './github-releases'
export * from './github-trending'
export * from './hackernews-top'
export * from './lobsters-hottest'
export * from './nvd-cve'
export * from './shared'
export * from './sspai-feed'
export * from './x-api'
