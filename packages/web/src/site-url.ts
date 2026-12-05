export function siteUrl(): string {
  const configured = process.env.HOTLENS_SITE_URL
  if (configured !== undefined && configured !== '') {
    return configured.replace(/\/+$/, '')
  }
  return 'https://localhost:3000'
}
