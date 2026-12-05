import { z } from 'zod'

export const TopicStateSchema = z.object({
  read: z.boolean(),
  saved: z.boolean(),
  archived: z.boolean(),
  hidden: z.boolean(),
})

export type TopicState = z.infer<typeof TopicStateSchema>

export const EMPTY_TOPIC_STATE: TopicState = Object.freeze({
  read: false,
  saved: false,
  archived: false,
  hidden: false,
})

export interface TopicStateCommand {
  readonly type: 'read' | 'unread' | 'save' | 'unsave' | 'archive' | 'unarchive' | 'hide' | 'unhide'
  readonly ids: readonly string[]
}

export type TopicStateMap = Readonly<Record<string, TopicState>>

function nextState(state: TopicState, type: TopicStateCommand['type']): TopicState {
  switch (type) {
    case 'read':
      return { ...state, read: true }
    case 'unread':
      return { ...state, read: false }
    case 'save':
      return { ...state, saved: true }
    case 'unsave':
      return { ...state, saved: false }
    case 'archive':

      return { ...state, archived: true, hidden: false }
    case 'unarchive':
      return { ...state, archived: false }
    case 'hide':
      return { ...state, hidden: true, archived: false }
    case 'unhide':
      return { ...state, hidden: false }
  }
}

export function applyTopicStateCommand(state: TopicStateMap, command: TopicStateCommand): TopicStateMap {
  if (command.ids.length === 0) return state
  const next: Record<string, TopicState> = { ...state }
  for (const id of new Set(command.ids)) {
    if (id === '') continue
    next[id] = nextState(next[id] ?? EMPTY_TOPIC_STATE, command.type)
  }
  return next
}
