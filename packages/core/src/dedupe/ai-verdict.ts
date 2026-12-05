import { explainSameTitle } from './cluster'
import { semanticCandidate } from './semantic'

const WEAK_REASONS = new Set(['fingerprint', 'entity_gate', 'edit_distance', 'containment'])

export interface GrayZone {
  readonly eligible: boolean
  readonly score: number
  readonly reasons: readonly string[]
}

export interface AiVerdict {
  readonly same: boolean
  readonly reason: string
  readonly confidence: 'low' | 'medium' | 'high'
}

export interface VerdictApplication {
  readonly same: boolean

  readonly vetoed: boolean
}

export function assessGrayZone(a: string, b: string): GrayZone {
  const explanation = explainSameTitle(a, b)
  if (explanation.evidence.numericConflicts.length > 0) {
    return { eligible: false, score: 0, reasons: ['numeric_conflict'] }
  }
  if (explanation.same) {
    if (WEAK_REASONS.has(explanation.reason)) {
      return { eligible: true, score: 0, reasons: [explanation.reason] }
    }
    return { eligible: false, score: 0, reasons: ['rules_same'] }
  }
  const semantic = semanticCandidate(a, b)
  if (!semantic.candidate) return { eligible: false, score: semantic.score, reasons: semantic.reasons }
  return { eligible: true, score: semantic.score, reasons: semantic.reasons }
}

export function applyAiVerdict(ruleSame: boolean, verdict: AiVerdict): VerdictApplication {
  if (ruleSame && !verdict.same && verdict.confidence === 'high') {
    return { same: false, vetoed: true }
  }
  return { same: ruleSame, vetoed: false }
}
