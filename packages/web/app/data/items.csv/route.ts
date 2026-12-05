import { itemsToCsv } from '@hotlens/core'
import { listStreamItems } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

const ITEMS_CSV_LIMIT = 5000

export const dynamic = 'force-static'

export function GET(): Response {
  const items = listStreamItems(getDatabase(), { limit: ITEMS_CSV_LIMIT })
  return new Response(itemsToCsv(items), {
    headers: { 'content-type': 'text/csv; charset=utf-8' },
  })
}
