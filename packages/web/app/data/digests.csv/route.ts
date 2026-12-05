import { digestsToCsv } from '@hotlens/core'
import { countStringArray } from '@hotlens/util'
import { listDigests } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

const DIGESTS_CSV_LIMIT = 1000

export const dynamic = 'force-static'

export function GET(): Response {
  const rows = listDigests(getDatabase(), DIGESTS_CSV_LIMIT).map((row) => {
    const topicCount = countStringArray(row.topicIds)
    return {
      id: row.id,
      window: row.window,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      topicCount,
      pushedTo: row.pushedTo ?? '',
      createdAt: row.createdAt,
    }
  })
  return new Response(digestsToCsv(rows), {
    headers: { 'content-type': 'text/csv; charset=utf-8' },
  })
}
