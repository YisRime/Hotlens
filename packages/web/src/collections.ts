import { buildCollections, type BuiltCollection } from '@hotlens/core'
import { listCollectionTopics, type HotlensDatabase } from '@hotlens/database'

export const COLLECTION_PAGE_SIZE = 20

export function listCollections(database: HotlensDatabase): BuiltCollection[] {
  return buildCollections(listCollectionTopics(database))
}

export function findCollection(
  collections: readonly BuiltCollection[],
  slug: string,
): BuiltCollection | undefined {
  return collections.find((collection) => collection.slug === slug)
}

export function collectionPageHref(slug: string, page: number): string {
  return page <= 1 ? '/collections/' + slug : '/collections/' + slug + '/page/' + String(page)
}
