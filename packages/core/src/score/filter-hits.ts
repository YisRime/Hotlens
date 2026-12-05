import type { FilterDeclaration } from '@hotlens/util'

import { compileFilters } from './filter-compiler'
import { countHits } from './topic'

export function countFilterHits(
  filters: readonly FilterDeclaration[],
  titles: readonly string[],
): { readonly term: string; readonly kind: string; readonly hits: number }[] {
  const compiled = compileFilters(filters).rules
  return compiled.map((filter) => {
    let hits = 0
    for (const title of titles) {
      if (countHits(title, filter.term) > 0) hits += 1
    }
    return { term: filter.term, kind: filter.kind, hits }
  })
}
