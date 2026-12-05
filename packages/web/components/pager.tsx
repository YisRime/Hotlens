import Link from 'next/link'

export function Pager({
  page,
  totalPages,
  hrefFor,
  newerLabel = '← 较新',
  olderLabel = '更早 →',
}: {
  page: number
  totalPages: number

  hrefFor: (page: number) => string

  newerLabel?: string

  olderLabel?: string
}) {
  if (totalPages <= 1) return null

  return (
    <nav className="print-hide mt-6 flex items-center justify-between border-t border-neutral-900 pt-4 text-xs">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className="text-neutral-400 hover:text-white">
          {newerLabel}
        </Link>
      ) : (
        <span />
      )}
      <span className="tabular text-neutral-600">
        第 {page} / {totalPages} 页
      </span>
      {page < totalPages ? (
        <Link href={hrefFor(page + 1)} className="text-neutral-400 hover:text-white">
          {olderLabel}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
