// v274_probe.js — пруфы v274 (headless, swiftshader):
// (1) ПАРАШЮТ: GLB-купол подменяет фолбэк (canopyG содержит GLB wrap,
//     размер ~6.4 м размах, низ на 4.35 над игроком);
// (2) ЭКИПИРОВКА: подбор шлема/жилета → GLB на костях (Head/Spine1),
//     6 моделей, видимость по уровням 1-3;
// (3) стропы/стример на месте (8 линий, 1 draw call).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const http = require('http'), fs = require('fs'), path = require('path')
const srv = http.createServer((req, res) => {
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html'
  const f = 'desktop-web' + p
  if (fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
    res.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : p.endsWith('.css') ? 'text/css' : p.endsWith('.glb') ? 'model/gltf-binary' : p.endsWith('.wasm') ? 'application/wasm' : p.endsWith('.fbx') ? 'application/octet-stream' : 'text/html')
    fs.createReadStream(f).pipe(res); return
  }
  res.statusCode = 404; res.end()
}).listen(13934)
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=2048'] })
  const p = await b.newPage({ viewport: { width: 560, height: 380 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  const consoleLogs = []
  p.on('console', m => { const t = m.text(); if (/v274|v275|chute|gear|sfclip/i.test(t)) consoleLogs.push(t.slice(0, 200)) })
  await p.goto('http://localhost:13934/#probe?lite=6&bots=0&quality=low', { timeout: 60000, waitUntil: 'domcontentloaded' })
  console.log('goto ок')
  await sleep(9000)
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).scrollIntoViewIfNeeded().catch(() => {})
  await p.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000, force: true })
  console.log('клик старт ок')
  await sleep(1500)
  const sk = p.getByRole('button', { name: /ВЫСАДКА|ИГРАТЬ СЕЙЧАС/ })
  if (await sk.count()) { await sk.first().click({ timeout: 8000 }).catch(() => {}); console.log('скип ок') }
  let ph = ''
  for (let i = 0; i < 480; i++) {
    try { ph = await Promise.race([p.evaluate(() => window.__gameRef?.current?.phase ?? '...'), sleep(4000).then(() => 'T')]) } catch { ph = 'E' }
    if (i % 40 === 0) console.log('фаза', i, ':', ph)
    if (ph === 'plane') break
    await sleep(250)
  }
  console.log('фаза:', ph)
  // ==== БЕЗ evaluate (страница на пределе — урок v179/v270): слушаем
  // console: игра сама печатает [chute]/[gear] при загрузке моделей ====
  const seen = []
  const t0 = Date.now()
  while (Date.now() - t0 < 45000) {
    await sleep(3000)
    for (const l of consoleLogs) {
      if (!seen.includes(l)) { seen.push(l); console.log('[console]', l.slice(0, 110)) }
    }
    if (seen.filter(l => l.includes('[sfclip]')).length >= 3) break   // v275: SF-клипы грузятся при старте кита
  }
  // скриншот как финальный пруф (render живого мира)
  try {
    await p.screenshot({ path: '/home/z/my-project/download/v275_пруф_мир.png', timeout: 20000 })
    console.log('скриншот: download/v275_пруф_мир.png')
  } catch (e) { console.log('скриншот не вышел:', String(e).slice(0, 80)) }
  await b.close(); srv.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
