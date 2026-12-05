import { runsToCsv } from '@hotlens/core'
import { listRuns } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

const RUNS_CSV_LIMIT = 1000

export const dynamic = 'force-static'

export function GET(): Response {
  const runs = listRuns(getDatabase(), RUNS_CSV_LIMIT)
  return new Response(runsToCsv(runs), {
    headers: { 'content-type': 'text/csv; charset=utf-8' },
  })
}
