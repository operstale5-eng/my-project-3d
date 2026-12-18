// v247_probe_game.mjs — зонд РЕАЛЬНОЙ игры в headless Chromium (SwiftShader).
// Открывает dev-сервер Next с #probe, стартует зимний свободный мир на
// low-качестве, перематывает время суток, наводит камеру и делает скрины.
// Использование: node scripts/v247_probe_game.mjs <шаг: sky|fir|all> [url]
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const OUT = '/home/z/my-project/_probe247'
fs.mkdirSync(OUT, { recursive: true })
const STEP = process.argv[2] ?? 'all'
const URL0 = process.argv[3] ?? 'http://localhost:3000/'
const VIEW = { width: 960, height: 540 }
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

// в кэше песочницы лежит chromium-1200 (от другой версии playwright) —
// указываем его явно, докачивать браузеры не нужно
const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const browser = await chromium.launch({
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=1536', '--disable-extensions', '--mute-audio'],
})
const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 })
const page = await ctx.newPage()
const logs = []
page.on('console', m => {
  const t = m.text()
  logs.push(`[${m.type()}] ${t}`)
  if (/v245Sky|v247|nature\]|xmas\]|nature-dbg\] pack|Ошибка|Error|error/i.test(t)) log('console:', t.slice(0, 220))
})
page.on('pageerror', e => log('PAGEERROR:', String(e).slice(0, 300)))

