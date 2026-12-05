export type FlagNumber =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly message: string }

export function parseIntegerFlag(
  raw: string | undefined,
  flag: string,
  options: { readonly fallback?: number; readonly min: number; readonly max?: number },
): FlagNumber {
  if (raw === undefined) return { ok: true, value: options.fallback ?? options.min }

  const value = Number(raw)
  const inRange =
    Number.isInteger(value) &&
    value >= options.min &&
    (options.max === undefined || value <= options.max)
  if (!inRange) {
    const requirement =
      options.max === undefined
        ? options.min <= 0
          ? '非负整数'
          : '大于等于 ' + String(options.min) + ' 的整数'
        : '在 ' + String(options.min) + '..' + String(options.max) + ' 之间的整数'
    return { ok: false, message: flag + ' 必须是' + requirement + ': ' + raw }
  }
  return { ok: true, value }
}
