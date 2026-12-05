import { createDatabase, resolveDatabasePath, type HotlensDatabase } from '@hotlens/database'

let cached: HotlensDatabase | undefined

function configuredDatabasePath(): string {

  return resolveDatabasePath(process.env.HOTLENS_DB)
}

export function getDatabase(): HotlensDatabase {
  if (cached === undefined) {
    cached = createDatabase(configuredDatabasePath())
  }
  return cached
}
