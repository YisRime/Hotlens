import { load } from 'cheerio'

import type { Attachment, RawItem } from '@hotlens/util'

import { parseDateToUnixSeconds, truncateSummary } from '../text'

interface FeedEntry {
  readonly title: string
  readonly link: string
  readonly summary: string
  readonly publishedAt?: number

  readonly id?: string
  readonly categories?: readonly string[]
  readonly attachments?: readonly Attachment[]
}

function toAttachment(url: string, type?: string, sizeText?: string): Attachment | undefined {
  const trimmed = url.trim()
  if (trimmed === '') return undefined
  const mime = type?.trim() ?? ''
  const size = sizeText === undefined || sizeText.trim() === '' ? Number.NaN : Number(sizeText)
  return {
    url: trimmed,
    ...(mime === '' ? {} : { type: mime }),
    ...(Number.isInteger(size) && size >= 0 ? { size } : {}),
  }
}

export function parseFeedXml(sourceId: string, xml: string): RawItem[] {
  const $ = load(xml, { xml: true })
  const entries: FeedEntry[] = []

  $('item').each((_, element) => {
    const node = $(element)
    entries.push({
      title: node.find('title').first().text().trim(),
      link: node.find('link').first().text().trim(),
      summary: node.find('description').first().text(),
      publishedAt:
        parseDateToUnixSeconds(node.find('pubDate').first().text()) ??
        parseDateToUnixSeconds(node.find('dc\\:date').first().text()),
      id: node.find('guid').first().text().trim() || undefined,
      categories: node.find('category').map((__, category) => $(category).text().trim()).get(),
      attachments: (() => {
        const enclosure = node.find('enclosure').first()
        const attachment = toAttachment(
          enclosure.attr('url') ?? '',
          enclosure.attr('type'),
          enclosure.attr('length'),
        )
        return attachment === undefined ? [] : [attachment]
      })(),
    })
  })

  $('entry').each((_, element) => {
    const node = $(element)
    entries.push({
      title: node.find('title').first().text().trim(),
      link: node.find('link').first().attr('href')?.trim() ?? '',
      summary: node.find('summary').first().text() || node.find('content').first().text(),
      publishedAt:
        parseDateToUnixSeconds(node.find('published').first().text()) ??
        parseDateToUnixSeconds(node.find('updated').first().text()),
      id: node.find('id').first().text().trim() || undefined,
      categories: node.find('category').map((__, category) => $(category).attr('term') ?? '').get(),
      attachments: (() => {
        const enclosure = node.find('link[rel="enclosure"]').first()
        const attachment = toAttachment(
          enclosure.attr('href') ?? '',
          enclosure.attr('type'),
          enclosure.attr('length'),
        )
        return attachment === undefined ? [] : [attachment]
      })(),
    })
  })

  const raws: RawItem[] = []
  for (const entry of entries) {
    if (entry.title === '' || entry.link === '') continue
    const tags = (entry.categories ?? []).map((category) => category.trim()).filter((category) => category !== '').slice(0, 20)
    raws.push({
      sourceId,
      externalId: entry.id ?? entry.link,
      title: entry.title,
      url: entry.link,
      summary: truncateSummary(entry.summary),
      publishedAt: entry.publishedAt,
      ...(tags.length > 0 ? { tags } : {}),
      ...((entry.attachments ?? []).length > 0 ? { attachments: [...(entry.attachments ?? [])] } : {}),
    })
  }
  return raws
}

export function parseJsonFeed(sourceId: string, json: string): RawItem[] {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return []
  }
  if (data === null || typeof data !== 'object') return []
  const items = (data as { items?: unknown }).items
  if (!Array.isArray(items)) return []

  const raws: RawItem[] = []
  for (const value of items) {
    if (value === null || typeof value !== 'object') continue
    const item = value as Record<string, unknown>
    const title = typeof item.title === 'string' ? item.title.trim() : ''
    const url =
      typeof item.url === 'string'
        ? item.url.trim()
        : typeof item.external_url === 'string'
          ? item.external_url.trim()
          : ''
    if (title === '' || url === '') continue
    const id = typeof item.id === 'string' ? item.id.trim() : ''
    const content =
      typeof item.content_text === 'string'
        ? item.content_text
        : typeof item.summary === 'string'
          ? item.summary
          : ''
    const date =
      typeof item.date_published === 'string'
        ? item.date_published
        : typeof item.date_modified === 'string'
          ? item.date_modified
          : ''
    const tags = Array.isArray(item.tags)
      ? item.tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim() !== '').slice(0, 20)
      : []
    const attachments = Array.isArray(item.attachments)
      ? item.attachments
          .map((attachment) => {
            if (attachment === null || typeof attachment !== 'object') return undefined
            const record = attachment as Record<string, unknown>
            const attachmentUrl = typeof record.url === 'string' ? record.url : ''
            const mime = typeof record.mime_type === 'string' ? record.mime_type : undefined
            const size = typeof record.size_in_bytes === 'number' ? String(record.size_in_bytes) : undefined
            return toAttachment(attachmentUrl, mime, size)
          })
          .filter((attachment): attachment is Attachment => attachment !== undefined)
          .slice(0, 10)
      : []
    raws.push({
      sourceId,
      externalId: id === '' ? url : id,
      title,
      url,
      summary: truncateSummary(content),
      publishedAt: parseDateToUnixSeconds(date),
      ...(tags.length > 0 ? { tags } : {}),
      ...(attachments.length > 0 ? { attachments } : {}),
    })
  }
  return raws
}
