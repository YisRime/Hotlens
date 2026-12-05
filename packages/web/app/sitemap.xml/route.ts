import { renderSitemap, type SitemapEntry } from '@hotlens/core'
import {
  countBoardTopics,
  countDigests,
  countStreamItems,
  listCategories,
  listDigests,
  listEveryTopicRef,
  listSources,
  listTopicDays,
} from '@hotlens/database'

import { getDatabase } from '../../src/db'
import { COLLECTION_PAGE_SIZE, listCollections } from '../../src/collections'
import { siteUrl } from '../../src/site-url'
import { DAYS_PAGE_SIZE } from '../../src/static-pages'

export const dynamic = 'force-static'

const DIGEST_PAGE_SIZE = 20
const TOPIC_PAGE_SIZE = 50
const STREAM_PAGE_SIZE = 60

export function GET(): Response {
  const database = getDatabase()
  const base = siteUrl()
  const entries: SitemapEntry[] = []

  const page = (path: string, lastmod?: number): void => {
    entries.push(lastmod === undefined ? { loc: base + path } : { loc: base + path, lastmod })
  }

  for (const path of [
    '/',
    '/topics',
    '/tags',
    '/collections',
    '/categories',
    '/sources',
    '/faded',
    '/about',

    '/sorted/heat',
    '/sorted/time',
    '/stream',
    '/search',
    '/health',
    '/stats',
    '/runs',
    '/days',
    '/digests',
    '/digests/weekly',
    '/my-digest',
    '/data',
  ]) {
    page(path)
  }

  const topicPages = Math.max(
    1,
    Math.ceil(countBoardTopics(database, 'any') / TOPIC_PAGE_SIZE),
  )
  for (let index = 2; index <= topicPages; index += 1) {
    page('/topics/page/' + String(index))
  }

  const streamPages = Math.max(1, Math.ceil(countStreamItems(database) / STREAM_PAGE_SIZE))
  for (let index = 2; index <= streamPages; index += 1) {
    page('/stream/page/' + String(index))
  }

  for (const collection of listCollections(database)) {
    page('/collections/' + collection.slug)
    const pages = Math.max(1, Math.ceil(collection.topics.length / COLLECTION_PAGE_SIZE))
    for (let index = 2; index <= pages; index += 1) {
      page('/collections/' + collection.slug + '/page/' + String(index))
    }
  }

  for (const category of listCategories(database)) {
    page('/category/' + category.slug)
  }
  for (const source of listSources(database)) {
    page('/source/' + source.id)
  }

  for (const ref of listEveryTopicRef(database)) {
    page('/topics/' + ref.id, ref.lastSeenAt)
  }

  const allDays = listTopicDays(database)
  const dayPages = Math.max(1, Math.ceil(allDays.length / DAYS_PAGE_SIZE))
  for (let index = 2; index <= dayPages; index += 1) {
    page('/days/page/' + String(index))
  }
  for (const day of allDays) {
    page('/days/' + day.day)
  }

  const archivePages = Math.max(1, Math.ceil(countDigests(database) / DIGEST_PAGE_SIZE))
  for (let index = 2; index <= archivePages; index += 1) {
    page('/digests/archive/' + String(index))
  }
  for (const digest of listDigests(database, 500, 0)) {
    page('/digests/' + String(digest.id), digest.endedAt)
  }

  return new Response(renderSitemap(entries), {
    headers: { 'content-type': 'application/xml; charset=utf-8' },
  })
}
