// v298_wire_shot.mjs — скриншот сравнения егозы (текущий GLB vs спираль)
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { chromium } from '/home/z/.npm-global/lib/node_modules/playwright/index.mjs'

const ROOT = '/home/z/my-project'
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' }
const server = createServer(async (req, res) => {
  try {
    const u = decodeURIComponent(req.url.split('?')[0])
    // /models/* → public/models/*, остальное — от корня проекта
    const rel = u.startsWith('/models/') ? '/public' + u : u
    const p = normalize(join(ROOT, rel))
    if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end() }
    const data = await readFile(p)
    res.writeHead(200, { 'Content-Type': types[extname(p)] || 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404); res.end() }
})
await new Promise(r => server.listen(3398, '127.0.0.1', r))
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1200, height: 600 } })
page.on('console', m => console.log('[page]', m.text()))
page.on('pageerror', e => console.log('[pageerror]', e.message))
page.on('requestfailed', r => console.log('[reqfail]', r.url(), r.failure()?.errorText))
page.on('response', r => { if (r.status() >= 400) console.log('[http]', r.status(), r.url()) })
await page.goto('http://127.0.0.1:3398/scripts/one.html', { waitUntil: 'load' })
await page.waitForFunction('window.__done === true', null, { timeout: 30000 }).catch(e => console.log('wait fail', e.message))
await page.waitForTimeout(500)
await page.screenshot({ path: '/home/z/my-project/scripts/_one.png' })
await browser.close()
server.close()
console.log('shot saved')
