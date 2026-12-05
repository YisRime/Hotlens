'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { HighlightText } from '../../components/highlight-text'
import { StateNotice } from '../../components/state-notice'
import { ItemReadLink } from '../../components/item-read-link'

import {
  computeFacetCounts,
  isWithinRange,
  parseTimeRange,
  sortHitsByRecency,
  sortHitsByRelevance,
  suggestQueryFixes,
  suggestRelatedTopics,
  type TimeRange,
} from '@hotlens/core'

import { limitTopicHits, topicHitsNote } from '../../src/search-topics'
import {
  emptyPersonalization,
  filterPersonalized,
  PERSONALIZATION_EVENT,
  readPersonalization,
  type Personalization,
} from '../../src/personalization'
import {
  addSavedSearch,
  defaultSearchName,
  loadSavedSearches,
  storeSavedSearches,
  type SavedSearch,
} from '../../src/saved-searches'

const READ_STORAGE_KEY = 'hotlens.readTopics'
import Link from 'next/link'

interface SearchEntry {
  readonly title: string
  readonly url: string
  readonly sourceId: string
  readonly sourceName: string
  readonly category: string
  readonly summary: string
  readonly fetchedAt: number

  readonly tags: readonly string[]
}

interface TopicEntry {
  readonly id: string
  readonly title: string
  readonly platformCount: number
  readonly heat: number
  readonly score: number
  readonly lastSeenAt: number

  readonly status?: string

  readonly tags?: readonly string[]
}

const SEARCH_RESULT_LIMIT = 50

const TOPIC_RESULT_LIMIT = 10

function formatTime(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString('zh-CN', { hour12: false })
}

