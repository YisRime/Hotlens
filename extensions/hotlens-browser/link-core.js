export function normalizeTitle(title) {
  return String(title || '').replace(/\s+/g, ' ').trim()
}

export function normalizeSite(site) {
  const raw = String(site || '').trim().replace(/\/+$/, '')
  if (raw === '') return ''
  return /^https?:\/\//i.test(raw) ? raw : 'http://' + raw
}

export function searchUrl(site, title) {
  const base = normalizeSite(site)
  const term = normalizeTitle(title)
  if (base === '' || term === '') return null
  return base + '/search?q=' + encodeURIComponent(term)
}

export function quoteTerm(term) {
  const value = normalizeTitle(term)
  if (value === '' || value.indexOf("'") !== -1) return null
  return "'" + value + "'"
}

export function buildCommand(term, kind, weight) {
  const quoted = quoteTerm(term)
  if (quoted === null) return null
  const safeKind = kind === 'mute' ? 'mute' : 'boost'
  const numeric = Number(weight)
  const safeWeight = Number.isFinite(numeric) && numeric > 0 ? numeric : 1
  return 'pnpm hotlens filter add ' + safeKind + ' ' + quoted + ' --weight ' + String(safeWeight)
}

export const BOOKMARK_LIMIT = 50

export function addBookmark(list, item, now) {
  const url = String((item && item.url) || '').trim()
  const title = normalizeTitle(item && item.title)
  if (url === '' || title === '') return Array.isArray(list) ? list.slice() : []
  const rest = (Array.isArray(list) ? list : []).filter((entry) => entry && entry.url !== url)
  return [{ title: title, url: url, at: Number(now) || 0 }].concat(rest).slice(0, BOOKMARK_LIMIT)
}

export function removeBookmark(list, url) {
  return (Array.isArray(list) ? list : []).filter((entry) => entry && entry.url !== url)
}
