// v280_live_proof2.mjs — живой пруф фиксов v280 (паттерн v260_live):
// http-сервер на desktop-web, probe-режим, старт матча, зонды:
//   1) __v280.floors — полы ENTERABLE-домов (сруб: пол ≈ рельеф+1 м)
//   2) мебель: лог «v278 мебель в зданиях городов» — дома пропущены
//   3) капсула: player r=0.33 — проверяем через resolveCollisions
//      (зонд: телепорт игрока в сруб, пол под ногами = пол коллайдера)
// Запуск: node scripts/v280_live_proof2.mjs
import { chromium } from '/home/z/my-project/node_modules/playwright/index.mjs'
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join } from 'node:path'

const ROOT = '/home/z/my-project/desktop-web'
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.json': 'application/json', '.svg': 'image/svg+xml', '.hdr': 'application/octet-stream', '.fbx': 'application/octet-stream' }
const srv = createServer((req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (p === '/') p = '/index.html'
    const f = join(ROOT, p)
    if (!existsSync(f)) { res.writeHead(404); res.end(); return }
    res.writeHead(200, { 'Content-Type': MIME[extname(f)] || 'application/octet-stream' })
    res.end(readFileSync(f))
  } catch { res.writeHead(500); res.end() }
}).listen(8099)

const browser = await chromium.launch({
  headless: true,
  executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=3700', '--enable-unsafe-swiftshader', '--disable-gpu-process-crash-limit'],
})
const page = await browser.newPage({ viewport: { width: 160, height: 100 } })
const logs = []
page.on('pageerror', e => logs.push('[pg-err] ' + String(e).slice(0, 150)))
page.on('console', m => { const t = m.text(); if (/v278|v280|мебель|МЕБЕЛЬ|пол|здания/i.test(t)) logs.push('[pg] ' + t.slice(0, 200)) })

await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0', { waitUntil: 'domcontentloaded', timeout: 90000 })
try {
  await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 60000 })
  await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
  logs.push('== матч запущен')
} catch { logs.push('!! кнопка НАЧАТЬ МАТЧ не найдена') }

// ждём мир
let ready = false
for (let i = 0; i < 130 && !ready; i++) {
  await new Promise(r => setTimeout(r, 2000))
  ready = await page.evaluate(() => { const g = window.__game; if (g) g.renderOff = true; return !!(g && g.player && g.phase === 'playing') }).catch(() => false)
}
logs.push('== мир готов: ' + ready)
await new Promise(r => setTimeout(r, 2000))

// ТЕСТ 1: полы SF-домов
const floors = await page.evaluate(() => {
  const w = window
  return w.__v280?.floors?.map(f => ({ cx: +f.cx.toFixed(0), cz: +f.cz.toFixed(0), y: +f.y.toFixed(2), hx: +f.hx.toFixed(1), hz: +f.hz.toFixed(1) })) ?? null
}).catch(e => [{ err: String(e).slice(0, 100) }])
logs.push('ТЕСТ-1 ПОЛЫ SF: ' + JSON.stringify(floors))

// ТЕСТ 2: игрок в срубе (-131,-134): пол под ногами = пол коллайдера,
// не рельеф (проваливание исправлено)
const srub = await page.evaluate(() => {
  const g = window.__game
  const p = g.player
  // телепорт в центр сруба
  p.pos.set(-131, 30, -134)
  p.vel?.set?.(0, 0, 0)
  g.update?.(0.05)
  const floor = g.floorHeight ? g.floorHeight(-131, -134, 30) : null
  const terrain = g.groundHeight ? g.groundHeight(-131, -134, 30) : null
  return { playerY: +p.pos.y.toFixed(2), floor: floor != null ? +floor.toFixed(2) : null, terrain: terrain != null ? +terrain.toFixed(2) : null }
}).catch(e => ({ err: String(e).slice(0, 150) }))
logs.push('ТЕСТ-2 СРУБ (пол против рельефа): ' + JSON.stringify(srub))

// ТЕСТ 3: капсула игрока — замер через resolveCollisions: игрок в проёме
// двери 1.4 м (дверной проём house): проходим ли центр двери
const door = await page.evaluate(() => {
  const g = window.__game
  // ближайший дом к центру Лугового: ищем building ЛУГОВОЕ
  const t = g.world?.towns?.find(tw => tw.name === 'ЛУГОВОЕ')
  if (!t) return { err: 'Луговое не найдено' }
  const b = t.buildings[0]
  // точка дверного проёма: дверь на стороне doorSide
  const side = b.doorSide ?? 0
  const dx = [0, b.w / 2, 0, -b.w / 2][side], dz = [-b.d / 2, 0, b.d / 2, 0][side]
  const px = b.cx + dx, pz = b.cz + dz
  const p = g.player
  p.pos.set(px, g.floorHeight(px, pz, p.pos.y) + 0.1, pz)
  g.update?.(0.05)
  return { house: { cx: Math.round(b.cx), cz: Math.round(b.cz), w: +b.w.toFixed(1), doorSide: side }, doorPos: { x: +px.toFixed(0), z: +pz.toFixed(0) }, playerY: +p.pos.y.toFixed(2), stillClose: Math.abs(p.pos.x - px) < 0.3 && Math.abs(p.pos.z - pz) < 0.3 }
}).catch(e => ({ err: String(e).slice(0, 150) }))
logs.push('ТЕСТ-3 ДВЕРЬ 1.4 м (игрок в проёме, не вытолкнут): ' + JSON.stringify(door))

for (const l of logs) console.log(l)
await (await import('node:fs/promises')).writeFile('/home/z/my-project/build_v280_live.log', logs.join('\n'), 'utf-8')
await browser.close()
srv.close()
process.exit(0)
