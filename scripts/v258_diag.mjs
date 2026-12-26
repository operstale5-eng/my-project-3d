// v258_diag.mjs — что с importmap?
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import { createServer } from 'http'
import { readFileSync } from 'fs'
const server = createServer((req, res) => {
  const p = req.url.split('?')[0]
  const send = (code, type, data) => { try { res.writeHead(code, { 'Content-Type': type }); res.end(data) } catch { /* уже закрыт */ } }
  if (p === '/favicon.ico') return send(204, 'text/plain', '')
  if (p === '/') return send(200, 'text/html', '<!doctype html><html><body><script type="importmap">{"imports":{"three":"http://127.0.0.1:8123/build/three.module.js","three/examples/jsm/":"http://127.0.0.1:8123/examples/jsm/"}}</script></body></html>')
  // раздаём node_modules/three целиком: /build/*, /jsm/*
  const threeRoot = 'node_modules/three/'
  if (p.startsWith('/build/') || p.startsWith('/examples/')) {
    try { return send(200, p.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', readFileSync(threeRoot + p.slice(1))) } catch { return send(404, 'text/plain', 'x') }
  }
  try { return send(200, 'application/octet-stream', readFileSync('public/models' + p)) } catch { return send(404, 'text/plain', 'x') }
}).listen(8123)
const browser = await chromium.launch({ headless: true, executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--no-sandbox'] })
const page = await browser.newPage()
page.on('console', m => console.log('[pg]', m.text().slice(0, 150)))
await page.goto('http://127.0.0.1:8123/')
// importmap через addScriptTag (надёжнее setContent)
const r = await page.evaluate(async () => {
  try {
    const m = await import('three')
    return 'three OK: ' + (m.REVISION || '?')
  } catch (e) { return 'three FAIL: ' + String(e).slice(0, 120) }
}).catch(e => 'EVAL: ' + String(e).slice(0, 150))
console.log(r)
await browser.close()
server.close()
