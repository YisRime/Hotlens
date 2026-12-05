'use client'

import { useEffect, useState } from 'react'

import { parseTheme, THEME_STORAGE_KEY, type Theme } from '../src/theme'

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('dark')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const stored = parseTheme(window.localStorage.getItem(THEME_STORAGE_KEY))
    setTheme(stored)
    document.documentElement.dataset.theme = stored
    setReady(true)
  }, [])

  const toggle = (): void => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    document.documentElement.dataset.theme = next
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      setTheme(next)
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
      data-ready={ready ? 'true' : 'false'}
      className="rounded border border-neutral-800 px-2 py-1 text-xs text-neutral-400 hover:text-neutral-100"
    >
      {theme === 'dark' ? '浅色' : '深色'}
    </button>
  )
}
