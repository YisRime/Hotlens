'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import {
  countNewMatches,
  loadSavedSearches,
  markSearchSeen,
  removeSavedSearch,
  savedSearchHref,
  storeSavedSearches,
  type SavedSearch,
  type SavedSearchEntry,
} from '../src/saved-searches'

interface IndexPayload {
  readonly entries?: readonly SavedSearchEntry[]
}

export function SavedSearchesPanel() {
  const [searches, setSearches] = useState<readonly SavedSearch[]>([])
  const [entries, setEntries] = useState<readonly SavedSearchEntry[] | null>(null)
  const [now] = useState(() => Math.floor(Date.now() / 1000))

  useEffect(() => {
    const stored = loadSavedSearches(window.localStorage)
    setSearches(stored)
    if (stored.length === 0) return
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? ''
    fetch(base + '/search-index.json')
      .then((response) => (response.ok ? (response.json() as Promise<IndexPayload>) : null))
      .then((payload) => {
        setEntries(Array.isArray(payload?.entries) ? (payload.entries as SavedSearchEntry[]) : [])
      })
      .catch(() => {
        setEntries([])
      })
  }, [])

  if (searches.length === 0) return null

  const remove = (id: string): void => {
    const next = removeSavedSearch(searches, id)
    setSearches(next)
    storeSavedSearches(window.localStorage, next)
  }

  const see = (id: string): void => {
    const next = markSearchSeen(searches, id, now)
    setSearches(next)
    storeSavedSearches(window.localStorage, next)
  }

  return (
    <section className="mb-6 border-y border-neutral-900 py-4" aria-label="保存的搜索">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-medium text-neutral-300">保存的搜索</h2>
        <span className="text-xs text-neutral-600">只存本机，不同步</span>
      </div>
      <ul className="mt-3 space-y-2">
        {searches.map((search) => {
          const unread = entries === null ? null : countNewMatches(entries, search, now)
          return (
            <li key={search.id} className="flex items-center justify-between gap-3 text-sm">
              <Link
                href={savedSearchHref(search)}
                onClick={() => {
                  see(search.id)
                }}
                className="truncate text-neutral-300 hover:text-white"
              >
                {search.name}
              </Link>
              <span className="flex shrink-0 items-center gap-3 text-xs">
                <span className={unread === 0 ? 'text-neutral-600' : 'text-amber-400'}>
                  {unread === null ? '统计中' : String(unread) + ' 条新'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    remove(search.id)
                  }}
                  aria-label={'删除保存的搜索：' + search.name}
                  className="text-neutral-600 hover:text-neutral-300"
                >
                  删除
                </button>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
