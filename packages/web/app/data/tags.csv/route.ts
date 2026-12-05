import { tagsToCsv } from '@hotlens/core'
import { listTagCounts } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

export const dynamic = 'force-static'

export function GET(): Response {
  const tags = listTagCounts(getDatabase())
  return new Response(tagsToCsv(tags), {
    headers: { 'content-type': 'text/csv; charset=utf-8' },
  })
}
