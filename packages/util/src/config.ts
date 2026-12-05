import { z } from 'zod'

export const FilterKindSchema = z.enum(['boost', 'mute', 'source_off', 'category_off'])
export type FilterKind = z.infer<typeof FilterKindSchema>

export const FilterDeclarationSchema = z.object({
  kind: FilterKindSchema,
  term: z.string().min(1),
  weight: z.number().finite().default(1),
})
export type FilterDeclaration = z.infer<typeof FilterDeclarationSchema>

export const RankingWeightsSchema = z.object({
  heat: z.number().finite(),
  freshness: z.number().finite(),
  personal: z.number().finite(),
  source_weight: z.number().finite(),
})
export type RankingWeights = z.infer<typeof RankingWeightsSchema>

export const PenaltySchema = z.object({
  clickbait: z.number().finite(),
  no_summary: z.number().finite(),
})
export type Penalty = z.infer<typeof PenaltySchema>

export const DigestChannelSchema = z.object({

  name: z.string().min(1),
  url: z.string().min(1),

  headers: z.record(z.string(), z.string()).default({}),

  secret: z.string().default(''),

  max_attempts: z.number().int().min(1).max(5).default(3),
})
export type DigestChannel = z.infer<typeof DigestChannelSchema>

export const CommentaryConfigSchema = z.object({
  enabled: z.boolean().default(false),

  endpoint: z.string().default(''),
  model: z.string().default(''),

  api_key: z.string().default(''),

  top_n: z.number().int().positive().default(5),

  timeout_ms: z.number().int().positive().default(8000),
})
export type CommentaryConfig = z.infer<typeof CommentaryConfigSchema>

export const EmailChannelSchema = z.object({

  endpoint: z.string().default(''),

  api_key: z.string().default(''),
  from: z.string().default(''),
  to: z.string().default(''),

  subject_prefix: z.string().default('[HotLens]'),
})
export type EmailChannel = z.infer<typeof EmailChannelSchema>

export const DigestConfigSchema = z.object({
  timezone: z.string().min(1).default('Asia/Shanghai'),
  top_n: z.number().int().positive().default(20),
  channels: z
    .object({

      webhook: z.string().default(''),

      email: EmailChannelSchema.default({
        endpoint: '',
        api_key: '',
        from: '',
        to: '',
        subject_prefix: '[HotLens]',
      }),

      webhooks: z.array(DigestChannelSchema).default([]),
    })
    .default({
      webhook: '',
      email: { endpoint: '', api_key: '', from: '', to: '', subject_prefix: '[HotLens]' },
      webhooks: [],
    }),
  commentary: CommentaryConfigSchema.default({
    enabled: false,
    endpoint: '',
    model: '',
    api_key: '',
    top_n: 5,
    timeout_ms: 8000,
  }),
})
export type DigestConfig = z.infer<typeof DigestConfigSchema>

export const DedupeConfigSchema = z.object({

  similarity_threshold: z.number().int().min(0).max(64).default(8),

  edit_distance_threshold: z.number().int().min(0).default(4),

  containment_threshold: z.number().finite().min(0).default(0.5),

  min_shared_entities: z.number().int().min(0).default(2),
})
export type DedupeConfig = z.infer<typeof DedupeConfigSchema>

export const RetentionConfigSchema = z.object({

  run_days: z.number().int().positive().default(90),

  item_days: z.number().int().positive().default(180),

  max_items: z.number().int().min(0).default(5000),

  faded_days: z.number().int().positive().default(30),

  metrics_per_day: z.number().int().positive().default(288),
})
export type RetentionConfig = z.infer<typeof RetentionConfigSchema>

