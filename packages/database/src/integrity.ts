import type { HotlensDatabase } from './client'

export interface IntegrityIssue {
  readonly code: 'orphan_topic' | 'dangling_topic_item' | 'dangling_item_topic'
  readonly label: string
  readonly count: number
  readonly sample: readonly string[]
}

export function checkIntegrity(database: HotlensDatabase): IntegrityIssue[] {
  const sqlite = database.sqlite
  const issues: IntegrityIssue[] = []

  const orphanTopics = sqlite
    .prepare(
      `SELECT t.id AS id FROM topics t
       LEFT JOIN topic_items ti ON ti.topic_id = t.id
       GROUP BY t.id HAVING COUNT(ti.item_id) = 0`,
    )
    .all() as { id: string }[]
  if (orphanTopics.length > 0) {
    issues.push({
      code: 'orphan_topic',
      label: '没有任何成员条目的话题',
      count: orphanTopics.length,
      sample: orphanTopics.slice(0, 5).map((row) => row.id),
    })
  }

  const danglingTopicItems = sqlite
    .prepare(
      `SELECT ti.topic_id AS topicId, ti.item_id AS itemId FROM topic_items ti
       LEFT JOIN topics t ON t.id = ti.topic_id
       LEFT JOIN items i ON i.id = ti.item_id
       WHERE t.id IS NULL OR i.id IS NULL`,
    )
    .all() as { topicId: string; itemId: string }[]
  if (danglingTopicItems.length > 0) {
    issues.push({
      code: 'dangling_topic_item',
      label: 'topic_items 指向不存在的话题或条目',
      count: danglingTopicItems.length,
      sample: danglingTopicItems.slice(0, 5).map((row) => row.topicId + '→' + row.itemId),
    })
  }

  const danglingItemTopic = sqlite
    .prepare(
      `SELECT i.id AS id FROM items i
       LEFT JOIN topics t ON t.id = i.topic_id
       WHERE i.topic_id IS NOT NULL AND t.id IS NULL`,
    )
    .all() as { id: string }[]
  if (danglingItemTopic.length > 0) {
    issues.push({
      code: 'dangling_item_topic',
      label: '条目的 topic_id 指向不存在的话题',
      count: danglingItemTopic.length,
      sample: danglingItemTopic.slice(0, 5).map((row) => row.id),
    })
  }

  return issues
}
