import { FINGERPRINT_PATTERN, err, ok, type Result } from '@hotlens/util'

import { cleanTitle, shingleTitle } from './title'

export const SIMHASH_BITS = 64

export const SIMILARITY_THRESHOLD = 8

const FNV_OFFSET_BASIS = 0xcbf29ce484222325n
const FNV_PRIME = 0x100000001b3n
const UINT64_MASK = 0xffffffffffffffffn

export function fnv1a64(text: string): bigint {
  const bytes = new TextEncoder().encode(text)
  let hash = FNV_OFFSET_BASIS
  for (const byte of bytes) {
    hash ^= BigInt(byte)
    hash = (hash * FNV_PRIME) & UINT64_MASK
  }
  return hash
}

export function fnv1a64Hex(text: string): string {
  return fnv1a64(text).toString(16).padStart(16, '0')
}

export function simhash64(tokens: readonly string[]): string {
  const weights: number[] = Array.from({ length: SIMHASH_BITS }, () => 0)

  for (const token of tokens) {
    const hash = fnv1a64(token)
    for (let bit = 0; bit < SIMHASH_BITS; bit += 1) {
      const isSet = ((hash >> BigInt(bit)) & 1n) === 1n
      const previous = weights[bit] ?? 0
      weights[bit] = isSet ? previous + 1 : previous - 1
    }
  }

  let fingerprint = 0n
  for (let bit = 0; bit < SIMHASH_BITS; bit += 1) {
    if ((weights[bit] ?? 0) > 0) {
      fingerprint |= 1n << BigInt(bit)
    }
  }

  return fingerprint.toString(16).padStart(16, '0')
}

export type FingerprintErrorCode = 'invalid_fingerprint'

export function parseFingerprint(fingerprint: string): bigint | null {
  if (!FINGERPRINT_PATTERN.test(fingerprint)) return null
  return BigInt(`0x${fingerprint}`)
}

export function popcount(value: bigint): number {
  let count = 0
  let cursor = value
  while (cursor > 0n) {
    if ((cursor & 1n) === 1n) count += 1
    cursor >>= 1n
  }
  return count
}

export function hammingDistance(a: string, b: string): Result<number, FingerprintErrorCode> {
  const left = parseFingerprint(a)
  if (left === null) {
    return err('invalid_fingerprint', `指纹格式非法: ${a}`)
  }
  const right = parseFingerprint(b)
  if (right === null) {
    return err('invalid_fingerprint', `指纹格式非法: ${b}`)
  }
  return ok(popcount(left ^ right))
}

export function fingerprintOf(title: string): string {
  return simhash64(shingleTitle(cleanTitle(title)))
}

export function isSimilarFingerprint(a: string, b: string): boolean {
  const distance = hammingDistance(a, b)
  return distance.ok && distance.data <= SIMILARITY_THRESHOLD
}
