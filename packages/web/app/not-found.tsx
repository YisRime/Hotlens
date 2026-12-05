import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: '页面不存在',
}

export default function NotFound() {
  return (
    <main className="pt-10">
      <header className="mb-6 border-b border-neutral-800 pb-5">
        <p className="font-mono text-xs text-neutral-600">404</p>
        <h1 className="text-xl font-semibold tracking-tight">这一页不在了</h1>
        <p className="mt-1 text-xs text-neutral-500">
          可能是地址拼错，也可能是这个话题已经退场、或被保留策略清理掉了。
        </p>
      </header>

      <p className="mb-4 text-sm text-neutral-400">从这里继续：</p>
      <ul className="flex flex-wrap gap-2 text-sm">
        {[
          { href: '/', label: '话题看板' },
          { href: '/stream', label: '综合流' },
          { href: '/search', label: '搜索' },
          { href: '/tags', label: '标签' },
          { href: '/days', label: '每日归档' },
          { href: '/stats', label: '运行统计' },
        ].map((entry) => (
          <li key={entry.href}>
            <Link
              href={entry.href}
              className="rounded border border-neutral-800 px-3 py-1.5 text-neutral-300 hover:border-neutral-600 hover:text-white"
            >
              {entry.label}
            </Link>
          </li>
        ))}
      </ul>

      <footer className="mt-10 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        想看这个站收集了什么？<Link href="/data" className="text-neutral-400 hover:text-neutral-200">数据出口</Link>{' '}
        里有全部条目、话题与源的导出。
      </footer>
    </main>
  )
}
