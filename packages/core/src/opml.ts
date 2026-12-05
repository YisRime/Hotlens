export interface OpmlSource {
  readonly name: string
  readonly url: string

  readonly category: string
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function renderOpml(sources: readonly OpmlSource[], title = 'HotLens 订阅源'): string {
  const groups = new Map<string, OpmlSource[]>()
  for (const source of sources) {
    const list = groups.get(source.category) ?? []
    list.push(source)
    groups.set(source.category, list)
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    '    <title>' + escapeXml(title) + '</title>',
    '  </head>',
    '  <body>',
  ]

  for (const [category, list] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    lines.push('    <outline text="' + escapeXml(category) + '" title="' + escapeXml(category) + '">')
    for (const source of list) {
      lines.push(
        '      <outline type="rss" text="' +
          escapeXml(source.name) +
          '" title="' +
          escapeXml(source.name) +
          '" xmlUrl="' +
          escapeXml(source.url) +
          '"/>',
      )
    }
    lines.push('    </outline>')
  }

  lines.push('  </body>', '</opml>')
  return lines.join('\n') + '\n'
}
