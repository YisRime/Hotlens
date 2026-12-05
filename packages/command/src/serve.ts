import { spawn } from 'node:child_process'
import { join } from 'node:path'

import { findWorkspaceRoot } from '@hotlens/database'

export const DEFAULT_SERVE_PORT = 3000

export interface ServeOptions {

  readonly port?: number

  readonly dbPath?: string
}

export interface ServedBoard {
  readonly process: ReturnType<typeof spawn>
  readonly url: string
}

export function serveDev(options: ServeOptions = {}): ServedBoard {
  const root = findWorkspaceRoot(process.cwd())
  const port = options.port ?? DEFAULT_SERVE_PORT
  const webDir = join(root, 'apps', 'web')

  const env: NodeJS.ProcessEnv = { ...process.env }
  if (options.dbPath !== undefined) {
    env.HOTLENS_DB = options.dbPath
  }

  const child = spawn('pnpm', ['exec', 'next', 'dev', '-p', String(port)], {
    cwd: webDir,
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })

  return { process: child, url: 'http://localhost:' + String(port) }
}
