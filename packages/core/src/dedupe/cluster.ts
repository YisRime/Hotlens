import type { Item } from '@hotlens/util'

import { SIMILARITY_THRESHOLD, fingerprintOf, parseFingerprint, popcount } from '../fingerprint/simhash'
import { cleanTitle } from '../fingerprint/title'

import {
  canonicalNumericTokens,
  stripTrailingQualifier,
  countSharedEntities,
  extractEntities,
  levenshteinDistance,
  longestCommonSubsequence,
  hasShortSwapConflict,
  numericConflictDetails,
  crossLanguageTokens,
  isCrossLanguageSameTitle,
} from './similarity'
import { predicateGroups, skeletonMatch, titleSkeleton } from './semantic'

export const DEFAULT_WINDOW_SECONDS = 24 * 60 * 60

export const DEFAULT_SIMILARITY_THRESHOLD = SIMILARITY_THRESHOLD

export const DEFAULT_EDIT_DISTANCE_THRESHOLD = 4

export const DEFAULT_MIN_SHARED_ENTITIES = 2

export interface ClusterOptions {
  readonly windowSeconds?: number
  readonly similarityThreshold?: number
  readonly editDistanceThreshold?: number
  readonly minSharedEntities?: number

  readonly containmentThreshold?: number
}

export interface Cluster {
  readonly items: readonly Item[]
  readonly sourceIds: readonly string[]
}

const CONTINUATION_MARKERS: ReadonlySet<string> = new Set([
  '下', '上', '续', '再', '又', '之', '一', '二', '三', '2', '3',
  '另', '回', '应', '辟', '谣', '歉', '反', '转',
])

export const CONTAINMENT_THRESHOLD = 0.5

interface ResolvedClusterOptions {
  readonly windowSeconds: number
  readonly similarityThreshold: number
  readonly editDistanceThreshold: number
  readonly minSharedEntities: number
  readonly containmentThreshold: number
}

interface PreparedItem {
  readonly item: Item

  readonly effectiveAt: number

  readonly fingerprintValue: bigint
  readonly cleanedTitle: string
  readonly entities: ReadonlySet<string>
  readonly canonicalTitle: string
  readonly numericTokens: readonly string[]
  readonly skeleton: string
  readonly predicateGroups: ReadonlySet<string>
  readonly crossLanguageTokens: ReadonlySet<string>
}

export interface TitleFeatures {
  readonly fingerprintValue: bigint
  readonly cleanedTitle: string
  readonly entities: ReadonlySet<string>
  readonly canonicalTitle: string
  readonly numericTokens: readonly string[]
  readonly skeleton: string
  readonly predicateGroups: ReadonlySet<string>
  readonly crossLanguageTokens: ReadonlySet<string>
}

interface SameTitleInput {
  readonly fingerprintValue: bigint
  readonly cleanedTitle: string
  readonly entities: ReadonlySet<string>
  readonly canonicalTitle?: string
  readonly numericTokens?: readonly string[]
  readonly skeleton?: string
  readonly predicateGroups?: ReadonlySet<string>
  readonly crossLanguageTokens?: ReadonlySet<string>
}

function resolveOptions(options: ClusterOptions): ResolvedClusterOptions {
  return {
    windowSeconds: options.windowSeconds ?? DEFAULT_WINDOW_SECONDS,
    similarityThreshold: options.similarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD,
    editDistanceThreshold: options.editDistanceThreshold ?? DEFAULT_EDIT_DISTANCE_THRESHOLD,
    minSharedEntities: options.minSharedEntities ?? DEFAULT_MIN_SHARED_ENTITIES,
    containmentThreshold: options.containmentThreshold ?? CONTAINMENT_THRESHOLD,
  }
}

export function titleFeatures(title: string): TitleFeatures {
  const fingerprint = parseFingerprint(fingerprintOf(title))
  const cleanedTitle = cleanTitle(title)
  const canonicalTitle = stripTrailingQualifier(cleanedTitle)
  return {
    fingerprintValue: fingerprint ?? 0n,
    cleanedTitle,
    entities: extractEntities(title),
    canonicalTitle,
    numericTokens: canonicalNumericTokens(canonicalTitle),
    skeleton: titleSkeleton(title),
    predicateGroups: predicateGroups(title),
    crossLanguageTokens: crossLanguageTokens(title),
  }
}

function prepare(item: Item): PreparedItem {
  const features = titleFeatures(item.title)
  return {
    item,
    effectiveAt: effectiveTime(item),
    fingerprintValue: features.fingerprintValue,
    cleanedTitle: features.cleanedTitle,
    entities: features.entities,
    canonicalTitle: features.canonicalTitle,
    numericTokens: features.numericTokens,
    skeleton: features.skeleton,
    predicateGroups: features.predicateGroups,
    crossLanguageTokens: features.crossLanguageTokens,
  }
}

export function effectiveTime(item: Item): number {
  return item.publishedAt ?? item.fetchedAt
}

