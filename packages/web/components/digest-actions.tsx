'use client'

import { useState } from 'react'

import { copyTextWithFallback } from '../src/clipboard'

export function DigestActions({ markdown, digestId }: { markdown: string; digestId: number }) {
  const [status, setStatus] = useState<string | null>(null)

  return (

    <div className="print-hide mt-3 flex flex-wrap items-center gap-3 text-xs">
      <button
        type="button"
        onClick={() => {
          void copyTextWithFallback(markdown, '复制日报 Markdown').then((mode) => {
            setStatus(mode === 'copied' ? '已复制 Markdown' : '请手动复制（浏览器不允许写入剪贴板）')
          })
        }}
        className="rounded border border-neutral-800 px-2 py-1 text-neutral-300 hover:border-neutral-600 hover:text-neutral-100"
      >
        复制 Markdown
      </button>
      <button
        type="button"
        onClick={() => {

          const container = document.querySelector('.digest-markdown')
          const body = container === null ? '' : container.innerHTML
          const html =
            '<!doctype html>\n<html lang="zh-CN">\n<head><meta charset="utf-8"><title>HotLens 日报 #' +
            String(digestId) +
            '</title><style>body{max-width:46rem;margin:2rem auto;padding:0 1rem;font:16px/1.7 system-ui,sans-serif;color:#111}a{color:#0366d6}</style></head>\n<body>\n' +
            body +
            '\n</body>\n</html>\n'
          const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
          const link = document.createElement('a')
          link.href = url
          link.download = 'digest-' + String(digestId) + '.html'
          link.click()
          URL.revokeObjectURL(url)
          setStatus('已生成 HTML')
        }}
        className="rounded border border-neutral-800 px-2 py-1 text-neutral-300 hover:border-neutral-600 hover:text-neutral-100"
      >
        下载 HTML
      </button>
      {status === null ? null : (
        <span role="status" className="text-neutral-500">
          {status}
        </span>
      )}
    </div>
  )
}
