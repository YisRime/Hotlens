import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'

import { explainCluster } from '@hotlens/core'

export interface AnswerSource {

  ask(prompt: string): Promise<string | undefined>
  close(): void
}

import { formatGoldLine, newGoldPairs, parseGoldLine, reviewPairs, type GoldPair } from '@hotlens/core'
import { findWorkspaceRoot, listBoardTopics, type HotlensDatabase } from '@hotlens/database'

export const GOLD_RELATIVE_PATH = 'fixtures/dedup-gold.jsonl'

export interface ReviewCandidate {
  readonly topicId: string
  readonly title: string
  readonly platformCount: number
  readonly members: readonly { readonly sourceId: string; readonly title: string }[]
}

export function readGoldPairs(root: string = findWorkspaceRoot(process.cwd())): GoldPair[] {
  const path = join(root, GOLD_RELATIVE_PATH)
  if (!existsSync(path)) return []

  const pairs: GoldPair[] = []
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const parsed = parseGoldLine(line)
    if (parsed !== undefined) pairs.push(parsed)
  }
  return pairs
}

export function collectReviewCandidates(
  database: HotlensDatabase,
  limit: number,
): ReviewCandidate[] {

  const topics = listBoardTopics(database, { limit: Math.max(1, limit), status: 'any' })

  return topics
    .filter((topic) => topic.platformCount >= 2)
    .map((topic) => ({
      topicId: topic.id,
      title: topic.canonicalTitle,
      platformCount: topic.platformCount,
      members: topic.members.map((member) => ({
        sourceId: member.sourceId,
        title: member.title,
      })),
    }))
}

export function verdictToPairs(
  candidate: ReviewCandidate,
  same: boolean,
): GoldPair[] {
  return reviewPairs(candidate.members.map((member) => member.title)).map((pair) => ({
    a: pair.a,
    b: pair.b,
    same,
  }))
}

export interface ReviewOptions {

  readonly limit?: number

  readonly listOnly?: boolean

  readonly quiet?: boolean

  readonly goldRoot?: string

  readonly answers?: AnswerSource
}

export interface ReviewResult {
  readonly candidates: number
  readonly reviewed: number
  readonly added: number
  readonly goldPath: string
}

export function evidenceLine(titles: readonly string[]): string | null {
  const explanation = explainCluster(titles)
  if (explanation.sharedEntities.length === 0) return null
  return (
    '  共享片段：' + explanation.sharedEntities.join('、') + '（' + String(explanation.considered) + ' 条原文）'
  )
}

function printCandidate(candidate: ReviewCandidate, index: number, total: number): void {
  process.stdout.write(
    '\n[' + String(index) + '/' + String(total) + '] ' + candidate.title + '\n',
  )
  process.stdout.write('  ' + String(candidate.platformCount) + ' 个平台：\n')
  for (const member of candidate.members) {
    process.stdout.write('    · [' + member.sourceId + '] ' + member.title + '\n')
  }

  const evidence = evidenceLine(candidate.members.map((member) => member.title))
  if (evidence !== null) {
    process.stdout.write(evidence + '\n')
  }
}

async function createAnswerSource(): Promise<AnswerSource> {
  if (process.stdin.isTTY === true) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    return {
      async ask(prompt) {
        return await rl.question(prompt)
      },
      close() {
        rl.close()
      },
    }
  }

  const lines: string[] = []
  const rl = createInterface({ input: process.stdin })
  for await (const line of rl) {
    lines.push(line)
  }
  rl.close()

  let cursor = 0
  return {
    async ask(prompt) {
      process.stdout.write(prompt)
      if (cursor >= lines.length) {
        process.stdout.write('\n')
        return undefined
      }
      const answer = lines[cursor]
      cursor += 1

      process.stdout.write((answer ?? '') + '\n')
      return answer
    },
    close() {},
  }
}

export async function runReview(
  database: HotlensDatabase,
  options: ReviewOptions = {},
): Promise<ReviewResult> {
  const root = options.goldRoot ?? findWorkspaceRoot(process.cwd())
  const goldPath = join(root, GOLD_RELATIVE_PATH)
  const candidates = collectReviewCandidates(database, options.limit ?? 10)

  const quiet = options.quiet === true
  const say = (text: string): void => {
    if (!quiet) process.stdout.write(text)
  }

  if (options.listOnly) {
    if (candidates.length === 0) {
      say('没有可抽检的多平台话题。先跑一轮 pnpm hotlens run（已合并的话题才会出现在这里）。\n')
    }
    if (!quiet) {
      candidates.forEach((candidate, index) => {
        printCandidate(candidate, index + 1, candidates.length)
      })
    }
    return { candidates: candidates.length, reviewed: 0, added: 0, goldPath }
  }

  if (candidates.length === 0) {
    say('没有可抽检的多平台话题。先跑一轮 pnpm hotlens run（已合并的话题才会出现在这里）。\n')
    return { candidates: 0, reviewed: 0, added: 0, goldPath }
  }

  say(
    '人工抽检：共 ' + String(candidates.length) + ' 个多平台话题\n' +
      '  y = 是同一事件   n = 不是同一事件   s = 跳过   q = 退出\n',
  )

  const existing = readGoldPairs(root)
  const collected: GoldPair[] = []
  const answers = options.answers ?? (await createAnswerSource())
  let reviewed = 0

  try {
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index]
      if (candidate === undefined) continue
      printCandidate(candidate, index + 1, candidates.length)

      let answer = ''
      let reachedEof = false
      while (!['y', 'n', 's', 'q'].includes(answer)) {
        const raw = await answers.ask('  判定? [y/n/s/q] ')
        if (raw === undefined) {

          reachedEof = true
          break
        }
        answer = raw.trim().toLowerCase()

        if (answer !== '' && !['y', 'n', 's', 'q'].includes(answer)) {
          say('  请输入 y / n / s / q\n')
        }
      }

      if (reachedEof) {
        process.stdout.write('\n（输入已结束，保存已判定的结果）\n')
        break
      }
      if (answer === 'q') break

      if (answer === 'y' || answer === 'n') {
        collected.push(...verdictToPairs(candidate, answer === 'y'))
        reviewed += 1
      }
    }
  } finally {
    answers.close()
  }

  const fresh = newGoldPairs(existing, collected)
  if (fresh.length > 0) {

    mkdirSync(root, { recursive: true })
    mkdirSync(join(root, 'fixtures'), { recursive: true })
    appendFileSync(goldPath, fresh.map((pair) => formatGoldLine(pair)).join('\n') + '\n', 'utf8')
  }

  process.stdout.write(
    '\n已判定 ' + String(reviewed) + ' 个话题\n' +
      '  新增样本 ' + String(fresh.length) + ' 条' +
      (fresh.length < collected.length
        ? '（' + String(collected.length - fresh.length) + ' 条与现有样本重复，已跳过）'
        : '') +
      '\n' +
      '  金标准：' + goldPath + '\n' +
      '  重新评测：pnpm eval:dedup\n',
  )

  return { candidates: candidates.length, reviewed, added: fresh.length, goldPath }
}
