'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'

import {
  countPersonalization,
  emptyPersonalization,
  filterPersonalized,
  PERSONALIZATION_EVENT,
  readPersonalization,
  writePersonalization,
  type Personalization,
} from '../../src/personalization'

interface DigestTopic {
  readonly id: string
  readonly title: string
  readonly platformCount: number
  readonly heat: number
  readonly score: number
  readonly lastSeenAt: number
  readonly tags?: readonly string[]
  readonly sources?: readonly string[]
}

interface IndexPayload {
  readonly topics?: readonly DigestTopic[]
}

export default function MyDigestPage() {
  const [state, setState] = useState<Personalization>(emptyPersonalization())
  const [topics, setTopics] = useState<readonly DigestTopic[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    const sync = (): void => {
      setState(readPersonalization(window.localStorage))
    }
    sync()
    window.addEventListener(PERSONALIZATION_EVENT, sync)
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
    fetch(base + '/search-index.json')
      .then((response) => (response.ok ? (response.json() as Promise<IndexPayload>) : null))
      .then((payload) => {
        setTopics(Array.isArray(payload?.topics) ? (payload.topics as DigestTopic[]) : [])
      })
      .catch(() => {
        setLoadFailed(true)
        setTopics([])
      })
    return () => {
      window.removeEventListener(PERSONALIZATION_EVENT, sync)
    }
  }, [])

  const follows = countPersonalization(state).follows
  const hasFollows = follows > 0
  const filtered = useMemo(() => {
    if (topics === null) return []
    return filterPersonalized(
      topics.map((topic) => ({
        topic,
        id: topic.id,
        sources: topic.sources ?? [],
        tags: topic.tags ?? [],
      })),
      state,
      { onlyFollowed: hasFollows },
    )
      .map((hit) => hit.topic)
      .sort((a, b) => b.score - a.score)
  }, [topics, state, hasFollows])

  const basis = [
    ...state.followSources.map((id) => '源 ' + id),
    ...state.followTags.map((tag) => '标签 ' + tag),
    ...state.followTopics.map((id) => '话题 ' + id),
  ]
  const mutes = countPersonalization(state).mutes

  const reset = (): void => {
    const next = emptyPersonalization()
    writePersonalization(window.localStorage, next)
    setState(next)
    window.dispatchEvent(new Event(PERSONALIZATION_EVENT))
  }

  return (
    <main className="pt-10">
      <nav className="mb-6 flex flex-wrap gap-4 text-xs text-neutral-500">
        <Link href="/digests" className="hover:text-neutral-300">
          ← 日报归档
        </Link>
        <Link href="/" className="hover:text-neutral-300">
          话题视图
        </Link>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-4">
        <h1 className="text-xl font-semibold tracking-tight">我的日报</h1>
        <p className="mt-1 text-xs text-neutral-500">
          按本机关注生成 · {new Date().toLocaleDateString('zh-CN')} · 关注 {follows} 项
          {mutes > 0 ? ' · 屏蔽 ' + String(mutes) + ' 项' : ''}
        </p>
        {basis.length > 0 ? (
          <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
            <span className="text-neutral-600">过滤依据</span>
            {basis.map((item) => (
              <span key={item} className="rounded border border-neutral-800 px-1.5 py-0.5 text-neutral-400">
                {item}
              </span>
            ))}
          </p>
        ) : null}
      </header>

      {topics === null ? (
        <p className="text-sm text-neutral-500">正在读取本机关注与索引…</p>
      ) : loadFailed ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          搜索索引读取失败。静态站的索引在构建产物里，先跑一次构建再回来。
        </p>
      ) : !hasFollows ? (
        <div className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          <p>还没有关注任何源、标签或话题。</p>
          <p className="mt-2 text-xs">
            去{' '}
            <Link href="/" className="text-neutral-300 underline hover:text-white">
              看板
            </Link>{' '}
            或话题页点「关注」，这里就会按关注生成本机日报。
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          <p>当前关注没有匹配的话题（或都被屏蔽了）。</p>
          <button
            type="button"
            onClick={reset}
            className="mt-3 rounded border border-neutral-700 px-3 py-2 text-xs text-neutral-300 hover:border-neutral-500"
          >
            重置关注与屏蔽
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-neutral-900">
          {filtered.slice(0, 30).map((topic) => (
            <li key={topic.id} className="py-3">
              <Link
                href={'/topics/' + topic.id}
                className="text-sm font-medium text-neutral-100 hover:text-white"
              >
                {topic.title}
              </Link>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-neutral-600">
                <span className="tabular">{topic.platformCount} 个平台</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">归一化热度 {topic.heat.toFixed(1)}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular">score {topic.score.toFixed(2)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}

      <footer className="mt-8 border-t border-neutral-900 pt-4 text-xs text-neutral-600">
        只存本机 · 不登录、不同步 · 过滤依据来自源/标签/话题关注
        <button type="button" onClick={reset} className="ml-3 underline hover:text-neutral-300">
          重置
        </button>
      </footer>
    </main>
  )
}
