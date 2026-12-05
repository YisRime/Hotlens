export interface Ok<T> {
  readonly ok: true
  readonly data: T
}

export interface Err<E extends string> {
  readonly ok: false
  readonly code: E
  readonly message: string
}

export type Result<T, E extends string = string> = Ok<T> | Err<E>

export function ok<T>(data: T): Ok<T> {
  return { ok: true, data }
}

export function err<E extends string>(code: E, message: string): Err<E> {
  return { ok: false, code, message }
}

export function isErr<T, E extends string>(result: Result<T, E>): result is Err<E> {
  return !result.ok
}

export function isOk<T, E extends string>(result: Result<T, E>): result is Ok<T> {
  return result.ok
}