const shot = async (name) => {
  const f = path.join(OUT, name + '.png')
  await page.screenshot({ path: f, timeout: 60_000 })
  log('скрин', name, fs.statSync(f).size, 'байт')
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
const waitFor = async (fn, timeout, label) => {
  const t0 = Date.now()
  while (Date.now() - t0 < timeout) {
    try { const v = await page.evaluate(fn); if (v) return v } catch { /* страница ещё жива? */ }
    await sleep(500)
  }
  log('TIMEOUT:', label)
  return null
}

await page.goto(URL0 + '?probe=1#probe?mode=winter&quality=low&bots=0', { waitUntil: 'domcontentloaded', timeout: 180_000 })
log('страница открыта')
await waitFor(() => !!window.__store, 120_000, 'store')
await page.evaluate(() => {
  const st = window.__store
  st.getState().setSettings({ mode: 'winter', quality: 'low', botCount: 0, fov: 75 })
  st.getState().setScreen('game')
})
log('матч запущен (winter/low/bots=0)')
const g = await waitFor(() => {
  const g = window.__gameRef && window.__gameRef.current
  return g ? { phase: g.phase, winter: g.winterMode, free: g.freeMode, q: g.quality } : null
}, 240_000, 'game')
log('движок:', JSON.stringify(g))

// ждать зимний кит (пихты + нарядная ёлка)
const nat = await waitFor(() => {
  const p = window.__probe && window.__probe.nat()
  if (!p) return null
  const need = ['fir_large', 'fir_large2', 'fir_mid', 'fir_small', 'xmas_tree']
  const st = p.protos
  if (need.every(k => st[k])) return p
  return null
}, 420_000, 'winter kit')
log('кит:', JSON.stringify(nat))

const state = () => page.evaluate(() => {
  const g = window.__gameRef.current
  const d = g._dayState
  return {
    phase: g.phase, t: Math.round(g.matchTime), dayP: +g._dayP.toFixed(3), nightK: +d.nightK.toFixed(2),
    cloudK: +g.weather.cloudK.toFixed(2), snowK: +g.weather.snowK.toFixed(2), fogK: +g.weather.fogK.toFixed(2),
    moonDir: [+d.moonDir.x.toFixed(2), +d.moonDir.y.toFixed(2), +d.moonDir.z.toFixed(2)],
    pos: [+g.player.pos.x.toFixed(1), +g.player.pos.y.toFixed(1), +g.player.pos.z.toFixed(1)],
    fps: Math.round(g.fpsAvg),
  }
})

/** смотри в направлении d (мировый вектор) */
const lookAt = (dx, dy, dz) => page.evaluate(([dx, dy, dz]) => {
  const g = window.__gameRef.current
  const len = Math.hypot(dx, dy, dz); dx /= len; dy /= len; dz /= len
  const yaw = Math.atan2(-dx, -dz), pitch = Math.asin(Math.max(-1, Math.min(1, dy)))
  g.player.yaw = yaw; g.player.pitch = pitch
  return { yaw: +yaw.toFixed(3), pitch: +pitch.toFixed(3), vy: +g.player.viewYaw().toFixed(3), vp: +g.player.viewPitch().toFixed(3) }
}, [dx, dy, dz])

const freezeCam = async (frames = 30) => {
  // держим взгляд, пока камера сглаживается (viewYaw/viewPitch интерполируются)
  for (let i = 0; i < frames; i++) { await page.evaluate(() => { const g = window.__gameRef.current; g.player.keys = {}; g.player.firing = false }); await sleep(100) }
}

if (STEP === 'sky' || STEP === 'all') {
  log('state0:', JSON.stringify(await state()))
  await page.evaluate(() => { window.__gameRef.current.matchTime = 300 })
  await sleep(1500)
  const st = await state()
  log('state ночь:', JSON.stringify(st))
  await lookAt(...st.moonDir)
  await freezeCam(25)
  log('смотрим на луну, погода по умолчанию (первый фронт — снег)')
  await shot('sky_night_default_weather')
  const camDir = await page.evaluate(() => { const g = window.__gameRef.current; const v = new g.camera.position.constructor(); g.camera.getWorldDirection(v); return [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(2)] })
  log('камера смотрит:', JSON.stringify(camDir), 'луна:', JSON.stringify(st.moonDir))
  // чистое небо: подменяем состояние погоды (только в зонде)
  await page.evaluate(() => { const g = window.__gameRef.current; g.weather.stateAt = () => ({ cloud: 0.06, rain: 0, storm: 0, fog: 0 }) })
  await sleep(2500)
  log('state ясная ночь:', JSON.stringify(await state()))
  await lookAt(...st.moonDir)
  await freezeCam(20)
  await shot('sky_night_clear_moon')
  // Млечный Путь: смотрим на юг/зенит (панорама — полоса через всё небо)
  await lookAt(0.3, 0.55, 0.8)
  await freezeCam(20)
  await shot('sky_night_clear_milky_a')
  await lookAt(-0.7, 0.5, -0.5)
  await freezeCam(20)
  await shot('sky_night_clear_milky_b')
}

if (STEP === 'fir' || STEP === 'all') {
  // день, ясная погода
  await page.evaluate(() => { const g = window.__gameRef.current; g.matchTime = 60; g.weather.stateAt = () => ({ cloud: 0.1, rain: 0, storm: 0, fog: 0 }) })
  await sleep(2000)
  log('state день:', JSON.stringify(await state()))
  const where = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player.pos
    return { x: p.x, y: p.y, z: p.z, towns: g.world.towns.map(t => ({ n: t.name, x: t.x, z: t.z })) }
  })
  log('игрок:', JSON.stringify(where))
  // линейка: 4 вида пихт + нарядная ёлка в 16 м перед игроком
  const yaw = 0.6
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  const px = where.x + fx * 16, pz = where.z + fz * 16
  const gy = await page.evaluate(([x, z]) => window.__terr ? window.__terr(x, z) : window.__gameRef.current.player.pos.y, [px, pz])
  const res = await page.evaluate(([keys, x, z, yaw, y]) => window.__probe.lineup(keys, x, z, yaw, y, 5.5), [['fir_large', 'fir_large2', 'fir_mid', 'fir_small', 'xmas_tree'], px, pz, yaw, gy])
  log('линейка посажена:', JSON.stringify(res), 'земля y=', gy)
  await page.evaluate(([yaw]) => { const g = window.__gameRef.current; g.player.yaw = yaw; g.player.pitch = 0.12 }, [yaw])
  await freezeCam(30)
  await shot('fir_lineup_day')
  const res2 = await page.evaluate(([keys, x, z, yaw, y]) => window.__probe.lineup(keys, x, z, yaw, y, 3.2), [['fir_small', 'fir_mid', 'fir_large2', 'fir_large'], px, pz, yaw, gy])
  log('линейка №2:', JSON.stringify(res2))
  await freezeCam(10)
  await shot('fir_lineup_day_2')
}

fs.writeFileSync(path.join(OUT, 'console.log'), logs.join('\n'))
log('лог консоли:', logs.length, 'строк')
await browser.close()
