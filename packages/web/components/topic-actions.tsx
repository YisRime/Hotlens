'use client'

import { useEffect, useState } from 'react'

import { copyTextWithFallback } from '../src/clipboard'

const READ_STORAGE_KEY = 'hotlens.readTopics'
const SAVED_STORAGE_KEY = 'hotlens.savedTopics'

export function TopicActions({ topicId, title }: { topicId: string; title: string }) {
  const [ready, setReady] = useState(false)
  const [read, setRead] = useState(false)
  const [saved, setSaved] = useState(false)

  const [copied, setCopied] = useState(false)

  useEffect(() => {
    try {
      const rawRead = window.localStorage.getItem(READ_STORAGE_KEY)
      const parsedRead: unknown = rawRead === null ? [] : JSON.parse(rawRead)
      setRead(Array.isArray(parsedRead) ? parsedRead.includes(topicId) : false)

      const rawSaved = window.localStorage.getItem(SAVED_STORAGE_KEY)
      const parsedSaved: unknown = rawSaved === null ? {} : JSON.parse(rawSaved)
      const isObject = parsedSaved !== null && typeof parsedSaved === 'object' && !Array.isArray(parsedSaved)
      setSaved(isObject && topicId in (parsedSaved as Record<string, unknown>))
    } catch {
      setReady(true)
    }
  }, [topicId])

  const copyLink = (): void => {

    const url = window.location.origin + window.location.pathname

    void copyTextWithFallback(url, '复制这个链接').then((mode) => {
      if (mode !== 'copied') return
      setCopied(true)
      window.setTimeout(() => {
        setCopied(false)
      }, 800)
    })
  }

  const toggleRead = (): void => {
    const next = !read
    setRead(next)
    try {
      const rawRead = window.localStorage.getItem(READ_STORAGE_KEY)
      const parsedRead: unknown = rawRead === null ? [] : JSON.parse(rawRead)
      const ids = new Set(Array.isArray(parsedRead) ? parsedRead.filter((id): id is string => typeof id === 'string') : [])
      if (next) ids.add(topicId)
      else ids.delete(topicId)
      window.localStorage.setItem(READ_STORAGE_KEY, JSON.stringify([...ids]))
    } catch {
      setRead(next)
    }
  }

  const toggleSaved = (): void => {
    const next = !saved
    setSaved(next)
    try {
      const rawSaved = window.localStorage.getItem(SAVED_STORAGE_KEY)
      const parsedSaved: unknown = rawSaved === null ? {} : JSON.parse(rawSaved)
      const map = new Map<string, string>()
      if (parsedSaved !== null && typeof parsedSaved === 'object' && !Array.isArray(parsedSaved)) {
        for (const [id, value] of Object.entries(parsedSaved as Record<string, unknown>)) {
          if (typeof value === 'string') map.set(id, value)
        }
      }
      if (next) map.set(topicId, title)
      else map.delete(topicId)
      window.localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(Object.fromEntries(map)))
    } catch {
      setSaved(next)
    }
  }

  return (

    <div className="print-hide mt-3 flex flex-wrap gap-2 text-xs" data-ready={ready ? 'yes' : 'no'}>
      <button
        type="button"
        onClick={toggleSaved}
        aria-pressed={saved}
        className={
          saved
            ? 'rounded border border-amber-700/60 px-2 py-1 text-amber-300'
            : 'rounded border border-neutral-800 px-2 py-1 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'
        }
      >
        {saved ? '已收藏' : '收藏'}
      </button>
      <button
        type="button"
        onClick={copyLink}
        className={
          copied
            ? 'rounded border border-neutral-600 px-2 py-1 text-neutral-200'
            : 'rounded border border-neutral-800 px-2 py-1 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'
        }
      >
        {copied ? '已复制' : '复制链接'}
      </button>
      <button
        type="button"
        onClick={toggleRead}
        aria-pressed={read}
        className={
          read
            ? 'rounded border border-emerald-800/60 px-2 py-1 text-emerald-300'
            : 'rounded border border-neutral-800 px-2 py-1 text-neutral-400 hover:border-neutral-600 hover:text-neutral-200'
        }
      >
        {read ? '已读' : '标记已读'}
      </button>
    </div>
  )
}
