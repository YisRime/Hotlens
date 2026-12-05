import * as core from './link-core.js'

const siteInput = document.getElementById('site')
const pageLine = document.getElementById('page')
const termInput = document.getElementById('term')
const kindSelect = document.getElementById('kind')
const weightInput = document.getElementById('weight')
const output = document.getElementById('out')
const copyButton = document.getElementById('copy')
const list = document.getElementById('bookmarks')
const empty = document.getElementById('empty')

let currentTab = null
let bookmarks = []

async function loadState() {
  const stored = await chrome.storage.local.get({ siteUrl: 'http://127.0.0.1:3000', bookmarks: [] })
  siteInput.value = String(stored.siteUrl || '')
  bookmarks = Array.isArray(stored.bookmarks) ? stored.bookmarks : []
  return stored
}

function renderBookmarks() {
  list.textContent = ''
  for (const entry of bookmarks) {
    const row = document.createElement('li')
    const link = document.createElement('a')
    link.href = entry.url
    link.textContent = entry.title
    link.title = entry.url
    link.target = '_blank'
    link.rel = 'noreferrer'
    const remove = document.createElement('button')
    remove.textContent = '删除'
    remove.addEventListener('click', async () => {
      bookmarks = core.removeBookmark(bookmarks, entry.url)
      await chrome.storage.local.set({ bookmarks: bookmarks })
      renderBookmarks()
    })
    row.append(link, remove)
    list.append(row)
  }
  empty.hidden = bookmarks.length > 0
}

async function saveSite() {
  const site = core.normalizeSite(siteInput.value)
  if (site !== '') {
    siteInput.value = site
    await chrome.storage.local.set({ siteUrl: site })
  }
  return site
}

async function init() {
  await loadState()
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  currentTab = tab || null
  const title = core.normalizeTitle(tab && tab.title)
  pageLine.textContent = title || '（当前页没有标题）'

  try {
    const [selection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => String(window.getSelection() || '').trim(),
    })
    const selected = selection && selection.result ? String(selection.result).trim() : ''
    termInput.value = selected || title.slice(0, 40)
  } catch {
    termInput.value = title.slice(0, 40)
  }
  renderBookmarks()
}

document.getElementById('check').addEventListener('click', async () => {
  const site = await saveSite()
  const url = core.searchUrl(site, currentTab && currentTab.title)
  if (url === null) {
    pageLine.textContent = '先填站点地址，并确保当前页有标题。'
    return
  }
  await chrome.tabs.create({ url: url })
})

document.getElementById('save').addEventListener('click', async () => {
  await saveSite()
  if (!currentTab || !currentTab.url) return
  bookmarks = core.addBookmark(bookmarks, { title: currentTab.title, url: currentTab.url }, Date.now())
  await chrome.storage.local.set({ bookmarks: bookmarks })
  renderBookmarks()
})

document.getElementById('make').addEventListener('click', () => {
  const command = core.buildCommand(termInput.value, kindSelect.value, Number(weightInput.value))
  output.textContent =
    command === null ? '关键词不能为空，也不能含单引号——换一个词试试。' : command
  output.hidden = false
  copyButton.hidden = command === null
})

copyButton.addEventListener('click', async () => {
  await navigator.clipboard.writeText(output.textContent || '')
  copyButton.textContent = '已复制'
})

init()
