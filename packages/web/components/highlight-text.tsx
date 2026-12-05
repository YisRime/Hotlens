import { splitHighlight } from '@hotlens/core'

export function HighlightText({ text, query }: { text: string; query: string }) {
  const segments = splitHighlight(text, query)
  if (!segments.some((segment) => segment.match)) return <>{text}</>
  return (
    <>
      {segments.map((segment, index) =>
        segment.match ? (
          <mark key={index} className="rounded-sm bg-yellow-400/25 px-0.5 text-neutral-100">
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  )
}
