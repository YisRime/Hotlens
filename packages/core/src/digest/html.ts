const MAX_HTML_INPUT = 200_000

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function renderInline(text: string): string {
  const escaped = escapeHtml(text)
  const bolded = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  return bolded.replace(
    /(https?:\/\/[^\s<]+)/g,
    '<a href="$1" target="_blank" rel="noreferrer noopener">$1</a>',
  )
}

const HEADING_PATTERN = /^(#{1,3})\s+(.*)$/

export function renderDigestHtml(
  markdown: string,
  options: { readonly headingOffset?: number } = {},
): string {
  const source = markdown.slice(0, MAX_HTML_INPUT)
  const lines = source.split('\n')

  const html: string[] = []
  let inList = false

  const closeList = (): void => {
    if (inList) {
      html.push('</ul>')
      inList = false
    }
  }

  for (const line of lines) {
    const trimmed = line.trim()

    if (trimmed === '') {
      closeList()
      continue
    }

    const heading = HEADING_PATTERN.exec(trimmed)
    if (heading !== null) {
      closeList()

      const level = Math.min(6, (heading[1]?.length ?? 1) + (options.headingOffset ?? 0))
      const text = heading[2] ?? ''
      html.push('<h' + String(level) + '>' + renderInline(text) + '</h' + String(level) + '>')
      continue
    }

    if (trimmed.startsWith('>')) {
      closeList()
      html.push('<blockquote>' + renderInline(trimmed.slice(1).trim()) + '</blockquote>')
      continue
    }

    if (trimmed.startsWith('- ') || trimmed === '-') {
      if (!inList) {
        html.push('<ul>')
        inList = true
      }
      html.push('<li>' + renderInline(trimmed.slice(1).trim()) + '</li>')
      continue
    }

    closeList()
    html.push('<p>' + renderInline(trimmed) + '</p>')
  }

  closeList()
  return html.join('\n')
}
