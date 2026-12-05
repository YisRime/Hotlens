import { isAbsolute, resolve } from 'node:path'

export function resolveUserPath(path: string): string {
  if (isAbsolute(path)) return path
  return resolve(process.env.INIT_CWD ?? process.cwd(), path)
}
