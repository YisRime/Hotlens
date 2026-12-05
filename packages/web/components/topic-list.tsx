'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'

import { emptyBoardMessage, newTopicIds, platformOptionsFrom, visibleTopics } from '../src/board-filters'
import {
  emptyPersonalization,
  filterPersonalized,
  matchPersonalization,
  PERSONALIZATION_EVENT,
  readPersonalization,
  togglePersonalization,
  writePersonalization,
  type Personalization,
} from '../src/personalization'
import { nextListIndex, scrollStorageKey } from '../src/list-nav'
import { PersonalizationButtons } from './personalization-buttons'

export interface TopicListItem {
  readonly id: string
  readonly title: string
  readonly platformCount: number
  readonly heat: number
  readonly score: number
  readonly lastSeenAt: number

  readonly firstSeenAt: number

  readonly ageLabel: string

  readonly platforms: readonly { readonly id: string; readonly name: string }[]
}

const READ_STORAGE_KEY = 'hotlens.readTopics'

const VISIT_STORAGE_KEY = 'hotlens.lastVisit'

type Density = 'comfortable' | 'compact'

const DENSITY_STORAGE_KEY = 'hotlens.density'

function loadDensity(): Density {
  try {
    return window.localStorage.getItem(DENSITY_STORAGE_KEY) === 'compact' ? 'compact' : 'comfortable'
  } catch {
    return 'comfortable'
  }
}

function saveDensity(density: Density): void {
  try {
    window.localStorage.setItem(DENSITY_STORAGE_KEY, density)
  } catch {
    return
  }
}

const SAVED_STORAGE_KEY = 'hotlens.savedTopics'

function loadReadIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_STORAGE_KEY)
    if (raw === null) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is string => typeof id === 'string'))
  } catch {
    return new Set()
  }
}

function loadSaved(): Map<string, string> {
  try {
    const raw = window.localStorage.getItem(SAVED_STORAGE_KEY)
    if (raw === null) return new Map()
    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return new Map()
    const map = new Map<string, string>()
    for (const [id, title] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof title === 'string') map.set(id, title)
    }
    return map
  } catch {
    return new Map()
  }
}

function saveSaved(saved: Map<string, string>): void {
  try {
    window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(Object.fromEntries(saved)))
  } catch {
    return
  }
}

function saveReadIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify([...ids]))
  } catch {
    return
  }
}

