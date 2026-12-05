export const EMPTY_PAGE_PARAM = '_none'

export const DAYS_PAGE_SIZE = 30

export function daysPageHref(page: number): string {
  return page <= 1 ? '/days' : '/days/page/' + String(page)
}

export interface PageParam {
  readonly page: string
}

export function pageParamsFromTotal(total: number, pageSize: number): PageParam[] {
  const safeTotal = Math.max(0, Math.floor(total))
  const safeSize = Math.max(1, Math.floor(pageSize))
  const totalPages = Math.max(1, Math.ceil(safeTotal / safeSize))

  const params: PageParam[] = []
  for (let page = 2; page <= totalPages; page += 1) {
    params.push({ page: String(page) })
  }
  return params.length === 0 ? [{ page: EMPTY_PAGE_PARAM }] : params
}

export function resolvePageNumber(raw: string, total: number, pageSize: number): number | null {
  const safeSize = Math.max(1, Math.floor(pageSize))
  const totalPages = Math.max(1, Math.ceil(Math.max(0, Math.floor(total)) / safeSize))

  if (!/^[0-9]+$/.test(raw)) {
    return null
  }

  const page = Number.parseInt(raw, 10)
  if (page < 2 || page > totalPages) {
    return null
  }
  return page
}
