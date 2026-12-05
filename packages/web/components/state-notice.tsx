import { UI_STATE_COPY, type UiState } from '../src/ui-states'

export function StateNotice({
  state,
  children,
  className = '',
}: {
  state: UiState
  children?: React.ReactNode
  className?: string
}) {
  const copy = UI_STATE_COPY[state]
  const tone =
    copy.role === 'alert'
      ? 'border-amber-900/60 bg-amber-950/20 text-amber-200'
      : 'border-[color:var(--border-subtle)] bg-[color:var(--surface-1)] text-[color:var(--text-muted)]'

  return (
    <div role={copy.role} className={'rounded-md border p-4 text-sm ' + tone + ' ' + className}>
      <p className="font-medium">{copy.label}</p>
      <p className="mt-1 text-xs opacity-80">{copy.message}</p>
      {children}
    </div>
  )
}