export default function SearchPage() {
  const [query, setQuery] = useState('')
  const [entries, setEntries] = useState<SearchEntry[] | null>(null)
  const [topics, setTopics] = useState<TopicEntry[]>([])
  const [loadFailed, setLoadFailed] = useState(false)

  const [truncation, setTruncation] = useState<{ total: number; indexed: number } | null>(null)
  const [category, setCategory] = useState<string | null>(null)
  const [sourceId, setSourceId] = useState<string | null>(null)
  const [tag, setTag] = useState<string | null>(null)

  const hydrated = useRef(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const initial = params.get('q')
    if (initial !== null && initial !== '') {
      setQuery(initial)
    }

    if (params.get('sort') === 'time') {
      setSortBy('time')
    }
    setRange(parseTimeRange(params.get('range')))
    const initialCategory = params.get('category')
    if (initialCategory !== null && initialCategory !== '') {
      setCategory(initialCategory)
    }

    const initialSource = params.get('source')
    if (initialSource !== null && initialSource !== '') {
      setSourceId(initialSource)
    }

    const initialTag = params.get('tag')
    if (initialTag !== null && initialTag !== '') {
      setTag(initialTag)
    }

    try {
      const rawRead = window.localStorage.getItem(READ_STORAGE_KEY)
      const parsed: unknown = rawRead === null ? [] : JSON.parse(rawRead)
      setReadIds(
        new Set(Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []),
      )
    } catch {
      setReadIds(new Set())
    }
    setPersonalization(readPersonalization(window.localStorage))

    hydrated.current = true

    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
    fetch(base + '/search-index.json')
      .then((response) => (response.ok ? response.json() : null))
      .then((data: unknown) => {

        if (Array.isArray(data)) {
          setEntries(data as SearchEntry[])
          return
        }
        if (typeof data === 'object' && data !== null) {
          const payload = data as {
            total?: unknown
            truncated?: unknown
            entries?: unknown
          }
          const list = Array.isArray(payload.entries) ? (payload.entries as SearchEntry[]) : []
          setEntries(list)
          const topicList = (payload as { topics?: unknown }).topics
          setTopics(Array.isArray(topicList) ? (topicList as TopicEntry[]) : [])
          if (payload.truncated === true && typeof payload.total === 'number') {
            setTruncation({ total: payload.total, indexed: list.length })
          }
          return
        }
        setEntries([])
      })
      .catch(() => {
        setLoadFailed(true)
      })
  }, [])

  const [sortBy, setSortBy] = useState<'relevance' | 'time'>('relevance')

  const [range, setRange] = useState<TimeRange | null>(null)

  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set())

  const [personalization, setPersonalization] = useState<Personalization>(emptyPersonalization())
  const [onlyFollowed, setOnlyFollowed] = useState(false)

  const [saveMessage, setSaveMessage] = useState('')

  const nowSeconds = useMemo(() => Math.floor(Date.now() / 1000), [])

  const trimmed = query.trim()

  useEffect(() => {
    const sync = (): void => {
      setPersonalization(readPersonalization(window.localStorage))
    }
    window.addEventListener(PERSONALIZATION_EVENT, sync)
    return () => {
      window.removeEventListener(PERSONALIZATION_EVENT, sync)
    }
  }, [])

  useEffect(() => {
    if (!hydrated.current) return
    const params = new URLSearchParams(window.location.search)
    const apply = (key: string, value: string | null): void => {
      if (value === null || value === '') params.delete(key)
      else params.set(key, value)
    }
    apply('tag', tag)
    apply('source', sourceId)
    apply('category', category)

    apply('q', trimmed === '' ? null : trimmed)
    apply('sort', sortBy === 'relevance' ? null : sortBy)
    apply('range', range)
    const search = params.toString()
    const next = window.location.pathname + (search === '' ? '' : '?' + search)
    if (next !== window.location.pathname + window.location.search) {
      window.history.replaceState(null, '', next)
    }
  }, [tag, sourceId, category, trimmed, sortBy, range])

  const keywordHits = useMemo(() => {
    if (entries === null) return []
    if (trimmed === '') return entries
    const needle = trimmed.toLowerCase()
    return entries.filter(
      (entry) =>
        entry.title.toLowerCase().includes(needle) ||
        entry.summary.toLowerCase().includes(needle),
    )
  }, [entries, trimmed])

  const facets = useMemo(
    () =>
      computeFacetCounts(entries ?? [], {
        keyword: trimmed,
        category,
        sourceId,
        tag,
        range,
        now: nowSeconds,
      }),
    [entries, trimmed, category, sourceId, tag, range, nowSeconds],
  )

  const tagOptions = useMemo(() => {
    const top = facets.tags.slice(0, 12)
    if (tag !== null && !top.some((option) => option.value === tag)) {
      const selected = facets.tags.find((option) => option.value === tag)
      if (selected !== undefined) top.push(selected)
    }
    return top
  }, [facets.tags, tag])

  const matched = useMemo(() => {
    if (entries === null) return []

    if (trimmed === '' && category === null && sourceId === null && tag === null) return []
    return filterPersonalized(
      keywordHits
        .filter((entry) => category === null || entry.category === category)
        .filter((entry) => sourceId === null || entry.sourceId === sourceId)
        .filter((entry) => tag === null || entry.tags.includes(tag))
        .filter((entry) => isWithinRange(entry.fetchedAt, range, nowSeconds))
        .map((entry) => ({
          entry,
          id: entry.url,
          sources: [entry.sourceId],
          tags: entry.tags,
        })),
      personalization,
      { onlyFollowed },
    ).map((hit) => hit.entry)
  }, [
    entries,
    keywordHits,
    trimmed,
    category,
    sourceId,
    tag,
    range,
    nowSeconds,
    personalization,
    onlyFollowed,
  ])

  const sorted = useMemo(
    () =>
      sortBy === 'relevance'
        ? sortHitsByRelevance(matched, trimmed)
        : sortHitsByRecency(matched),
    [matched, sortBy, trimmed],
  )

  const hits = useMemo(() => sorted.slice(0, SEARCH_RESULT_LIMIT), [sorted])

  const topicMatches = useMemo(() => {
    if (trimmed === '') return []
    const needle = trimmed.toLowerCase()
    return filterPersonalized(
      topics
        .filter((topic) => topic.title.toLowerCase().includes(needle))
        .map((topic) => ({
          topic,
          id: topic.id,
          tags: topic.tags ?? [],
        })),
      personalization,
      { onlyFollowed },
    ).map((hit) => hit.topic)
  }, [topics, trimmed, personalization, onlyFollowed])
  const topicLimit = useMemo(
    () => limitTopicHits(topicMatches, TOPIC_RESULT_LIMIT),
    [topicMatches],
  )
  const topicHits = topicLimit.shown

  const topicNote = topicHitsNote(topicLimit.matched, TOPIC_RESULT_LIMIT)

  const sourceNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const entry of entries ?? []) {
      map.set(entry.sourceId, entry.sourceName)
    }
    return map
  }, [entries])

  const activeFilters = category !== null || sourceId !== null || tag !== null

  const relatedTopics = useMemo(() => {
    if (trimmed === '') return []
    const matchedIds = new Set<string>()
    for (const topic of topicMatches) matchedIds.add(topic.id)
    const seed = topicMatches[0]
    return suggestRelatedTopics(
      { title: seed?.title ?? trimmed, tags: seed?.tags ?? [] },
      topics.filter((topic) => !matchedIds.has(topic.id)),
      5,
    )
  }, [topicMatches, topics, trimmed])

  const queryFixes = useMemo(() => {
    if (trimmed === '') return []
    const tags = new Set<string>()
    for (const topic of topics) for (const value of topic.tags ?? []) tags.add(value)
    for (const entry of entries ?? []) for (const value of entry.tags) tags.add(value)
    return suggestQueryFixes(trimmed, {
      tags: [...tags],
      sources: [...sourceNameById.values()],
      categories: [...new Set((entries ?? []).map((entry) => entry.category))],
      hasFilters: activeFilters,
    })
  }, [activeFilters, entries, sourceNameById, topics, trimmed])

  return (
    <main className="pt-10">
      <nav className="mb-6 flex gap-4 text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-300">
          ← 回看板
        </Link>
        <Link href="/stream" className="hover:text-neutral-300">
          综合流
        </Link>
      </nav>

      <header className="mb-4 border-b border-neutral-800 pb-3">
        <h1 className="text-xl font-semibold tracking-tight">搜索</h1>
        <p className="mt-1 text-xs text-neutral-500">
          按标题与摘要搜条目；也可以只用来源、分类或标签浏览。
        </p>
      </header>

      <form
        className="mb-4 flex gap-2"
        onSubmit={(event) => {

          event.preventDefault()
        }}
      >
        <input
          name="q"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
          }}
          placeholder="搜索标题与摘要…"
          aria-label="搜索标题与摘要"
          className="w-full rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm outline-none placeholder:text-neutral-600 focus:border-neutral-600"
        />
        <button
          type="button"
          onClick={() => {
            const fallback = defaultSearchName({ query, category, sourceId, tag })
            const name = window.prompt('保存这个搜索的名字（只存本机）', fallback)
            if (name === null) return
            const createdAt = Math.floor(Date.now() / 1000)
            const search: SavedSearch = {
              id:
                typeof crypto !== 'undefined' && 'randomUUID' in crypto
                  ? crypto.randomUUID()
                  : String(createdAt) + '-' + String(Math.floor(Math.random() * 1_000_000)),
              name: name.trim() === '' ? fallback : name.trim(),
              query,
              category,
              sourceId,
              tag,
              range,
              createdAt,
              lastSeenAt: createdAt,
            }
            const next = addSavedSearch(loadSavedSearches(window.localStorage), search)
            storeSavedSearches(window.localStorage, next)
            setSaveMessage('已保存到本机：' + search.name)
          }}
          className="shrink-0 rounded-md border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-400 hover:border-neutral-600"
        >
          保存搜索
        </button>
      </form>
      {saveMessage === '' ? null : (
        <p className="mb-3 text-xs text-neutral-500" role="status">
          {saveMessage}
        </p>
      )}

      {matched.length > 1 ? (
        <div className="mb-4 flex items-center gap-2 text-xs text-neutral-500">
          <span>排序</span>
          <select
            aria-label="排序"
            value={sortBy}
            onChange={(event) => {
              setSortBy(event.target.value === 'time' ? 'time' : 'relevance')
            }}
            className="border border-neutral-800 bg-neutral-950 px-1.5 py-0.5 text-xs text-neutral-300"
          >
            <option value="relevance">相关度</option>
            <option value="time">时间（新→旧）</option>
          </select>
          <select
            aria-label="时间范围"
            value={range ?? 'all'}
            onChange={(event) => {
              setRange(parseTimeRange(event.target.value))
            }}
            className="border border-neutral-800 bg-neutral-950 px-1.5 py-0.5 text-xs text-neutral-300"
          >
            <option value="all">全部时间</option>
            <option value="1d">最近 24 小时</option>
            <option value="7d">最近 7 天</option>
            <option value="30d">最近 30 天</option>
          </select>
          <label className="flex cursor-pointer items-center gap-1.5 select-none">
            <input
              type="checkbox"
              checked={onlyFollowed}
              onChange={(event) => {
                setOnlyFollowed(event.target.checked)
              }}
              className="accent-neutral-500"
            />
            只看关注
          </label>
        </div>
      ) : null}

      {entries !== null &&
      (facets.categories.length > 1 || facets.sources.length > 1 || tagOptions.length > 1 || activeFilters) ? (
        <section className="mb-5 space-y-2" aria-label="筛选">
          {facets.categories.length > 1 || category !== null ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-neutral-600">分类</span>
              <button
                type="button"
                onClick={() => {
                  setCategory(null)
                }}
                className={
                  category === null
                    ? 'rounded border border-neutral-700 px-2 py-1 text-neutral-200'
                    : 'rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300'
                }
              >
                全部
              </button>
              {facets.categories.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setCategory(item.value)
                  }}
                  className={
                    category === item.value
                      ? 'rounded border border-neutral-700 px-2 py-1 text-neutral-200'
                      : 'rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300'
                  }
                >
                  {item.value}
                  <span className="ml-1 text-neutral-700">{item.count}</span>
                </button>
              ))}
            </div>
          ) : null}

          {facets.sources.length > 1 || sourceId !== null ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-neutral-600">来源</span>
              <button
                type="button"
                onClick={() => {
                  setSourceId(null)
                }}
                className={
                  sourceId === null
                    ? 'rounded border border-neutral-700 px-2 py-1 text-neutral-200'
                    : 'rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300'
                }
              >
                全部
              </button>
              {facets.sources.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setSourceId(item.value)
                  }}
                  className={
                    sourceId === item.value
                      ? 'rounded border border-neutral-700 px-2 py-1 text-neutral-200'
                      : 'rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300'
                  }
                >
                  {sourceNameById.get(item.value) ?? item.value}
                  <span className="ml-1 text-neutral-700">{item.count}</span>
                </button>
              ))}
            </div>
          ) : null}

          {tagOptions.length > 1 || tag !== null ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-neutral-600">标签</span>
              <button
                type="button"
                onClick={() => {
                  setTag(null)
                }}
                className={
                  tag === null
                    ? 'rounded border border-neutral-700 px-2 py-1 text-neutral-200'
                    : 'rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300'
                }
              >
                全部
              </button>
              {tagOptions.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setTag(item.value)
                  }}
                  className={
                    tag === item.value
                      ? 'rounded border border-neutral-700 px-2 py-1 text-neutral-200'
                      : 'rounded border border-neutral-900 px-2 py-1 text-neutral-500 hover:text-neutral-300'
                  }
                >
                  {item.value}
                  <span className="ml-1 text-neutral-700">{item.count}</span>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {truncation !== null ? (
        <p className="mb-3 rounded border border-amber-900/60 bg-amber-950/20 px-3 py-2 text-xs text-amber-600">
          索引只覆盖最近 {truncation.indexed} 条（库中共 {truncation.total} 条）。
          更早的条目搜不到——用 <code className="text-amber-500">pnpm hotlens search</code>{' '}
          或直接查库可以覆盖全量。
        </p>
      ) : null}

      {topicHits.length > 0 ? (
        <section className="mb-8" aria-label="话题">
          <h2 className="mb-2 border-b border-neutral-800 pb-1 text-xs font-medium uppercase tracking-wide text-neutral-500">
            话题（跨平台合并后）
            {topicNote === null ? null : (
              <span className="ml-2 font-normal normal-case tracking-normal text-neutral-600">
                {topicNote}
              </span>
            )}
          </h2>
          <ul className="divide-y divide-neutral-900">
            {topicHits.map((topic) => (
              <li key={topic.id} className="py-3">
                <Link
                  href={'/topics/' + topic.id}
                  className="text-sm font-medium text-neutral-100 hover:text-white"
                >
                  {topic.title}
                  { }
                  {topic.status === 'faded' ? (
                    <span className="ml-2 rounded bg-neutral-800 px-1.5 py-0.5 align-middle text-xs font-normal text-neutral-500">
                      已退场
                    </span>
                  ) : null}
                  { }
                  {readIds.has(topic.id) ? (
                    <span className="ml-2 rounded bg-neutral-800 px-1.5 py-0.5 align-middle text-xs font-normal text-neutral-400">
                      已读
                    </span>
                  ) : null}
                </Link>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-neutral-600">
                  <span className="tabular">{topic.platformCount} 个平台在讨论</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular">归一化热度 {topic.heat.toFixed(1)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular">score {topic.score.toFixed(2)}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {trimmed !== '' && relatedTopics.length > 0 ? (
        <section className="mb-8" aria-label="相关话题">
          <h2 className="mb-2 border-b border-neutral-800 pb-1 text-xs font-medium uppercase tracking-wide text-neutral-500">
            相关话题（为什么推荐）
          </h2>
          <ul className="divide-y divide-neutral-900">
            {relatedTopics.map((topic) => (
              <li key={topic.id} className="py-3">
                <Link
                  href={'/topics/' + topic.id}
                  className="text-sm font-medium text-neutral-100 hover:text-white"
                >
                  {topic.title}
                </Link>
                <p className="mt-1 text-xs text-neutral-600">{topic.reasons.join(' · ')}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {trimmed === '' && !activeFilters ? (
        <p className="text-sm text-neutral-500">输入关键词开始搜索，或点上面的分类/来源只看某一类。</p>
      ) : entries === null ? (
        <StateNotice state={loadFailed ? 'error' : 'loading'} />
      ) : hits.length === 0 ? (
        <>
          <StateNotice state={trimmed === '' || activeFilters ? 'filtered-empty' : 'empty'}>
            {trimmed === '' ? null : (
              <p className="mt-1 text-xs">没有匹配「{trimmed}」的条目或话题。</p>
            )}
          </StateNotice>
          {queryFixes.length > 0 ? (
            <div className="mt-3 text-xs text-neutral-500">
              <p className="mb-2">可以试试：</p>
              <ul className="flex flex-wrap gap-2">
                {queryFixes.map((fix) => {
                  const params = new URLSearchParams()
                  if (fix.kind === 'alias') params.set('q', fix.value)
                  else if (fix.kind === 'clear') params.set('q', trimmed)
                  else params.set(fix.kind, fix.value)
                  return (
                    <li key={fix.kind + fix.value}>
                      <Link
                        href={'/search?' + params.toString()}
                        className="rounded border border-neutral-800 px-2 py-1 hover:text-neutral-300"
                      >
                        {fix.label}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <p className="mb-3 text-xs text-neutral-500">
            {trimmed === '' ? String(matched.length) + ' 条' : String(matched.length) + ' 条匹配「' + trimmed + '」'}
            {matched.length > hits.length
              ? '（显示前 ' + String(SEARCH_RESULT_LIMIT) + ' 条，加关键词可以缩小范围）'
              : ''}
            {category === null ? '' : ' · 分类 ' + category}
            {sourceId === null ? '' : ' · 来源 ' + (sourceNameById.get(sourceId) ?? sourceId)}
            {tag === null ? '' : ' · 标签 ' + tag}
          </p>
          <ul className="divide-y divide-neutral-900">
            {hits.map((hit) => (
              <li key={hit.url + hit.title} className="py-3">
                <ItemReadLink
                  itemId={hit.url}
                  href={hit.url}
                  className="text-sm text-neutral-200 hover:text-white"
                >
                  <HighlightText text={hit.title} query={query} />
                </ItemReadLink>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-neutral-600">
                  <span>{hit.sourceName}</span>
                  <span aria-hidden="true">·</span>
                  <Link
                    href={'/category/' + hit.category}
                    className="hover:text-neutral-400"
                  >
                    {hit.category}
                  </Link>
                  <span aria-hidden="true">·</span>
                  <span className="tabular">{formatTime(hit.fetchedAt)}</span>
                  {hit.summary !== '' ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="line-clamp-2">
                        <HighlightText text={hit.summary} query={query} />
                      </span>
                    </>
                  ) : null}
                  { }
                  {hit.tags.map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => {
                        setTag(value)
                      }}
                      className={
                        value === tag
                          ? 'rounded border border-neutral-700 px-1.5 py-0.5 text-neutral-200'
                          : 'rounded border border-neutral-800 px-1.5 py-0.5 text-neutral-500 hover:border-neutral-600 hover:text-neutral-300'
                      }
                    >
                      {value}
                    </button>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
