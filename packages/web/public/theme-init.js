try {
  var theme = globalThis.localStorage.getItem('hotlens.theme')
  globalThis.document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark'
} catch {
  globalThis.document.documentElement.dataset.theme = 'dark'
}
