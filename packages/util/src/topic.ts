import { z } from 'zod'

import { ItemSchema, TITLE_MAX_LENGTH } from './item'

export const TopicStatusSchema = z.enum(['active', 'faded'])
export type TopicStatus = z.infer<typeof TopicStatusSchema>

export const TopicMemberSchema = z.object({
  item: ItemSchema,
  isCanonical: z.boolean(),
})
export type TopicMember = z.infer<typeof TopicMemberSchema>

export const ScoreBreakdownSchema = z.object({

  heatNorm: z.number().finite().nonnegative(),
  heat: z.number().finite(),
  freshness: z.number().finite(),
  personal: z.number().finite(),
  sourceWeight: z.number().finite(),
  penalty: z.number().finite(),
})
export type ScoreBreakdown = z.infer<typeof ScoreBreakdownSchema>

export const TopicSchema = z
  .object({
    id: z.string().min(1),
    canonicalTitle: z.string().min(1).max(TITLE_MAX_LENGTH),
    canonicalUrl: z.url(),
    firstSeenAt: z.number().int().positive(),
    lastSeenAt: z.number().int().positive(),
    heat: z.number().finite().nonnegative(),
    platformCount: z.number().int().min(2),
    score: z.number().finite(),
    status: TopicStatusSchema,
    members: z.array(TopicMemberSchema).min(2),
  })
  .superRefine((topic, ctx) => {
    const distinctSources = new Set(topic.members.map((member) => member.item.sourceId))
    if (distinctSources.size !== topic.platformCount) {
      ctx.addIssue({
        code: 'custom',
        message: `platformCount(${topic.platformCount}) 与成员去重源数(${distinctSources.size}) 不一致`,
      })
    }
    if (topic.lastSeenAt < topic.firstSeenAt) {
      ctx.addIssue({ code: 'custom', message: 'lastSeenAt 不能早于 firstSeenAt' })
    }
    if (topic.members.filter((member) => member.isCanonical).length !== 1) {
      ctx.addIssue({ code: 'custom', message: '一个 Topic 必须有且仅有一个 canonical 成员' })
    }
  })
export type Topic = z.infer<typeof TopicSchema>

export const SignalSchema = z.object({
  topic: TopicSchema,
  score: z.number().finite(),
  breakdown: ScoreBreakdownSchema,
  matchedFilters: z.array(z.string()),
})
export type Signal = z.infer<typeof SignalSchema>