function createParents(size: number): number[] {
  return Array.from({ length: size }, (_, index) => index)
}

function find(parents: number[], index: number): number {
  let root = index
  let cursor = parents[root] ?? root
  while (cursor !== root) {
    root = cursor
    cursor = parents[root] ?? root
  }

  let walker = index
  while (walker !== root) {
    const next = parents[walker] ?? walker
    parents[walker] = root
    walker = next
  }
  return root
}

function union(parents: number[], a: number, b: number): void {
  const rootA = find(parents, a)
  const rootB = find(parents, b)
  if (rootA !== rootB) {
    parents[rootB] = rootA
  }
}

export type SameTitleReason =
  | 'continuation'
  | 'roundup'
  | 'direction'
  | 'numeric_conflict'
  | 'skeleton'
  | 'fragment_swap'
  | 'cross_language'
  | 'fingerprint'
  | 'entity_gate'
  | 'edit_distance'
  | 'containment'
  | 'no_match'

export interface SameTitleEvidence {
  readonly canonicalLeft: string
  readonly canonicalRight: string
  readonly fingerprintDistance: number
  readonly sharedEntities: number
  readonly editDistance: number
  readonly containment: number
  readonly numericConflicts: readonly { token: string; lowRisk: boolean }[]
}

export interface SameTitleExplanation {
  readonly same: boolean
  readonly reason: SameTitleReason
  readonly evidence: SameTitleEvidence
}

export function explainSameTitleFeatures(
  a: SameTitleInput,
  b: SameTitleInput,
  options: ClusterOptions = {},
): SameTitleExplanation {
  const resolved = resolveOptions(options)
  const left = a.canonicalTitle ?? stripTrailingQualifier(a.cleanedTitle)
  const right = b.canonicalTitle ?? stripTrailingQualifier(b.cleanedTitle)
  const leftNumbers = a.numericTokens ?? canonicalNumericTokens(left)
  const rightNumbers = b.numericTokens ?? canonicalNumericTokens(right)
  const evidence: SameTitleEvidence = {
    canonicalLeft: left,
    canonicalRight: right,
    fingerprintDistance: popcount(a.fingerprintValue ^ b.fingerprintValue),
    sharedEntities: countSharedEntities(a.entities, b.entities),
    editDistance: levenshteinDistance(left, right),
    containment: containmentRatio(left, right),
    numericConflicts: numericConflictDetails(leftNumbers, rightNumbers, left, right),
  }
  const verdict = (same: boolean, reason: SameTitleReason): SameTitleExplanation => ({ same, reason, evidence })

  if (isContinuationOf(left, right) || isContinuationOf(right, left)) {
    return verdict(false, 'continuation')
  }
  if (isRoundup(left) !== isRoundup(right)) return verdict(false, 'roundup')

  const delay = /推迟|延期|暂缓|延后/
  if (delay.test(left) !== delay.test(right)) return verdict(false, 'direction')

  const listExtra = (short: string, long: string): boolean =>
    long.startsWith(short) && /[、与和及]/.test(long.slice(short.length))
  if (listExtra(left, right) || listExtra(right, left)) return verdict(false, 'roundup')
  if (evidence.numericConflicts.length > 0) return verdict(false, 'numeric_conflict')
  if (
    skeletonMatch(left, right, a.skeleton, b.skeleton, a.predicateGroups, b.predicateGroups)
  ) {
    return verdict(true, 'skeleton')
  }
  if (hasShortSwapConflict(left, right)) return verdict(false, 'fragment_swap')
  if (
    isCrossLanguageSameTitle(
      left,
      right,
      a.crossLanguageTokens ?? crossLanguageTokens(a.cleanedTitle),
      b.crossLanguageTokens ?? crossLanguageTokens(b.cleanedTitle),
    )
  ) {
    return verdict(true, 'cross_language')
  }
  if (evidence.fingerprintDistance <= resolved.similarityThreshold) return verdict(true, 'fingerprint')
  if (evidence.sharedEntities < resolved.minSharedEntities) return verdict(false, 'entity_gate')

  const lengthGap = Math.abs(left.length - right.length)
  if (lengthGap <= resolved.editDistanceThreshold) {
    if (evidence.editDistance <= resolved.editDistanceThreshold) return verdict(true, 'edit_distance')
  }

  return verdict(evidence.containment >= resolved.containmentThreshold, 'containment')
}

