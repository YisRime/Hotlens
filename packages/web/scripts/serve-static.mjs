import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const root = process.argv[2] ?? 'out'
const port = Number(process.argv[3] ?? 3100)
const host = process.env.HOTLENS_HOST ?? '127.0.0.1'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
}

function safeJoin(base, requestPath) {
  const cleaned = normalize(decodeURIComponent(requestPath))
  if (cleaned === '..' || cleaned.startsWith('../')) {
    throw new Error('forbidden path')
  }
  return join(base, cleaned)
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  let path = url.pathname
  if (path.endsWith('/')) path += 'index.html'

  const candidates = extname(path) === '' ? [path, path + '.html'] : [path]
  for (const candidate of candidates) {
    try {
      const file = safeJoin(root, candidate)
      const body = await readFile(file)
      response.writeHead(200, {
        'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      })
      response.end(body)
      return
    } catch {
      continue
    }
  }

  try {
    const notFound = await readFile(join(root, '404.html'))
    response.writeHead(404, { 'content-type': 'text/html; charset=utf-8' })
    response.end(notFound)
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    response.end('not found')
  }
}).listen(port, host, () => {
  process.stdout.write('预览静态站: http://' + host + ':' + String(port) + ' (目录 ' + root + ')\n')
})
