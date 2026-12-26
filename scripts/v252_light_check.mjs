// v252_light_check.mjs — лёгкая проверка: мир собирается, склейка
// сработала, Ми-8/Икар/БТР на месте, метрики сцены компактно
// (traverse с счётчиком без Box3). node scripts/v252_light_check.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2048'] })
const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
const logs = []
page.on('console', m => {
  const t = m.text()
  logs.push(t)
  if (/\[props\]|СКЛЕЙКА|\[ikar\]|\[mi8\]|\[vehicles3d\]|ERR|Error|error/i.test(t)) console.log('[pg]', t.slice(0, 150))
})
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 180)))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&lite=3&mode=summer', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
await page.evaluate(() => { document.querySelectorAll('button,span,div').forEach(e => { if (e.textContent?.includes('НАЧАТЬ МАТЧ')) (e.closest('button') ?? e).click() }) })
let ready = false
for (let i = 0; i < 90 && !ready; i++) {
  await new Promise(r => setTimeout(r, 3000))
  ready = await page.evaluate(() => {
    const g = window.__game
    return !!(g && g.cable && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane'))
  }).catch(() => false)
}
console.log('мир готов:', ready)
// ВЫКЛЮЧИТЬ РЕНДЕР (как v251-тест): headless-кадр зимы валит страницу
await page.evaluate(() => { window.__game.renderOff = true }).catch(() => { })
await new Promise(r => setTimeout(r, 1500))
// ждать пропсы+склейку (лог «[props] v252 СКЛЕЙКА»)
let merged = false
for (let i = 0; i < 40 && !merged; i++) {
  await new Promise(r => setTimeout(r, 2000))
  merged = logs.some(t => t.includes('СКЛЕЙКА'))
}
console.log('склейка выполнена:', merged)

// (метрики сцены печатает сама игра в [props] v252 СКЛЕЙКА — тут только лог)
const stSimple = await page.evaluate(() => {
  const g = window.__game
  const vehicles = g.vehicles.vehicles
  return {
    mi8Ok: !!g.heli && !g.heli.destroyed,
    mi8Pos: g.heli ? [Math.round(g.heli.pos.x), Math.round(g.heli.pos.z)] : null,
    ikarOk: !!g.trike && !g.trike.destroyed,
    apcN: vehicles.filter(v => v.kind === 'apc' && !v.destroyed).length,
    snmN: vehicles.filter(v => v.kind === 'snowmobile' && !v.destroyed).length,
    cabins: g.cable.cabins.length,
  }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('=== ТРАНСПОРТ:', JSON.stringify(stSimple))
fs.writeFileSync('/tmp/render/v252_check.json', JSON.stringify({ stSimple, logs: logs.filter(t => t.includes('СКЛЕЙКА') || t.includes('[mi8]') || t.includes('[ikar]') || t.includes('v249 мировые')) }, null, 1))

// тест Ми-8: сесть, шаг до отрыва, висение
const heliTest = await page.evaluate(() => {
  const g = window.__game
  if (!g.heli || g.heli.destroyed) return { err: 'нет Ми-8' }
  g.player.pos.set(g.heli.pos.x + 3, g.heli.pos.y + 1, g.heli.pos.z)
  const msg = g.heli.board(g.player)
  const y0 = g.heli.pos.y
  // шаг-газ 3 с (90 тиков 1/30)
  g.player.keys.ShiftLeft = true
  for (let i = 0; i < 90; i++) g.heli.update(1 / 30, g.player)
  g.player.keys.ShiftLeft = false
  const y1 = g.heli.pos.y
  // наклон вперёд + разгон 2 с
  g.player.keys.KeyW = true
  for (let i = 0; i < 60; i++) g.heli.update(1 / 30, g.player)
  g.player.keys.KeyW = false
  const spd = g.heli.vSpeed
  const airborne = g.heli.isAirborne
  // выйти (мягко посадим: шаг вниз)
  g.heli.exit(g.player)
  return { board: msg.slice(0, 40), climb: +(y1 - y0).toFixed(1), speedAfterPitch: +spd.toFixed(1), airborne }
}).catch(e => ({ err: String(e).slice(0, 200) }))
console.log('=== ТЕСТ Ми-8 (climb>0, speed>0, airborne=true):', JSON.stringify(heliTest))

// тест БТР: сесть, газ, едет носом вперёд?
const apcTest = await page.evaluate(() => {
  const g = window.__game
  const apc = g.vehicles.vehicles.find(v => v.kind === 'apc' && !v.destroyed)
  if (!apc) return { err: 'нет БТР' }
  g.player.pos.set(apc.pos.x + 2, apc.pos.y + 1, apc.pos.z + 2)
  g.player.state = 'ground'
  g.vehicles.enter(apc, g.player)
  const yaw = apc.yaw
  const x0 = apc.pos.x, z0 = apc.pos.z
  g.player.keys.KeyW = true
  for (let i = 0; i < 120; i++) g.vehicles.update(1 / 30, g.player, g.bots?.bots ?? [])
  g.player.keys.KeyW = false
  const dx = apc.pos.x - x0, dz = apc.pos.z - z0
  const fx = Math.sin(yaw), fz = Math.cos(yaw)
  const dot = dx * fx + dz * fz
  return { yaw: +yaw.toFixed(2), moved: [Math.round(dx * 10) / 10, Math.round(dz * 10) / 10], forwardDot: +dot.toFixed(2), noseFirst: dot > 0, speed: +apc.speed.toFixed(1) }
}).catch(e => ({ err: String(e).slice(0, 200) }))
console.log('=== ТЕСТ БТР (noseFirst=true):', JSON.stringify(apcTest))

fs.writeFileSync('/tmp/render/v252_check.json2', JSON.stringify({ stSimple, heliTest, apcTest, mergeLog: logs.filter(t => t.includes('СКЛЕЙКА') || t.includes('[mi8]') || t.includes('[ikar]')) }, null, 1))
console.log('DONE')
await browser.close()
