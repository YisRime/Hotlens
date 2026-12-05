export async function copyTextWithFallback(
  text: string,
  label = '复制内容',
): Promise<'copied' | 'manual'> {
  if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined) {
    try {
      await navigator.clipboard.writeText(text)
      return 'copied'
    } catch {
      return 'manual'
    }
  }
  try {
    window.prompt(label, text)
  } catch {
    return 'manual'
  }
  return 'manual'
}
