'use client'

import { useEffect, useState, type ReactNode } from 'react'

const READ_ITEMS_KEY = 'hotlens.readItems'
const MAX_READ_ITEMS = 5_000

function loadReadItems(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_ITEMS_KEY)
    if (raw === null) return new Set()
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is string => typeof id === 'string'))
  } catch {
    return new Set()
  }
}

export function ItemReadLink({
  itemId,
  href,
  className,
  children,
}: {
  readonly itemId: string
  readonly href: string
  readonly className?: string
  readonly children: ReactNode
}) {
  const [read, setRead] = useState(false)

  useEffect(() => {
    setRead(loadReadItems().has(itemId))
  }, [itemId])

  const markRead = (): void => {
    if (read) return
    try {
      const ids = loadReadItems()
      ids.add(itemId)
      const trimmed = [...ids].slice(-MAX_READ_ITEMS)
      window.localStorage.setItem(READ_ITEMS_KEY, JSON.stringify(trimmed))
    } catch {
      setRead(true)
    }
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      onClick={markRead}
      className={(className ?? '') + (read ? ' text-neutral-500' : '')}
      data-read={read ? 'true' : undefined}
    >
      {children}
      {read ? (
        <span className="ml-2 rounded bg-neutral-800 px-1.5 py-0.5 align-middle text-xs font-normal text-neutral-400">
          已读
        </span>
      ) : null}
    </a>
  )
}
