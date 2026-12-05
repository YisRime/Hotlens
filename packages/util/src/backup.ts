import { z } from 'zod'

export const BackupBundleSchema = z.object({
  exportedAt: z.number().optional(),
  sources: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.string(),
      url: z.string(),
      category: z.string().optional(),
      weight: z.number().optional(),
      intervalMin: z.number().optional(),
      enabled: z.boolean().optional(),
    }),
  ),
  topics: z.array(
    z.object({
      id: z.string(),
      canonicalTitle: z.string(),
      canonicalUrl: z.string(),
      firstSeenAt: z.number(),
      lastSeenAt: z.number(),
      heat: z.number(),
      platformCount: z.number(),
      score: z.number(),
      status: z.string(),
    }),
  ),
  items: z.array(
    z.object({
      id: z.string(),
      sourceId: z.string(),
      title: z.string(),
      url: z.string(),
      summary: z.string().nullable(),
      publishedAt: z.number().nullable(),
      fetchedAt: z.number(),
      topicId: z.string().nullable(),

      externalId: z.string().optional(),

      tags: z.array(z.string()).optional(),

      attachments: z
        .array(z.object({ url: z.string(), type: z.string().optional(), size: z.number().optional() }))
        .optional(),
    }),
  ),

  topicMetrics: z
    .array(
      z.object({
        topicId: z.string(),
        at: z.number(),
        heat: z.number(),
        platforms: z.number(),
      }),
    )
    .optional(),

  runs: z
    .array(
      z.object({
        id: z.number(),
        trigger: z.string(),
        startedAt: z.number(),
        finishedAt: z.number().nullable().optional(),
        status: z.string(),
        itemCount: z.number().optional(),
        topicCount: z.number().optional(),
      }),
    )
    .optional(),

  runSources: z
    .array(
      z.object({
        runId: z.number(),
        sourceId: z.string(),
        status: z.string(),
        itemCount: z.number().optional(),
        ms: z.number().nullable().optional(),
        message: z.string().nullable().optional(),
        errorCode: z.string().nullable().optional(),
        fetchedAt: z.number(),
      }),
    )
    .optional(),

  topicItems: z
    .array(z.object({ topicId: z.string(), itemId: z.string() }))
    .optional(),

  filters: z
    .array(
      z.object({
        id: z.number().optional(),
        kind: z.string(),
        term: z.string(),
        weight: z.number().optional(),
        enabled: z.boolean().optional(),
        createdAt: z.number().optional(),
      }),
    )
    .optional(),

  digests: z
    .array(
      z.object({
        id: z.number(),
        window: z.string(),
        startedAt: z.number(),
        endedAt: z.number(),
        markdown: z.string(),
        topicIds: z.string(),
        pushedTo: z.string().nullable().optional(),
        createdAt: z.number().nullable().optional(),
      }),
    )
    .optional(),
})

export type BackupBundle = z.infer<typeof BackupBundleSchema>
