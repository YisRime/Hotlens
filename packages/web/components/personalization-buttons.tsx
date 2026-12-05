'use client'

import { useEffect, useState } from 'react'

import {
  emptyPersonalization,
  readPersonalization,
  togglePersonalization,
  writePersonalization,
  PERSONALIZATION_EVENT,
  type Personalization,
  type PersonalizationDimension,
} from '../src/personalization'

const FOLLOW_KEYS = {
  source: 'followSources',
  tag: 'followTags',
  topic: 'followTopics',
} as const

const MUTE_KEYS = {
  source: 'muteSources',
  tag: 'muteTags',
  topic: 'muteTopics',
} as const

export function PersonalizationButtons({
  dimension,
  id,
  name,
  compact = false,
}: {
  readonly dimension: PersonalizationDimension
  readonly id: string
  readonly name?: string
  readonly compact?: boolean
}) {
  const [state, setState] = useState<Personalization>(emptyPersonalization())

  useEffect(() => {
    const sync = (): void => {
      setState(readPersonalization(window.localStorage))
    }
    sync()
    window.addEventListener(PERSONALIZATION_EVENT, sync)
    return () => {
      window.removeEventListener(PERSONALIZATION_EVENT, sync)
    }
  }, [])

  const followed = state[FOLLOW_KEYS[dimension]].includes(id)
  const muted = state[MUTE_KEYS[dimension]].includes(id)

  const toggle = (mode: 'follow' | 'mute'): void => {
    const next = togglePersonalization(state, mode, dimension, id)
    writePersonalization(window.localStorage, next)
    setState(next)
    window.dispatchEvent(new Event(PERSONALIZATION_EVENT))
  }

  const label = name === undefined ? '' : ' ' + name

  return (
    <span className={'inline-flex items-center gap-1 ' + (compact ? 'text-xs' : 'text-sm')}>
      <button
        type="button"
        onClick={() => {
          toggle('follow')
        }}
        aria-pressed={followed}
        aria-label={(followed ? '取消关注' : '关注') + label}
        title={(followed ? '取消关注' : '关注') + label}
        className={
          followed
            ? 'min-h-11 min-w-11 rounded border border-emerald-900/60 px-2 py-1 text-emerald-400 hover:border-emerald-700 sm:min-h-0 sm:min-w-0'
            : 'min-h-11 min-w-11 rounded border border-neutral-800 px-2 py-1 text-neutral-500 hover:border-neutral-600 hover:text-neutral-300 sm:min-h-0 sm:min-w-0'
        }
      >
        {followed ? '已关注' : '关注'}
      </button>
      <button
        type="button"
        onClick={() => {
          toggle('mute')
        }}
        aria-pressed={muted}
        aria-label={(muted ? '取消屏蔽' : '屏蔽') + label}
        title={(muted ? '取消屏蔽' : '屏蔽') + label}
        className={
          muted
            ? 'min-h-11 min-w-11 rounded border border-red-900/60 px-2 py-1 text-red-400 hover:border-red-700 sm:min-h-0 sm:min-w-0'
            : 'min-h-11 min-w-11 rounded border border-neutral-800 px-2 py-1 text-neutral-500 hover:border-neutral-600 hover:text-neutral-300 sm:min-h-0 sm:min-w-0'
        }
      >
        {muted ? '已屏蔽' : '屏蔽'}
      </button>
    </span>
  )
}
