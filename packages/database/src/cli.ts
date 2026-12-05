import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createDatabase, defaultDatabasePath, resolveDbArgument, seedSources } from './client'

function usage(): number {
  process.stderr.write(
    '用法: hotlens-db <push|seed> [dbPath]\n' +
      '  dbPath 省略时用 HOTLENS_DB，再缺省用仓库根下的默认库\n',
  )
  return 1
}

function main(): number {
  const [command, pathArgument] = process.argv.slice(2)
  if (command !== 'push' && command !== 'seed') {
    return usage()
  }

  const here = dirname(fileURLToPath(import.meta.url))

  const path = resolveDbArgument(pathArgument, process.env.HOTLENS_DB, defaultDatabasePath(here))
  const database = createDatabase(path)

  try {
    if (command === 'push') {
      process.stdout.write('已应用结构 DDL: ' + path + '\n')
      return 0
    }

    const seeded = seedSources(database)
    if (!seeded.ok) {
      process.stderr.write('seed 失败: ' + seeded.message + '\n')
      return 1
    }

    const suffix =
      seeded.data === 0 ? '（库里已有同 id 的源，跳过）' : ''
    process.stdout.write('已灌入 ' + String(seeded.data) + ' 个源: ' + path + suffix + '\n')
    return 0
  } finally {
    database.close()
  }
}

process.exitCode = main()
