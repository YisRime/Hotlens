import { renderRobots } from '@hotlens/core'

import { siteUrl } from '../../src/site-url'

export const dynamic = 'force-static'

export function GET(): Response {
  return new Response(renderRobots(siteUrl()), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}
