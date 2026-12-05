export interface CollectionDefinition {
  readonly slug: string
  readonly name: string
  readonly description: string

  readonly keywords: readonly string[]
}

export const COLLECTION_DEFINITIONS: readonly CollectionDefinition[] = [
  {
    slug: 'ai',
    name: 'AI 与大模型',
    description: '模型发布、产品落地、算力与监管——按时间与分数聚合。',
    keywords: ['AI', '人工智能', '大模型', 'OpenAI', 'GPT', 'Claude', 'Gemini', 'LLM'],
  },
  {
    slug: 'security',
    name: '安全与漏洞',
    description: '漏洞、攻击、勒索与修复建议。',
    keywords: ['安全', '漏洞', 'CVE', '攻击', '勒索', '加密', '0day'],
  },
  {
    slug: 'open-source',
    name: '开源与开发者',
    description: '开源项目、框架、数据库与开发者工具。',
    keywords: ['开源', 'GitHub', 'Linux', '数据库', '框架', '编译器', 'Kubernetes'],
  },
]

export interface CollectionTopic {
  readonly id: string
  readonly title: string
  readonly score: number
  readonly lastSeenAt: number
  readonly tags: readonly string[]
}

export interface BuiltCollection extends CollectionDefinition {
  readonly topics: readonly CollectionTopic[]
}

function matchesKeyword(text: string, keyword: string): boolean {
  if (/^[A-Za-z0-9]+$/.test(keyword)) {
    return new RegExp('(^|[^A-Za-z0-9])' + keyword + '([^A-Za-z0-9]|$)', 'i').test(text)
  }
  return text.includes(keyword)
}

export function topicMatchesCollection(topic: CollectionTopic, definition: CollectionDefinition): boolean {
  const haystack = topic.title + ' ' + topic.tags.join(' ')
  return definition.keywords.some((keyword) => matchesKeyword(haystack, keyword))
}

export function buildCollections(
  topics: readonly CollectionTopic[],
  definitions: readonly CollectionDefinition[] = COLLECTION_DEFINITIONS,
  minTopics = 5,
): BuiltCollection[] {
  return definitions
    .map((definition) => ({
      ...definition,
      topics: topics
        .filter((topic) => topicMatchesCollection(topic, definition))
        .sort(
          (left, right) =>
            right.score - left.score ||
            right.lastSeenAt - left.lastSeenAt ||
            left.id.localeCompare(right.id),
        ),
    }))
    .filter((collection) => collection.topics.length >= Math.max(1, minTopics))
}
