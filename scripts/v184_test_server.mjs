// v184_test_server.mjs — раздаёт desktop-web/ на порту 3311,
// чтобы headless-браузер прошёл полный цикл загрузки игры.
import http from 'node:http'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop-web')
const PORT = 3311

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary', '.fbx': 'application/octet-stream', '.hdr': 'application/octet-stream',
  '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    let p = decodeURIComponent(url.pathname)
    if (p === '/') p = '/index.html'
    // SPA-fallback на index.html
    let file = path.join(ROOT, p)
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return }
    let data = await fs.readFile(file).catch(() => null)
    if (!data && !path.extname(p)) {
      data = await fs.readFile(path.join(ROOT, 'index.html'))
      p = '/index.html'
    }
    if (!data) { res.writeHead(404); res.end('not found'); return }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(p).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    })
    res.end(data)
  } catch (e) {
    res.writeHead(500); res.end(String(e?.message ?? e))
  }
})
server.listen(PORT, '127.0.0.1', () => {
  console.log(`test-server: desktop-web on http://127.0.0.1:${PORT}`)
})