export const AiConfigSchema = z.object({
  enabled: z.boolean().default(false),

  endpoint: z.string().default(''),
  model: z.string().default(''),
  api_key: z.string().default(''),
  timeout_ms: z.number().int().positive().default(15000),

  max_calls_per_run: z.number().int().positive().default(20),

  max_tokens_per_run: z.number().int().positive().default(20000),

  dedupe: z
    .object({
      enabled: z.boolean().default(false),
      max_pairs: z.number().int().positive().default(10),
    })
    .default({ enabled: false, max_pairs: 10 }),
  digest: z
    .object({
      enabled: z.boolean().default(false),
      max_topics: z.number().int().positive().default(10),
    })
    .default({ enabled: false, max_topics: 10 }),
  brief: z
    .object({
      enabled: z.boolean().default(false),
      max_items: z.number().int().positive().max(20).default(6),
    })
    .default({ enabled: false, max_items: 6 }),
})
export type AiConfig = z.infer<typeof AiConfigSchema>

export const RankingConfigSchema = z.object({
  ranking: z.object({
    weights: RankingWeightsSchema,
    freshness_halflife_hours: z.number().positive(),
    penalty: PenaltySchema,

    fade_after_hours: z.number().int().positive().default(72),
  }),
  filters: z.array(FilterDeclarationSchema).default([]),
  retention: RetentionConfigSchema.default({
    run_days: 90,
    item_days: 180,
    max_items: 5000,
    faded_days: 30,
    metrics_per_day: 288,
  }),
  ai: AiConfigSchema.default({
    enabled: false,
    endpoint: '',
    model: '',
    api_key: '',
    timeout_ms: 15000,
    max_calls_per_run: 20,
    max_tokens_per_run: 20000,
    dedupe: { enabled: false, max_pairs: 10 },
    digest: { enabled: false, max_topics: 10 },
    brief: { enabled: false, max_items: 6 },
  }),
  dedupe: DedupeConfigSchema.default({
    similarity_threshold: 8,
    edit_distance_threshold: 4,
    containment_threshold: 0.5,
    min_shared_entities: 2,
  }),
  digest: DigestConfigSchema.default({
    timezone: 'Asia/Shanghai',
    top_n: 20,
    channels: {
      webhook: '',
      email: { endpoint: '', api_key: '', from: '', to: '', subject_prefix: '[HotLens]' },
      webhooks: [],
    },
    commentary: { enabled: false, endpoint: '', model: '', api_key: '', top_n: 5, timeout_ms: 8000 },
  }),
})
export type RankingConfig = z.infer<typeof RankingConfigSchema>

export const ConfigBundleSchema = z.object({

  version: z.literal(1).default(1),

  exported_at: z.number().int().optional(),

  config: RankingConfigSchema,
})
export type ConfigBundle = z.infer<typeof ConfigBundleSchema>

export const ScoreBreakdownInputSchema = z.object({
  heat: z.number().finite(),
  freshness: z.number().finite(),
  personal: z.number().finite(),
  sourceWeight: z.number().finite(),
  penalty: z.number().finite(),
})
export type ScoreBreakdownInput = z.infer<typeof ScoreBreakdownInputSchema>

export const JsonListSpecSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(['hotlist', 'rss', 'api']).default('api'),

    items_path: z.string().min(1),

    items_path_fallbacks: z.array(z.string().min(1)).max(5).default([]),

    title_path: z.string().min(1),

    title_fallback_path: z.string().min(1).optional(),

    title_path_fallbacks: z.array(z.string().min(1)).max(5).default([]),

    title_max_length: z.number().int().min(1).max(200).optional(),

    url_path: z.string().min(1).optional(),

    url_path_fallbacks: z.array(z.string().min(1)).max(5).default([]),

    url_template: z.string().min(1).optional(),

    external_id_path: z.string().min(1).optional(),
    summary_path: z.string().min(1).optional(),
    published_at_path: z.string().min(1).optional(),
    published_at_unit: z.enum(['s', 'ms', 'auto']).default('auto'),

    heat_path: z.union([z.string().min(1), z.array(z.string().min(1)).min(1).max(4)]).optional(),

    max_items: z.number().int().min(1).max(200).default(50),
    tags: z.array(z.string().min(1)).max(20).optional(),
  })
  .refine(
    (spec) =>
      spec.url_path !== undefined ||
      spec.url_template !== undefined ||
      spec.url_path_fallbacks.length > 0,
    {
      message: 'url_path 或 url_template 至少一个',
      path: ['url_path'],
    },
  )
export type JsonListSpec = z.infer<typeof JsonListSpecSchema>
