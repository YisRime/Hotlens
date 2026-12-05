'use client'

import { useMemo, useState } from 'react'

import { DigestList, type DigestRow } from './digest-list'

interface SearchableDigest extends DigestRow {
  readonly markdown: string
}

export function DigestFilter({
  digests,
  total,
  newCounts,
}: {
  digests: readonly SearchableDigest[]
  total: number
  newCounts?: ReadonlyMap<number, number>
}) {
  const [term, setTerm] = useState('')
  const query = term.trim().toLowerCase()
  const filtered = useMemo(() => {
    if (query === '') return digests
    return digests.filter((digest) => {
      const date = new Date(digest.endedAt * 1000).toLocaleDateString('zh-CN')
      return (
        digest.markdown.toLowerCase().includes(query) ||
        date.includes(query) ||
        (digest.window === 'weekly' ? '周报' : '日报').includes(query)
      )
    })
  }, [digests, query])

  return (
    <>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
        }}
      >
        <label htmlFor="digest-q" className="sr-only">
          按关键词过滤日报
        </label>
        <input
          id="digest-q"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="过滤本页日报，例如：AI"
          className="min-w-0 flex-1 rounded border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-200 placeholder:text-neutral-500"
          aria-describedby="digest-q-help"
        />
        {term !== '' ? (
          <button
            type="button"
            onClick={() => setTerm('')}
            className="rounded border border-neutral-700 px-3 py-2 text-sm text-neutral-300 hover:text-white"
          >
            清除
          </button>
        ) : null}
      </form>
      <p id="digest-q-help" className="mt-2 text-xs text-neutral-500" aria-live="polite">
        {query === ''
          ? '共 ' + String(total) + ' 份 · 本页 ' + String(digests.length) + ' 份'
          : '本页命中 ' + String(filtered.length) + ' 份（关键词只过滤当前页）'}
      </p>
      {filtered.length === 0 ? (
        <p className="mt-6 rounded-md border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
          本页没有匹配的日报；翻页或换个关键词。
        </p>
      ) : (
        <DigestList
          items={filtered}
          page={1}
          total={query === '' ? total : filtered.length}
          newCounts={newCounts}
          showPager={query === ''}
        />
      )}
    </>
  )
}
