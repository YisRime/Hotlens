import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: '关于',
  description: 'HotLens 怎么抓、怎么去重、怎么订阅，以及有什么局限。',
}

const FEEDS = [
  { href: '/feed.xml', label: '话题', note: '同一事件跨平台只出现一次' },
  { href: '/stream/feed.xml', label: '综合流', note: '全部原文，未去重' },
  { href: '/digests/feed.xml', label: '日报', note: '每天一份摘要' },
  { href: '/digests/weekly/feed.xml', label: '周报', note: '每周一份' },
  { href: '/category/[slug]/feed.xml', label: '分类', note: '按分类订阅（地址见 /categories）' },
  { href: '/source/[id]/feed.xml', label: '单源', note: '只看某一个源（地址见 /sources）' },
  { href: '/tags/[tag]/feed.xml', label: '标签', note: '按标签订阅（地址见 /tags）' },
  { href: '/collections/[slug]/feed.xml', label: '专题', note: '按自动专题订阅（地址见 /collections）' },

  { href: '/feeds.opml', label: 'OPML 打包', note: '一次导入全部（含分类/源/标签订阅）' },
]

export default function AboutPage() {
  return (
    <main className="pt-10">
      <nav className="print-hide mb-6 flex gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 回看板
        </Link>
        <Link href="/data" className="hover:text-neutral-300">
          数据出口
        </Link>
      </nav>

      <header className="mb-8 border-b border-neutral-800 pb-5">
        <h1 className="text-xl font-semibold tracking-tight">关于 HotLens</h1>
        <p className="mt-1 text-xs text-neutral-500">
          自托管的资讯与热榜聚合器：从十几个源抓取，去重成事件，再按可解释的规则排序。
        </p>
      </header>

      <section className="mb-8 space-y-3 text-sm leading-relaxed text-neutral-300">
        <h2 className="text-xs font-medium uppercase tracking-wide text-neutral-500">一个「话题」是什么</h2>
        <p>
          不是一篇文章，而是一件事。同一条新闻被几个平台各自报道时，它们会被合并成一个话题，
          页面上写「N 个平台」就是参与报道的平台数。这样做是为了回答「今天发生了什么」，
          而不是「今天有多少篇稿子」。
        </p>
        <p className="text-neutral-500">
          所以看板上的条数会比抓到的原文少很多——刚才那一轮抓了六百多条原文，合并后只剩几个话题。
          想看未去重的全部原文，去
          <Link href="/stream" className="ml-1 text-neutral-300 hover:text-white">
            综合流
          </Link>
          。
        </p>
      </section>

      <section className="mb-8 space-y-2 text-sm leading-relaxed text-neutral-300">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">分数怎么来</h2>
        <ul className="space-y-1 text-neutral-400">
          <li>· 多少平台在报道（同一事件被越多源提及，越靠前）</li>
          <li>· 时间衰减（越新的越靠前，旧事件会自然退场）</li>
          <li>· 榜单名次与热度（能拿到原始名次的源才计入）</li>
          <li>· 你自己的规则（<code className="text-neutral-300">hotlens filter</code> 的加权与屏蔽）</li>
        </ul>
        <p className="text-neutral-500">规则全部写在配置里、可手改，没有黑盒推荐。</p>
      </section>

      <section className="mb-8 space-y-2 text-sm leading-relaxed text-neutral-300">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">三个时间口径</h2>
        <ul className="space-y-1 text-neutral-400">
          <li>· 「新」标记与已读、收藏：以<strong className="text-neutral-300">你这台浏览器的上次访问时刻</strong>为准（存在本地，换设备不同步）。</li>
          <li>· 「构建前 24 小时新增」等统计：以<strong className="text-neutral-300">站点构建时刻</strong>为准——这是静态站，页面不会自己变，多久不重建数字就停在哪。</li>
          <li>· 归档、日报与抓取时间：一律按 <strong className="text-neutral-300">UTC</strong> 记录与分组，页面展示时才转本地时间。</li>
        </ul>
      </section>

      <section className="mb-8 text-sm leading-relaxed text-neutral-300">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">订阅</h2>
        <ul className="space-y-1">
          {FEEDS.map((feed) =>

            feed.href.includes('[') ? (
              <li key={feed.href} className="flex flex-wrap items-baseline gap-2">
                <span className="text-neutral-200">{feed.label}</span>
                <span className="text-xs text-neutral-600">{feed.note}</span>
              </li>
            ) : (
              <li key={feed.href} className="flex flex-wrap items-baseline gap-2">
                <a href={feed.href} className="text-neutral-200 hover:text-white">
                  {feed.label}
                </a>
                <span className="text-xs text-neutral-600">{feed.note}</span>
              </li>
            ),
          )}
        </ul>
        <p className="mt-2 text-xs text-neutral-500">
          还可以按分类、来源、标签单独订阅：
          <Link href="/categories" className="mx-1 text-neutral-300 hover:text-white">
            分类
          </Link>
          ·
          <Link href="/sources" className="mx-1 text-neutral-300 hover:text-white">
            来源
          </Link>
          ·
          <Link href="/tags" className="mx-1 text-neutral-300 hover:text-white">
            标签
          </Link>
          ，或用 OPML 一次全带走。
        </p>
      </section>

      <section className="mb-8 text-sm leading-relaxed text-neutral-300">
        <h2 className="mb-3 text-xs font-medium uppercase tracking-wide text-neutral-500">局限（照实说）</h2>
        <ul className="space-y-1 text-neutral-400">
          <li>· 去重不是完美的：金标准集（61 组）上精确率 100%、召回 93.75%，仍会有该合并却没合并的情况。</li>
          <li>· 只存标题、摘要与原文链接，不抓全文——版权与体积都不允许。</li>
          <li>· 部分源依赖网络可达性，挂掉时看板内容会变少（源健康度页会标出来）。</li>
          <li>· 没有服务端：网页上的「已读 / 收藏」只存在你这台机器的浏览器里；改规则、生成日报要走命令行。</li>
          <li>· 推送要自备第三方：webhook 地址或邮件服务商的 API 密钥都由你自己提供，项目本身不做托管。</li>
        </ul>
      </section>

      <footer className="border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        全部数据都可以带走：
        <Link href="/data" className="mx-1 text-neutral-400 hover:text-neutral-200">
          数据出口
        </Link>
        提供条目、话题、源、日报、运行流水与标签的 CSV，以及源健康度 JSON。
      </footer>
    </main>
  )
}
