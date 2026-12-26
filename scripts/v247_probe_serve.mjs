// v247_probe_serve.mjs — мини-сервер для зонда: /models/* из public/models,
// /probe.js — сборка esbuild, / — страница зонда. Порт 8247.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = '/home/z/my-project'
const PUB = path.join(ROOT, 'public')
const OUT = path.join(ROOT, '_probe247')
const MIME = { '.glb': 'model/gltf-binary', '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg' }

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0])
  let f = null
  if (url === '/' || url === '/index.html') f = path.join(OUT, 'probe.html')
  else if (url === '/probe.js') f = path.join(OUT, 'probe.bundle.js')
  else if (url === '/bake') f = path.join(OUT, 'bake.html')
  else if (url === '/bake.js') f = path.join(OUT, 'bake.bundle.js')
  else if (url.startsWith('/_dl/')) { const pp = url.slice(5).split('/'); f = path.join(ROOT, '_dl_v245', pp[0], '_x', ...pp.slice(1)); if (!f.startsWith(path.join(ROOT, '_dl_v245'))) f = null }
  else if (url.startsWith('/models/') || url.startsWith('/audio/') || url.startsWith('/draco/')) {
    f = path.join(PUB, url)
    if (!f.startsWith(PUB)) f = null
  }
  if (!f || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('404 ' + url); return }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' })
  fs.createReadStream(f).pipe(res)
}).listen(8247, '127.0.0.1', () => console.log('probe server :8247'))
