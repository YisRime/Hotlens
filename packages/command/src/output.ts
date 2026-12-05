export function isJsonMode(args: readonly string[]): boolean {
  return args.includes('--json')
}

export function printJson(value: unknown): void {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n')
}

export function warn(message: string): void {
  process.stderr.write(message + '\n')
}
