import type { DiscoveryDeps } from './discovery'

export interface DiscoverySeed {
  readonly url: string
  readonly category: string
}

export const DISCOVERY_SEEDS: readonly DiscoverySeed[] = [
  { url: 'https://nodejs.org/en/blog', category: 'oss' },
  { url: 'https://stackoverflow.blog', category: 'oss' },
  { url: 'https://vercel.com/blog', category: 'oss' },
  { url: 'https://blog.cloudflare.com', category: 'tech' },
  { url: 'https://openai.com/news', category: 'ai' },
  { url: 'https://www.wired.com', category: 'tech' },
  { url: 'https://www.technologyreview.com', category: 'tech' },
  { url: 'https://www.schneier.com', category: 'security' },
  { url: 'https://www.exploit-db.com', category: 'security' },
  { url: 'https://www.sans.org', category: 'security' },
  { url: 'https://www.nature.com', category: 'paper' },
  { url: 'https://github.blog/changelog', category: 'oss' },
  { url: 'https://simonwillison.net', category: 'ai' },
  { url: 'https://daringfireball.net', category: 'tech' },
  { url: 'https://9to5mac.com', category: 'tech' },
  { url: 'https://www.engadget.com', category: 'tech' },
  { url: 'https://www.bleepingcomputer.com', category: 'security' },
  { url: 'https://www.cisa.gov', category: 'security' },
  { url: 'https://huggingface.co/blog', category: 'ai' },
  { url: 'https://deepmind.google/blog', category: 'ai' },
  { url: 'https://blog.google/technology/ai', category: 'ai' },
  { url: 'https://www.theguardian.com/technology', category: 'tech' },
  { url: 'https://www.reuters.com/technology', category: 'tech' },
  { url: 'https://www.ft.com/technology', category: 'business' },
  { url: 'https://www.bloomberg.com/technology', category: 'business' },
  { url: 'https://www.wsj.com/tech', category: 'business' },
  { url: 'https://www.nytimes.com/section/technology', category: 'tech' },
  { url: 'https://www.economist.com/science-and-technology', category: 'tech' },
  { url: 'https://www.quantamagazine.org', category: 'paper' },
  { url: 'https://www.sciencedaily.com', category: 'paper' },
] as const

export const MINIMAL_SEEDS: readonly DiscoverySeed[] = [
  { url: 'https://example.com', category: 'general' },
] as const

export type { DiscoveryDeps }
