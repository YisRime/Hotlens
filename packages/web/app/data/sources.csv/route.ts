import { sourcesToCsv } from '@hotlens/core'
import { listSourceSummaries } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

export const dynamic = 'force-static'

export function GET(): Response {
  const sources = listSourceSummaries(getDatabase())
  return new Response(sourcesToCsv(sources), {
    headers: { 'content-type': 'text/csv; charset=utf-8' },
  })
}
