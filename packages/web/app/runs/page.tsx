import type { Metadata } from 'next'
import Link from 'next/link'

import { listRuns } from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { labelOf, RUN_STATUS_LABELS, TRIGGER_LABELS } from '../../src/labels'

const RUN_LIMIT = 30

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

function formatDuration(startedAt: number, finishedAt: number | null): string {
  if (finishedAt === null) return '—'
  const seconds = Math.max(0, finishedAt - startedAt)
  return seconds >= 60 ? String(Math.round(seconds / 60)) + ' 分' : String(seconds) + ' 秒'
}

export const metadata: Metadata = {
  title: '运行历史',
  description: '最近几十轮的触发方式、结果、条目与耗时。',
}

export default function RunsPage() {
  const runs = listRuns(getDatabase(), RUN_LIMIT)

  return (
    <main className="pt-10">
      <nav className="mb-6 flex gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 话题视图
        </Link>
        <Link href="/stats" className="hover:text-neutral-300">
          运行统计
        </Link>
        <Link href="/health" className="hover:text-neutral-300">
          源健康度
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">运行历史</h1>
        <p className="mt-1 text-xs text-neutral-500">
          最近 {runs.length} 轮 · 时间按 UTC 存储，这里显示本地时间
        </p>
      </header>

      {runs.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          还没有运行记录。先跑一轮 <code className="text-neutral-400">pnpm hotlens run</code>。
        </p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-neutral-600">
            <tr className="border-b border-neutral-900">
              <th className="py-2 font-normal">开始</th>
              <th className="py-2 font-normal">触发</th>
              <th className="py-2 font-normal">结果</th>
              <th className="py-2 text-right font-normal">条目</th>
              <th className="py-2 text-right font-normal">话题</th>
              <th className="py-2 text-right font-normal">耗时</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-900">
            {runs.map((run) => (
              <tr key={run.id}>
                <td className="tabular py-2 text-neutral-400">{formatTime(run.startedAt)}</td>
                <td className="py-2 text-neutral-500">{labelOf(TRIGGER_LABELS, run.trigger)}</td>
                <td
                  className={
                    run.status === 'ok'
                      ? 'py-2 text-emerald-600'
                      : run.status === 'failed'
                        ? 'py-2 text-red-500/80'
                        : 'py-2 text-amber-600/90'
                  }
                >
                  {labelOf(RUN_STATUS_LABELS, run.status)}
                </td>
                <td className="tabular py-2 text-right text-neutral-400">{run.itemCount}</td>
                <td className="tabular py-2 text-right text-neutral-500">{run.topicCount}</td>
                <td className="tabular py-2 text-right text-neutral-500">
                  {formatDuration(run.startedAt, run.finishedAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  )
}