export function isSameTitleFeatures(
  a: SameTitleInput,
  b: SameTitleInput,
  options: ClusterOptions = {},
): boolean {

  const resolved = resolveOptions(options)
  const left = a.canonicalTitle ?? stripTrailingQualifier(a.cleanedTitle)
  const right = b.canonicalTitle ?? stripTrailingQualifier(b.cleanedTitle)

  if (isContinuationOf(left, right) || isContinuationOf(right, left)) return false
  if (isRoundup(left) !== isRoundup(right)) return false
  const delay = /推迟|延期|暂缓|延后/
  if (delay.test(left) !== delay.test(right)) return false
  const listExtra = (short: string, long: string): boolean =>
    long.startsWith(short) && /[、与和及]/.test(long.slice(short.length))
  if (listExtra(left, right) || listExtra(right, left)) return false

  const leftNumbers = a.numericTokens ?? canonicalNumericTokens(left)
  const rightNumbers = b.numericTokens ?? canonicalNumericTokens(right)
  if (numericConflictDetails(leftNumbers, rightNumbers, left, right).length > 0) return false
  if (
    skeletonMatch(left, right, a.skeleton, b.skeleton, a.predicateGroups, b.predicateGroups)
  ) {
    return true
  }
  if (hasShortSwapConflict(left, right)) return false
  if (
    isCrossLanguageSameTitle(
      left,
      right,
      a.crossLanguageTokens ?? crossLanguageTokens(a.cleanedTitle),
      b.crossLanguageTokens ?? crossLanguageTokens(b.cleanedTitle),
    )
  ) {
    return true
  }

  if (popcount(a.fingerprintValue ^ b.fingerprintValue) <= resolved.similarityThreshold) return true
  if (countSharedEntities(a.entities, b.entities) < resolved.minSharedEntities) return false

  const lengthGap = Math.abs(left.length - right.length)
  if (lengthGap <= resolved.editDistanceThreshold) {
    if (levenshteinDistance(left, right) <= resolved.editDistanceThreshold) return true
  }
  return containmentRatio(left, right) >= resolved.containmentThreshold
}

const ROUNDUP_MARKERS: readonly string[] = [
  '早报', '晚报', '日报', '周报', '盘点', '合集', '速览', '一览', '要闻',
]

function isRoundup(title: string): boolean {
  return ROUNDUP_MARKERS.some((marker) => title.includes(marker))
}

function isContinuationOf(shorter: string, longer: string): boolean {
  if (shorter === '' || longer === '') return false

  const atStart = longer.startsWith(shorter)
  const atEnd = longer.endsWith(shorter)
  if (!atStart && !atEnd) return false

  const extra = atStart
    ? longer.slice(shorter.length)
    : longer.slice(0, longer.length - shorter.length)
  if (extra === '' || extra.length > 4) return false

  for (const char of extra) {
    if (!CONTINUATION_MARKERS.has(char)) return false
  }
  return true
}

function containmentRatio(a: string, b: string): number {
  const shorter = Math.min(a.length, b.length)
  if (shorter === 0) return 0
  return longestCommonSubsequence(a, b) / shorter
}

export function isSameTitle(a: string, b: string, options: ClusterOptions = {}): boolean {
  return isSameTitleFeatures(titleFeatures(a), titleFeatures(b), options)
}

export function explainSameTitle(
  a: string,
  b: string,
  options: ClusterOptions = {},
): SameTitleExplanation {
  return explainSameTitleFeatures(titleFeatures(a), titleFeatures(b), options)
}

function dedupeBySource(entries: readonly PreparedItem[]): PreparedItem[] {
  const bySource = new Map<string, PreparedItem>()
  const sorted = [...entries].sort((a, b) => a.effectiveAt - b.effectiveAt)

  for (const entry of sorted) {
    if (!bySource.has(entry.item.sourceId)) {
      bySource.set(entry.item.sourceId, entry)
    }
  }

  return [...bySource.values()]
}

export function clusterItems(items: readonly Item[], options: ClusterOptions = {}): Cluster[] {
  const resolved = resolveOptions(options)
  const prepared = items.map(prepare).sort((a, b) => a.effectiveAt - b.effectiveAt)
  if (prepared.length < 2) return []

  const parents = createParents(prepared.length)

  for (let i = 0; i < prepared.length; i += 1) {
    const left = prepared[i]
    if (left === undefined) continue

    for (let j = i + 1; j < prepared.length; j += 1) {
      const right = prepared[j]
      if (right === undefined) continue

      if (right.effectiveAt - left.effectiveAt > resolved.windowSeconds) break
      if (isSameTitleFeatures(left, right, options)) {
        union(parents, i, j)
      }
    }
  }

  const groups = new Map<number, PreparedItem[]>()
  for (const [index, entry] of prepared.entries()) {
    const root = find(parents, index)
    const group = groups.get(root)
    if (group === undefined) {
      groups.set(root, [entry])
    } else {
      group.push(entry)
    }
  }

  const clusters: { entries: PreparedItem[]; firstAt: number }[] = []
  for (const group of groups.values()) {
    const deduped = dedupeBySource(group)
    if (deduped.length < 2) continue

    const sorted = [...deduped].sort((a, b) => a.effectiveAt - b.effectiveAt)
    clusters.push({ entries: sorted, firstAt: sorted[0]?.effectiveAt ?? 0 })
  }

  clusters.sort((a, b) => a.firstAt - b.firstAt)

  return clusters.map(({ entries }) => ({
    items: entries.map((entry) => entry.item),
    sourceIds: entries.map((entry) => entry.item.sourceId),
  }))
}
