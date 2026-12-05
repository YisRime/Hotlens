import Link from 'next/link'

const ENDPOINTS: readonly { path: string; what: string; note: string }[] = [
  {
    path: '/data/topics/index.json',
    what: '话题分页目录',
    note: '共多少条、每页多大、有几页；先读它再决定取哪页',
  },
  {
    path: '/data/topics/page-1.json',
    what: '话题摘要（第 1 页）',
    note: '标题 / 外链 / 热度 / 分数 / 时间 / 参与的平台 id',
  },
  {
    path: '/data/items/index.json',
    what: '条目分页目录',
    note: '条目总数 / 每页大小 / 页数；CSV 丢类型与空值，这里保留 null 与 tags 数组',
  },
  {
    path: '/data/items/page-1.json',
    what: '条目快照（第 1 页）',
    note: 'id / 来源 / 标题 / 外链 / 摘要 / tags / 所属话题 / 时间',
  },
  {
    path: '/search-index.json',
    what: '全文搜索索引',
    note: '最近若干条原文的标题与摘要，外加已合并的话题；搜索页在浏览器里过滤它',
  },
  {
    path: '/feed.xml',
    what: '话题 RSS',
    note: '同一事件跨平台只出现一次的去噪信号流',
  },
  {
    path: '/digests/feed.xml',
    what: '日报 RSS',
    note: '每日简报：跨平台话题 + 各站头条',
  },
  {
    path: '/data/sources.csv',
    what: '源清单 CSV',
    note: '全部源（含零条目的），带启用状态与条目数',
  },
  {
    path: '/data/topics.csv',
    what: '话题表 CSV',
    note: '话题的事件级聚合结果（含已退场），平台用竖线分隔',
  },
  {
    path: '/data/tags.csv',
    what: '标签直方图 CSV',
    note: '每个标签被多少条目用到（次降序）；空表意味着条目都没带标签',
  },
  {
    path: '/data/runs.csv',
    what: '运行流水 CSV',
    note: '每轮抓取的触发方式、结果、条目数与话题数，可用来算成功率',
  },
  {
    path: '/data/digests.csv',
    what: '日报表 CSV',
    note: '每期日报的窗口、话题数、推送通道，便于统计出报频率',
  },
  {
    path: '/data/topics/page-1.json',
    what: '话题分页 JSON',
    note: '带类型的快照（CSV 会丢 null 与类型）；/data/topics/index.json 说明一共几页',
  },
  {
    path: '/data/items/page-1.json',
    what: '条目分页 JSON',
    note: '全部条目的带类型快照，含 tags / topicId / publishedAt',
  },
  {
    path: '/data/digests/page-1.json',
    what: '日报分页 JSON',
    note: '每份日报的元信息 + markdown 正文；/data/digests/index.json 说明页数',
  },
  {
    path: '/data/sources.json',
    what: '源健康度快照',
    note: '每个源的名称/分类/启用状态/健康度/连续失败次数/上次失败原因，外加 digest 段（日报最近一份的时间与年龄），监控脚本可直接拉取',
  },
  {
    path: '/data/items.csv',
    what: '条目表 CSV',
    note: '全部条目导出（最多 5000 条），可直接拖进 Excel / 表格工具',
  },
  {
    path: '/stream/feed.xml',
    what: '综合流 RSS',
    note: '未去重的全部原文（每条约 60 条），适合想一条不漏跟进的人',
  },
  {
    path: '/digests/weekly/feed.xml',
    what: '周报 RSS',
    note: '只含每周汇总，不被日更挤掉',
  },
  {
    path: '/feeds.opml',
    what: '订阅源 OPML',
    note: '把本站的全部 feed（综合 / 日报 / 各分类 / 各单源）打包成一个文件，导入任意阅读器即可',
  },
  {
    path: '/sitemap.xml',
    what: '站点地图',
    note: '全部页面地址，供搜索引擎与爬虫使用',
  },
]

export default function DataPage() {
  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/stream" className="hover:text-neutral-300">
          综合流
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">数据入口</h1>
        <p className="mt-1 text-xs text-neutral-500">
          静态站同时也是一份数据快照，下面的端点可以直接被脚本或别的程序消费
        </p>
      </header>

      <ul className="divide-y divide-neutral-900">
        {ENDPOINTS.map((endpoint) => (
          <li key={endpoint.path} className="py-3">
            <a
              href={endpoint.path}
              className="font-mono text-sm text-neutral-200 hover:text-white"
            >
              {endpoint.path}
            </a>
            <p className="mt-1 text-xs text-neutral-400">{endpoint.what}</p>
            <p className="text-xs text-neutral-600">{endpoint.note}</p>
          </li>
        ))}
      </ul>

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        全部数据由本机 SQLite 生成 · 分页文件每页 50 条，避免单文件过大
        <br />
        除上面的总入口，每个分类与每个源都有独立订阅：
        <code className="text-neutral-500">/category/&lt;slug&gt;/feed.xml</code>、
        <code className="text-neutral-500">/source/&lt;id&gt;/feed.xml</code>
      </footer>
    </main>
  )
}