export function TopicList({
  topics,
  totalAnyTopics,
}: {
  topics: readonly TopicListItem[]

  totalAnyTopics?: number
}) {
  const [readIds, setReadIds] = useState<Set<string>>(new Set())

  const [saved, setSaved] = useState<Map<string, string>>(new Map())
  const [onlySaved, setOnlySaved] = useState(false)

  const [platformFilter, setPlatformFilter] = useState('')
  const [hideRead, setHideRead] = useState(false)

  const [showNewOnly, setShowNewOnly] = useState(false)

  const [rangeHours, setRangeHours] = useState(0)

  const [density, setDensity] = useState<Density>('comfortable')

  const [personalization, setPersonalization] = useState<Personalization>(emptyPersonalization())
  const [onlyFollowed, setOnlyFollowed] = useState(false)

  const listRef = useRef<HTMLOListElement>(null)

  const filtersHydrated = useRef(false)

  const [openedAt, setOpenedAt] = useState<number | null>(null)

  const [previousVisit, setPreviousVisit] = useState<number | null>(null)

  useEffect(() => {
    setReadIds(loadReadIds())
    setSaved(loadSaved())
    setDensity(loadDensity())
    setPersonalization(readPersonalization(window.localStorage))

    const params = new URLSearchParams(window.location.search)
    const initialRange = Number(params.get('range') ?? '0')
    if ([0, 24, 72, 168].includes(initialRange)) setRangeHours(initialRange)
    const initialPlatform = params.get('platform')
    if (initialPlatform !== null) setPlatformFilter(initialPlatform)
    setOnlyFollowed(params.get('followed') === '1')
    setHideRead(params.get('hideRead') === '1')
    filtersHydrated.current = true
    const stored = window.localStorage.getItem(VISIT_STORAGE_KEY)
    const previous = stored === null ? Number.NaN : Number(stored)
    if (Number.isFinite(previous) && previous > 0) {
      setPreviousVisit(previous)
    }
    try {
      window.localStorage.setItem(VISIT_STORAGE_KEY, String(Math.floor(Date.now() / 1000)))
    } catch {
      return
    }
  }, [])

  const newIds = useMemo(() => newTopicIds(topics, previousVisit), [topics, previousVisit])

  useEffect(() => {
    const sync = (): void => {
      setPersonalization(readPersonalization(window.localStorage))
    }
    window.addEventListener(PERSONALIZATION_EVENT, sync)
    return () => {
      window.removeEventListener(PERSONALIZATION_EVENT, sync)
    }
  }, [])

  const toggleRead = (id: string): void => {
    setReadIds((previous) => {
      const next = new Set(previous)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      saveReadIds(next)
      return next
    })
  }

  const toggleSaved = (topic: TopicListItem): void => {
    setSaved((previous) => {
      const next = new Map(previous)
      if (next.has(topic.id)) {
        next.delete(topic.id)
      } else {
        next.set(topic.id, topic.title)
      }
      saveSaved(next)
      return next
    })
  }

  const readCount = topics.filter((topic) => readIds.has(topic.id)).length

  const platformOptions = useMemo(() => platformOptionsFrom(topics), [topics])

  useEffect(() => {
    setOpenedAt(Math.floor(Date.now() / 1000))
  }, [])

  useEffect(() => {
    const key = scrollStorageKey(window.location.pathname)
    const saved = Number(window.sessionStorage.getItem(key) ?? '0')
    if (Number.isFinite(saved) && saved > 0) window.scrollTo(0, saved)
    let frame = 0
    const save = (): void => {
      frame = 0
      try {
        window.sessionStorage.setItem(key, String(window.scrollY))
      } catch {
        return
      }
    }
    const onScroll = (): void => {
      if (frame === 0) frame = window.requestAnimationFrame(save)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame !== 0) window.cancelAnimationFrame(frame)
    }
  }, [])

  const onListKeyDown = (event: React.KeyboardEvent<HTMLOListElement>): void => {
    const target = event.target as HTMLElement
    if (target.closest('input, select, textarea, button, a') !== null) return
    const items = Array.from(listRef.current?.querySelectorAll<HTMLElement>('li[data-topic-index]') ?? [])
    if (items.length === 0) return
    const current = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'j' || event.key === 'k') {
      event.preventDefault()
      items[nextListIndex(current, items.length, event.key === 'j' ? 1 : -1)]?.focus()
      return
    }
    if (current < 0) return
    const item = items[current]
    if (item === undefined) return
    if (event.key === 'Enter') {
      event.preventDefault()
      item.querySelector<HTMLAnchorElement>('a[href^="/topics/"]')?.click()
      return
    }
    if (event.key === 's') {
      event.preventDefault()
      item.querySelector<HTMLButtonElement>('button[aria-label="收藏"], button[aria-label="取消收藏"]')?.click()
      return
    }
    if (event.key === 'f' || event.key === 'm') {
      event.preventDefault()
      const id = item.dataset.topicId
      if (id !== undefined) {
        const next = togglePersonalization(
          personalization,
          event.key === 'f' ? 'follow' : 'mute',
          'topic',
          id,
        )
        writePersonalization(window.localStorage, next)
        setPersonalization(next)
        window.dispatchEvent(new Event(PERSONALIZATION_EVENT))
      }
      return
    }
    if (event.key === 'o') {
      event.preventDefault()
      const href = item.querySelector<HTMLAnchorElement>('a[href^="/topics/"]')?.href
      if (href !== undefined && href.startsWith(window.location.origin + '/')) {
        window.open(href, '_blank', 'noopener')
      }
      return
    }
    if (event.key === 'c') {
      event.preventDefault()
      const href = item.querySelector<HTMLAnchorElement>('a[href^="/topics/"]')?.href
      if (href !== undefined) void navigator.clipboard?.writeText(href).catch(() => undefined)
      return
    }
    if (event.key === 'Escape') (document.activeElement as HTMLElement | null)?.blur()
  }

  const visible = useMemo(() => {
    const personalized = filterPersonalized(
      topics.map((topic) => ({
        topic,
        id: topic.id,
        sources: topic.platforms.map((platform) => platform.id),
      })),
      personalization,
      { onlyFollowed },
    ).map((entry) => entry.topic)
    return visibleTopics(personalized, {
      hideRead,
      readIds,
      newIds,
      showNewOnly,
      savedIds: saved,
      onlySaved,
      platformId: platformFilter,
      rangeHours,
      openedAt,
    })
  }, [
    topics,
    personalization,
    onlyFollowed,
    readIds,
    hideRead,
    showNewOnly,
    newIds,
    onlySaved,
    saved,
    platformFilter,
    rangeHours,
    openedAt,
  ])

  const followedCount = useMemo(
    () =>
      topics.filter((topic) =>
        matchPersonalization(
          { id: topic.id, sources: topic.platforms.map((platform) => platform.id) },
          personalization,
        ).followed,
      ).length,
    [topics, personalization],
  )
  const mutedCount = useMemo(
    () =>
      topics.filter((topic) =>
        matchPersonalization(
          { id: topic.id, sources: topic.platforms.map((platform) => platform.id) },
          personalization,
        ).muted,
      ).length,
    [topics, personalization],
  )

  const markVisibleRead = (value: boolean): void => {
    setReadIds((previous) => {
      const next = new Set(previous)
      for (const topic of visible) {
        if (value) next.add(topic.id)
        else next.delete(topic.id)
      }
      saveReadIds(next)
      return next
    })
  }

  useEffect(() => {
    if (!filtersHydrated.current) return
    const params = new URLSearchParams(window.location.search)
    const apply = (key: string, value: string | null): void => {
      if (value === null || value === '') params.delete(key)
      else params.set(key, value)
    }
    apply('range', rangeHours === 0 ? null : String(rangeHours))
    apply('platform', platformFilter === '' ? null : platformFilter)
    apply('followed', onlyFollowed ? '1' : null)
    apply('hideRead', hideRead ? '1' : null)
    apply('saved', onlySaved ? '1' : null)
    const search = params.toString()
    window.history.replaceState(null, '', search === '' ? window.location.pathname : '?' + search)
  }, [rangeHours, platformFilter, onlyFollowed, hideRead, onlySaved])

  const offBoardSaved = useMemo(() => {
    const visibleIds = new Set(visible.map((topic) => topic.id))
    return [...saved.entries()].filter(([id]) => !visibleIds.has(id))
  }, [visible, saved])

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-500">
        <span>
          已读 {readCount} / {topics.length}
          {rangeHours > 0 && openedAt !== null ? ' · 当前显示 ' + String(visible.length) + ' 个' : ''}
        </span>
        <label className="flex cursor-pointer items-center gap-1.5 select-none">
          <input
            type="checkbox"
            checked={hideRead}
            onChange={(event) => {
              setHideRead(event.target.checked)
            }}
            className="accent-neutral-500"
          />
          隐藏已读
        </label>
        {previousVisit === null ? null : (
          <label className="flex cursor-pointer items-center gap-1.5 select-none">
            <input
              type="checkbox"
              checked={showNewOnly}
              onChange={(event) => {
                setShowNewOnly(event.target.checked)
              }}
              className="accent-neutral-500"
            />
            只看新的（{newIds.size}）
          </label>
        )}
        {saved.size > 0 ? (
          <label className="flex cursor-pointer items-center gap-1.5 select-none">
            <input
              type="checkbox"
              checked={onlySaved}
              onChange={(event) => {
                setOnlySaved(event.target.checked)
              }}
              className="accent-neutral-500"
            />
            只看收藏（{saved.size}）
          </label>
        ) : null}
        {followedCount > 0 || onlyFollowed ? (
          <label className="flex cursor-pointer items-center gap-1.5 select-none">
            <input
              type="checkbox"
              checked={onlyFollowed}
              onChange={(event) => {
                setOnlyFollowed(event.target.checked)
              }}
              className="accent-neutral-500"
            />
            只看关注（{followedCount}）
          </label>
        ) : null}
        {mutedCount > 0 ? <span>已屏蔽 {mutedCount}</span> : null}
        <button
          type="button"
          onClick={() => {
            markVisibleRead(true)
          }}
          className="rounded border border-neutral-800 px-2 py-1 hover:text-neutral-300"
        >
          当前页全部已读
        </button>
        <button
          type="button"
          onClick={() => {
            markVisibleRead(false)
          }}
          className="rounded border border-neutral-800 px-2 py-1 hover:text-neutral-300"
        >
          当前页全部未读
        </button>
        <label className="flex items-center gap-1.5">
          首发
          <select
            value={rangeHours}
            onChange={(event) => {
              setRangeHours(Number(event.target.value))
            }}
            className="border border-neutral-800 bg-neutral-950 px-1.5 py-0.5 text-xs text-neutral-300"
          >
            <option value={0}>不限</option>
            <option value={24}>近 24 小时</option>
            <option value={72}>近 3 天</option>
            <option value={168}>近 7 天</option>
          </select>
        </label>
        {platformOptions.length > 1 ? (
          <label className="flex items-center gap-1.5">
            平台
            <select
              value={platformFilter}
              onChange={(event) => {
                setPlatformFilter(event.target.value)
              }}
              className="border border-neutral-800 bg-neutral-950 px-1.5 py-0.5 text-xs text-neutral-300"
            >
              <option value="">全部</option>
              {platformOptions.map((platform) => (
                <option key={platform.id} value={platform.id}>
                  {platform.name}（{platform.count}）
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <span className="flex items-center gap-1" role="group" aria-label="列表密度">
          <span className="text-neutral-600">密度</span>
          <button
            type="button"
            aria-pressed={density === 'comfortable'}
            onClick={() => {
              setDensity('comfortable')
              saveDensity('comfortable')
            }}
            className={
              'rounded px-1.5 py-0.5 ' +
              (density === 'comfortable'
                ? 'bg-neutral-800 text-neutral-100'
                : 'text-neutral-500 hover:text-neutral-300')
            }
          >
            舒适
          </button>
          <button
            type="button"
            aria-pressed={density === 'compact'}
            onClick={() => {
              setDensity('compact')
              saveDensity('compact')
            }}
            className={
              'rounded px-1.5 py-0.5 ' +
              (density === 'compact'
                ? 'bg-neutral-800 text-neutral-100'
                : 'text-neutral-500 hover:text-neutral-300')
            }
          >
            紧凑
          </button>
        </span>
        {readCount > 0 ? (
          <button
            type="button"
            onClick={() => {
              setReadIds(new Set())
              saveReadIds(new Set())
            }}
            className="text-neutral-600 hover:text-neutral-300"
          >
            清空已读
          </button>
        ) : null}
      </div>

      {onlySaved && offBoardSaved.length > 0 ? (

        <section className="mt-6 rounded-md border border-dashed border-neutral-800 p-4">
          <h2 className="text-xs font-medium uppercase tracking-wide text-neutral-500">
            收藏里不在当前列表（{offBoardSaved.length}）
          </h2>
          <p className="mt-1 text-xs text-neutral-600">
            它们多半已经退场或掉出榜单；话题页仍然可以打开。
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {offBoardSaved.map(([id, title]) => (
              <li key={id}>
                <Link href={'/topics/' + id} className="text-neutral-300 hover:text-white">
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {visible.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          { }
          {emptyBoardMessage(topics, {
            hideRead,
            readIds,
            newIds,
            showNewOnly,
            savedIds: saved,
            onlySaved,
            platformId: platformFilter,
            rangeHours,
            openedAt,
          }, totalAnyTopics)}
        </p>
      ) : (
        <>
        <p className="print-hide mb-2 text-xs text-neutral-600">
          键盘：j / k 移动 · Enter 打开 · s 收藏 · o 新窗口 · c 复制链接
        </p>
        <ol
          ref={listRef}
          className="divide-y divide-neutral-900"
          data-density={density}
          onKeyDown={onListKeyDown}
        >
          {visible.map((topic, index) => {
            const isRead = readIds.has(topic.id)
            const isNew = newIds.has(topic.id)
            return (
              <li
                key={topic.id}
                data-topic-index={index}
                data-topic-id={topic.id}
                tabIndex={-1}
                className={'py-4 outline-none focus-visible:bg-neutral-900/40 ' + (isRead ? 'opacity-45' : '')}
              >
                <div className="flex items-start gap-3">
                  <Link href={'/topics/' + topic.id} className="group block flex-1">
                    <h2 className="text-base font-medium leading-snug text-neutral-100 group-hover:text-white">
                      {isNew ? (
                        <span className="mr-2 rounded bg-emerald-900/40 px-1.5 py-0.5 align-middle text-xs font-normal text-emerald-400">
                          新
                        </span>
                      ) : null}
                      {topic.title}
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
                      <span className="tabular text-neutral-400">
                        {topic.platformCount} 个平台
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular">归一化热度 {topic.heat.toFixed(1)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{topic.ageLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular">score {topic.score.toFixed(2)}</span>
                    </p>
                    {topic.platforms.length > 0 ? (
                      <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                        {topic.platforms.slice(0, 4).map((platform) => (
                          <Link
                            key={platform.id}
                            href={'/source/' + platform.id}
                            className="rounded border border-neutral-900 px-1.5 py-0.5 text-neutral-500 hover:border-neutral-700 hover:text-neutral-300"
                          >
                            {platform.name}
                          </Link>
                        ))}
                        {topic.platforms.length > 4 ? (
                          <span className="px-1 py-0.5 text-neutral-600">
                            +{topic.platforms.length - 4}
                          </span>
                        ) : null}
                      </p>
                    ) : null}
                  </Link>
                  <div className="mt-1 flex shrink-0 items-center gap-1">
                    <PersonalizationButtons dimension="topic" id={topic.id} compact />
                    <button
                      type="button"
                      onClick={() => {
                        toggleSaved(topic)
                      }}
                      aria-pressed={saved.has(topic.id)}
                      aria-label={saved.has(topic.id) ? '取消收藏' : '收藏'}
                      title={saved.has(topic.id) ? '取消收藏' : '收藏（稍后读）'}
                      className={
                        saved.has(topic.id)
                          ? 'rounded border border-amber-900/60 px-2 py-0.5 text-xs text-amber-500 hover:border-amber-700'
                          : 'rounded border border-neutral-900 px-2 py-0.5 text-xs text-neutral-600 hover:border-neutral-700 hover:text-neutral-300'
                      }
                    >
                      {saved.has(topic.id) ? '★' : '☆'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleRead(topic.id)
                      }}
                      aria-pressed={isRead}
                      aria-label={isRead ? '标记为未读' : '标记为已读'}
                      className="rounded border border-neutral-900 px-2 py-0.5 text-xs text-neutral-600 hover:border-neutral-700 hover:text-neutral-300"
                    >
                      {isRead ? '未读' : '已读'}
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
        </>
      )}

    </>
  )
}
