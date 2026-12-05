import { topicsToCsv } from '@hotlens/core'
import { listBoardTopics } from '@hotlens/database'

import { getDatabase } from '../../../src/db'

const TOPICS_CSV_LIMIT = 2000

export const dynamic = 'force-static'

export function GET(): Response {
  const topics = listBoardTopics(getDatabase(), { limit: TOPICS_CSV_LIMIT, status: 'any' })
  return new Response(topicsToCsv(topics), {
    headers: { 'content-type': 'text/csv; charset=utf-8' },
  })
}
