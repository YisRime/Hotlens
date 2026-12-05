'use client'

import { useRef, useState } from 'react'

import { applyLocalState, collectLocalState, parseLocalState } from '../src/local-state'

export function LocalData() {
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')

  const exportFile = (): void => {
    const bundle = collectLocalState((key) => {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    })
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'hotlens-local-state.json'
    anchor.click()
    URL.revokeObjectURL(url)
    setMessage('已导出本机状态')
  }

  const importFile = async (file: File): Promise<void> => {
    const parsed = parseLocalState(await file.text())
    if (!parsed.ok) {
      setMessage('导入失败：' + parsed.message)
      return
    }
    try {
      const count = applyLocalState(parsed.bundle, (key, value) => {
        if (value === '') window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, value)
      })
      setMessage('已导入 ' + String(count) + ' 项，正在刷新')
      window.setTimeout(() => window.location.reload(), 300)
    } catch {
      setMessage('导入失败：浏览器禁止写入本地存储')
    }
  }

  return (
    <details className="relative text-xs text-neutral-500">
      <summary className="cursor-pointer select-none hover:text-neutral-300">本机数据</summary>
      <div className="absolute right-0 z-30 mt-2 w-56 space-y-2 rounded border border-neutral-800 bg-neutral-900 p-3 shadow-lg">
        <button type="button" onClick={exportFile} className="block hover:text-neutral-200">
          导出已读 / 收藏 / 搜索 / 关注
        </button>
        <button type="button" onClick={() => input.current?.click()} className="block hover:text-neutral-200">
          导入 JSON 恢复
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json"
          className="sr-only"
          aria-label="选择本机状态 JSON 文件"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) void importFile(file)
            event.target.value = ''
          }}
        />
        {message !== '' ? (
          <p role="status" className="text-neutral-400">
            {message}
          </p>
        ) : null}
      </div>
    </details>
  )
}
