import { err, ok, type Result } from '@hotlens/util'

import type { SourceAdapter } from './types'

export type RegistryErrorCode = 'invalid_adapter' | 'duplicate_id'

export interface AdapterRegistry {

  register(adapter: SourceAdapter): Result<SourceAdapter, RegistryErrorCode>

  get(id: string): SourceAdapter | undefined

  list(): readonly SourceAdapter[]

  clear(): void
}

function validateAdapter(adapter: SourceAdapter): Result<SourceAdapter, RegistryErrorCode> {
  if (typeof adapter.id !== 'string' || adapter.id.trim() === '') {
    return err('invalid_adapter', '适配器 id 必须是非空字符串')
  }
  const kinds = ['hotlist', 'rss', 'api']
  if (!kinds.includes(adapter.kind)) {
    return err('invalid_adapter', `适配器 kind 非法: ${String(adapter.kind)}`)
  }
  if (typeof adapter.fetch !== 'function') {
    return err('invalid_adapter', `适配器 ${adapter.id} 缺少 fetch`)
  }
  if (typeof adapter.normalize !== 'function') {
    return err('invalid_adapter', `适配器 ${adapter.id} 缺少 normalize`)
  }
  return ok(adapter)
}

export function createRegistry(): AdapterRegistry {
  const adapters = new Map<string, SourceAdapter>()

  return {
    register(adapter) {
      const validated = validateAdapter(adapter)
      if (!validated.ok) {
        return err(validated.code, validated.message)
      }
      if (adapters.has(adapter.id)) {
        return err('duplicate_id', `适配器 id 已注册: ${adapter.id}`)
      }
      adapters.set(adapter.id, adapter)
      return ok(adapter)
    },
    get(id) {
      return adapters.get(id)
    },
    list() {
      return [...adapters.values()]
    },
    clear() {
      adapters.clear()
    },
  }
}

export const defaultRegistry: AdapterRegistry = createRegistry()
