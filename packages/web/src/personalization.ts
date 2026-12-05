export type PersonalizationDimension = 'source' | 'tag' | 'topic'

export interface Personalization {
  readonly followSources: readonly string[]
  readonly muteSources: readonly string[]
  readonly followTags: readonly string[]
  readonly muteTags: readonly string[]
  readonly followTopics: readonly string[]
  readonly muteTopics: readonly string[]
}

export interface PersonalizationSubject {
  readonly id: string

  readonly sources?: readonly string[]

  readonly tags?: readonly string[]
}

export const PERSONALIZATION_KEY = 'hotlens.personalization'

export const PERSONALIZATION_EVENT = 'hotlens:personalization'

const MAX_IDS_PER_LIST = 500

export function emptyPersonalization(): Personalization {
  return {
    followSources: [],
    muteSources: [],
    followTags: [],
    muteTags: [],
    followTopics: [],
    muteTopics: [],
  }
}

function cleanIds(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const id = item.trim()
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    if (seen.size >= MAX_IDS_PER_LIST) break
  }
  return [...seen]
}

export function parsePersonalization(raw: string | null): Personalization {
  if (raw === null || raw === '') return emptyPersonalization()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return emptyPersonalization()
    }
    const record = parsed as Record<string, unknown>
    return {
      followSources: cleanIds(record.followSources),
      muteSources: cleanIds(record.muteSources),
      followTags: cleanIds(record.followTags),
      muteTags: cleanIds(record.muteTags),
      followTopics: cleanIds(record.followTopics),
      muteTopics: cleanIds(record.muteTopics),
    }
  } catch {
    return emptyPersonalization()
  }
}

export function serializePersonalization(state: Personalization): string {
  return JSON.stringify({
    followSources: state.followSources,
    muteSources: state.muteSources,
    followTags: state.followTags,
    muteTags: state.muteTags,
    followTopics: state.followTopics,
    muteTopics: state.muteTopics,
  })
}

export function readPersonalization(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): Personalization {
  if (storage === null || storage === undefined) return emptyPersonalization()
  try {
    return parsePersonalization(storage.getItem(PERSONALIZATION_KEY))
  } catch {
    return emptyPersonalization()
  }
}

export function writePersonalization(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  state: Personalization,
): void {
  if (storage === null || storage === undefined) return
  try {
    storage.setItem(PERSONALIZATION_KEY, serializePersonalization(state))
  } catch {
    return
  }
}

const FOLLOW_FIELD = {
  source: 'followSources',
  tag: 'followTags',
  topic: 'followTopics',
} as const

const MUTE_FIELD = {
  source: 'muteSources',
  tag: 'muteTags',
  topic: 'muteTopics',
} as const

export function togglePersonalization(
  state: Personalization,
  action: 'follow' | 'mute',
  dimension: PersonalizationDimension,
  id: string,
): Personalization {
  const target = id.trim()
  if (target === '') return state
  const followField = FOLLOW_FIELD[dimension]
  const muteField = MUTE_FIELD[dimension]
  const followSet = new Set(state[followField])
  const muteSet = new Set(state[muteField])
  const targetSet = action === 'follow' ? followSet : muteSet
  const otherSet = action === 'follow' ? muteSet : followSet
  if (targetSet.has(target)) {
    targetSet.delete(target)
  } else {
    targetSet.add(target)
    otherSet.delete(target)
  }
  return { ...state, [followField]: [...followSet], [muteField]: [...muteSet] }
}

function matchesAny(ids: readonly string[], values: readonly string[] | undefined): boolean {
  if (values === undefined) return false
  for (const value of values) if (ids.includes(value)) return true
  return false
}

export interface PersonalizationMatch {
  readonly muted: boolean
  readonly followed: boolean
}

export function matchPersonalization(
  subject: PersonalizationSubject,
  state: Personalization,
): PersonalizationMatch {
  const sources = subject.sources ?? []
  const tags = subject.tags ?? []
  const muted =
    state.muteTopics.includes(subject.id) ||
    matchesAny(state.muteSources, sources) ||
    matchesAny(state.muteTags, tags)
  if (muted) return { muted: true, followed: false }
  const followed =
    state.followTopics.includes(subject.id) ||
    matchesAny(state.followSources, sources) ||
    matchesAny(state.followTags, tags)
  return { muted: false, followed }
}

export function filterPersonalized<T extends PersonalizationSubject>(
  subjects: readonly T[],
  state: Personalization,
  options: { readonly onlyFollowed?: boolean } = {},
): T[] {
  const onlyFollowed = options.onlyFollowed === true
  return subjects.filter((subject) => {
    const match = matchPersonalization(subject, state)
    if (match.muted) return false
    return !onlyFollowed || match.followed
  })
}

export function countPersonalization(state: Personalization): {
  readonly follows: number
  readonly mutes: number
} {
  return {
    follows:
      state.followSources.length + state.followTags.length + state.followTopics.length,
    mutes: state.muteSources.length + state.muteTags.length + state.muteTopics.length,
  }
}
