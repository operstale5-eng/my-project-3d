// v239_winter_probe.mjs — живой прогон режима «ЗИМА» на статическом
// бандле (desktop-web/:8090): кнопка меню → матч → физика/следы/лёд/
// машина → скрины; затем «Свободный мир» (регрессия: лето не тронуто).
// Запуск: node scripts/v239_winter_probe.mjs
import { spawn, execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const OUT = '/tmp/w239'
mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const server = spawn('python3', ['-m', 'http.server', '8090', '--directory', '/home/z/my-project/desktop-web'], { stdio: 'ignore' })
await sleep(1200)

const { chromium } = await import('/home/z/.npm-global/lib/node_modules/playwright/index.mjs').catch(async () => {
  const { createRequire } = await import('node:module')
  const req = createRequire(import.meta.url)
  return req('/home/z/.npm-global/lib/node_modules/playwright')
})
const browser = await chromium.launch({ env: { ...process.env, CHROME_LOG_FILE: OUT + '/chrome.log' }, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=640', '--enable-logging', '--renderer-process-limit=1', '--disable-features=BackForwardCache,TranslateUI,OptimizationHints', '--disable-dev-shm-usage', '--disable-audio-output'] })
const page = await browser.newPage({ viewport: { width: 480, height: 270 } })
const errors = []
const shaderErrors = []
const consoleTail = []
page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 300)))
page.on('crash', () => { errors.push('PAGE CRASH'); log('!!! CRASH ОТМЕЧЕН') })
// память хрома (RSS всех процессов) — раз в секунду, максимум в лог
let peakMB = 0
const memTimer = setInterval(() => {
  try {
    const out = execSync("ps -eo rss,comm | awk '/chrome|chromium/ {s+=$1} END {print int(s/1024)}'").toString().trim()
    const mb = +out || 0
    if (mb > peakMB) { peakMB = mb; if (mb % 256 < 40) log('память хрома:', mb, 'МБ') }
  } catch {}
}, 1000)
page.on('console', m => {
  const t = m.text()
  consoleTail.push(t.slice(0, 160))
  if (consoleTail.length > 25) consoleTail.shift()
  if (/Shader Error|WebGLProgram|FRAGMENT|VERTEX/.test(t) && /error|Error/i.test(t)) shaderErrors.push(t.slice(0, 500))
})
const clickBtn = async (name, timeout = 6000) => {
  const loc = page.getByRole('button', { name })
  try { await loc.first().click({ timeout }); return true } catch { return loc.first().dispatchEvent('click').then(() => true).catch(() => false) }
}
// ТЕСТ-ХАК (только зонд): софт-рендер держит все текстуры в ОЗУ — полные
// 2048² атласы не влезают в 4 ГБ песочницы (хром рос 0.8→3.3 ГБ и падал).
// Режем ЛЮБУЮ загрузку текстуры до 512 px на уровне WebGL: геометрия,
// шейдеры и логика — настоящие, меняется только резкость картинок.
await page.addInitScript(() => {
  const MAX = 512
  const P = WebGL2RenderingContext.prototype
  const orig = P.texImage2D
  P.texImage2D = function (target, level, internalformat, ...rest) {
    if (rest.length !== 3) return orig.call(this, target, level, internalformat, ...rest)
    const src = rest[2]
    if (src && typeof src === 'object' && src.width > MAX) {
      const k = MAX / src.width
      const cv = document.createElement('canvas')
      cv.width = Math.max(1, Math.round(src.width * k)); cv.height = Math.max(1, Math.round(src.height * k))
      cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height)
      return orig.call(this, target, level, internalformat, rest[0], rest[1], cv)
    }
    return orig.call(this, target, level, internalformat, ...rest)
  }
  // источник тоже режем при ДЕКОДЕ (createImageBitmap — путь GLTFLoader):
  // иначе декодированные 2048² битмапы (16 МБ каждый) копятся до сборки мусора
  const ob = window.createImageBitmap
  window.createImageBitmap = async function (...a) {
    const bmp = await ob.apply(this, a)
    try {
      if (bmp.width <= MAX) return bmp
      const cv = document.createElement('canvas')
      cv.width = MAX; cv.height = Math.max(1, Math.round(bmp.height * MAX / bmp.width))
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height)
      bmp.close()
      return await ob.call(window, cv)
    } catch (e) { return bmp }
  }
})
const shot = async name => { await page.screenshot({ path: `${OUT}/${name}.jpg`, quality: 70, type: 'jpeg' }); log('кадр', name) }

try {
  await page.goto('http://127.0.0.1:8090/', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(3500)
  const menuShot = await page.getByRole('button', { name: /ЗИМА · ЗАМЁРЗШИЙ ОСТРОВ/ }).count()
  log('кнопка ЗИМЫ в меню:', menuShot)
  await shot('00_menu')
  // графика «БЫСТРАЯ» (низкая) — под софт-рендер в 4 ГБ песочницы (на машине игрока — высокая)
  log('графика низкая:', await clickBtn(/^БЫСТРАЯ$/, 4000))
  const MODE = process.env.PROBE_MODE || 'winter'
  log('клик по режиму ' + MODE + ':', MODE === 'winter' ? await clickBtn(/ЗИМА · ЗАМЁРЗШИЙ ОСТРОВ/, 20000) : await clickBtn(/^▲ СВОБОДНЫЙ МИР$/, 20000))
  let entered = false
  for (let i = 0; i < 60 && !entered; i++) {
    entered = await clickBtn(/ИГРАТЬ СЕЙЧАС|ВЫСАДКА/, 2000)
    if (!entered) await sleep(1000)
  }
  log('вход в матч:', entered)
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null)
    if (st === 'ground') break
    await sleep(500)
  }
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const W = window
    // ближайшая морская точка (terrainHeight <= 0.15) от игрока
    let sea = null
    const px = g.player.pos.x, pz = g.player.pos.z
    outer: for (let r = 20; r < 900; r += 12) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
        const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r
        if (W.__terr(x, z) <= 0.15) { sea = { x, z, r, a }; break outer }
      }
    }
    const tm = g.world.terrainMesh.material
    return {
      winterMode: g.winterMode, freeMode: g.freeMode, phase: g.phase, state: g.player.state,
      pos: [g.player.pos.x.toFixed(1), g.player.pos.y.toFixed(2), g.player.pos.z.toFixed(1)],
      terrainSnow: (Array.isArray(tm) ? tm[0] : tm).customProgramCacheKey().includes('snow'),
      weather: { label: g.weather.label(), snowK: +g.weather.snowK.toFixed(2), rainK: g.weather.rainK, cloudK: +g.weather.cloudK.toFixed(2) },
      hud: g.hudState ? g.hudState() : null,
      sea,
    }
  }).catch(e => ({ err: String(e) }))
  log('СТАРТ:', JSON.stringify(info))
  await sleep(6000)   // снег на материалах (первый обход) + оседание кадра
  await shot('01_spawn')
  if (MODE !== 'winter') {
    log('ОШИБКИ СТРАНИЦЫ:', errors.length, errors.slice(0, 5))
    log('ОШИБКИ ШЕЙДЕРОВ:', shaderErrors.length, shaderErrors.slice(0, 3))
    throw new Error('__done_free__')
  }
  const hud = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { tracks: g.snowTracks?.stats?.(), hudText: document.body.innerText.match(/ЗИМА[^\n]*|-?\d+ °C/)?.[0] ?? null }
  }).catch(e => ({ err: String(e) }))
  log('HUD/следы:', JSON.stringify(hud))

  // --- пешком: следы ---
  const p0 = await page.evaluate(s => { const p = window.__gameRef.current.player.pos; window.__w0 = [p.x, p.z]; window.__sea = s; return [p.x, p.z] }, info.sea ?? null)
  await page.keyboard.down('w'); await sleep(9000); await page.keyboard.up('w')
  await sleep(800)
  const walk = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player.pos
    return { moved: +Math.hypot(p.x - window.__w0[0], p.z - window.__w0[1]).toFixed(2), tracks: g.snowTracks.stats(), snowSink: +g.player.snowSink.toFixed(3) }
  }).catch(e => ({ err: String(e) }))
  log('ПЕШКОМ:', JSON.stringify(walk))
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.pitch = -1.15; g.player.yaw += Math.PI })
  await sleep(2500)
  await shot('02_footprints')
  await page.evaluate(() => { window.__gameRef.current.player.pitch = 0 })

  // --- лёд: море и «ТИХОЕ» ---
  const ice = await page.evaluate(() => {
    const g = window.__gameRef.current
    const W = window
    const s = window.__sea
    const out = {}
    if (s) {
      out.sea = { x: +s.x.toFixed(1), z: +s.z.toFixed(1), iceTop: 'см. ground', water: W.__waterAt(s.x, s.z), ground: +W.__gh(s.x, s.z, 2).toFixed(3), terr: +W.__terr(s.x, s.z).toFixed(2) }
    }
    out.tihoe = { water: W.__waterAt(-104, 164), ground: +W.__gh(-104, 164, 9).toFixed(3), terr: +W.__terr(-104, 164).toFixed(2) }
    return out
  }).catch(e => ({ err: String(e) }))
  log('ЛЁД:', JSON.stringify(ice))
  if (info.sea) {
    await page.evaluate(s => {
      const g = window.__gameRef.current
      const x = s.x - Math.cos(s.a) * 30, z = s.z - Math.sin(s.a) * 30   // 30 м от кромки в сторону моря
      g.player.pos.set(x, 5, z); g.player.yaw = Math.atan2(-Math.cos(s.a), -Math.sin(s.a)); g.player.pitch = -0.25
    }, info.sea)
    await sleep(3500)
    const onIce = await page.evaluate(() => {
      const g = window.__gameRef.current
      const p = g.player.pos
      return { y: +p.y.toFixed(3), gh: +window.__gh(p.x, p.z, 2).toFixed(3), surf: g.player.stepSurface ? 'n/a' : 'n/a' }
    })
    log('НА ЛЬДУ МОРЯ:', JSON.stringify(onIce))
    await shot('03_sea_ice')
    // скольжение: размах и выбег
    await page.keyboard.down('w'); await sleep(4000); await page.keyboard.up('w')
    const sl = await page.evaluate(() => {
      const g = window.__gameRef.current
      return { slide: +Math.hypot(g.player.slideX, g.player.slideZ).toFixed(2) }
    })
    log('СКОЛЬЖЕНИЕ после отпускания (м/с):', sl.slide)
    await sleep(3000)
    const sl2 = await page.evaluate(() => +Math.hypot(window.__gameRef.current.player.slideX, window.__gameRef.current.player.slideZ).toFixed(2))
    log('СКОЛЬЖЕНИЕ через 3 с (м/с):', sl2)
  }
  // «ТИХОЕ»
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.pos.set(-70, 9, 164); g.player.yaw = Math.PI / 2; g.player.pitch = -0.35 })
  await sleep(3500)
  await shot('04_tihoe_ice')
  // водослив ГЭС
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.pos.set(-125, 6, 222); g.player.yaw = Math.PI; g.player.pitch = 0.25 })
  await sleep(3500)
  await shot('05_ges_frozen')

  // --- машина: сцепление, снос, колея ---
  const veh = await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.nearest(g.player.pos, 900)
    if (!v) return null
    g.player.pos.set(v.pos.x + 2.5, v.pos.y + 1, v.pos.z)
    const ok = g.vehicles.enter(v, g.player)
    const r0 = g.snowTracks.stats()
    return { kind: v.kind, entered: ok, speed: v.speed, maxSpeed: v.maxSpeed, ruts0: r0?.rut }
  }).catch(e => ({ err: String(e) }))
  log('МАШИНА:', JSON.stringify(veh))
  await page.keyboard.down('w'); await sleep(7000)
  const dr1 = await page.evaluate(() => { const v = window.__gameRef.current.vehicles.current(); return v ? { speed: +v.speed.toFixed(1), yaw: +v.yaw.toFixed(2), slideYaw: +(v.slideYaw ?? 0).toFixed(3) } : null })
  log('РАГОН 7 с:', JSON.stringify(dr1))
  await page.keyboard.down('a'); await sleep(4000)
  const dr2 = await page.evaluate(() => { const v = window.__gameRef.current.vehicles.current(); return v ? { speed: +v.speed.toFixed(1), yaw: +v.yaw.toFixed(2), slideYaw: +(v.slideYaw ?? 0).toFixed(3), tracks: window.__gameRef.current.snowTracks.stats() } : null })
  log('ПОВОРОТ 4 с:', JSON.stringify(dr2))
  await shot('06_car_turn')
  await page.keyboard.up('a'); await page.keyboard.up('w')
  await sleep(1500)
  const dr3 = await page.evaluate(() => { const g = window.__gameRef.current; const v = g.vehicles.current(); if (v) { g.vehicles.exitPlayer(v, g.player); g.player.pos.set(v.pos.x - 7, v.pos.y + 1.5, v.pos.z); g.player.yaw = Math.PI / 2; g.player.pitch = -0.5 } return g.snowTracks.stats() })
  log('ВЫШЕЛ, следы:', JSON.stringify(dr3))
  await sleep(3000)
  await shot('07_car_ruts')

  // --- регрессия: «Свободный мир» после зимы — лето как было ---
  await page.keyboard.press('Escape')
  await sleep(1200)
  if (!(await clickBtn('В МЕНЮ', 8000))) log('кнопка «В МЕНЮ» не найдена')
  await sleep(2000)
  log('клик по СВОБОДНЫЙ МИР:', await clickBtn(/^▲ СВОБОДНЫЙ МИР$/, 20000))
  for (let i = 0; i < 20; i++) { if (await clickBtn(/ИГРАТЬ СЕЙЧАС|ВЫСАДКА/, 2000)) break; await sleep(1000) }
  let free = null
  for (let i = 0; i < 120; i++) {
    free = await page.evaluate(() => {
      const g = window.__gameRef?.current
      if (!g || g.player?.state !== 'ground') return null
      const tm = g.world.terrainMesh.material
      return { winterMode: g.winterMode, freeMode: g.freeMode, terrainSnow: (Array.isArray(tm) ? tm[0] : tm).customProgramCacheKey().includes('snow'),
        seaWater: window.__sea ? window.__waterAt(window.__sea.x, window.__sea.z) : 'n/a', snowK: g.weather.snowK, label: g.weather.label(), tracks: !!g.snowTracks }
    }).catch(() => null)
    if (free) break
    await sleep(1000)
  }
  log('СВОБОДНЫЙ МИР (лето):', JSON.stringify(free))
  await sleep(4000)
  await shot('08_free_summer')

  log('ОШИБКИ СТРАНИЦЫ:', errors.length, errors.slice(0, 5))
  log('ОШИБКИ ШЕЙДЕРОВ:', shaderErrors.length, shaderErrors.slice(0, 3))
  log('ПИК ПАМЯТИ ХРОМА:', peakMB, 'МБ')
  writeFileSync(`${OUT}/report.json`, JSON.stringify({ info, hud, walk, ice, veh, dr1, dr2, dr3, errors, shaderErrors }, null, 2))
} catch (e) {
  log('СБОЙ ЗОНДА:', String(e.stack || e).slice(0, 600))
  log('ОШИБКИ СТРАНИЦЫ:', errors.slice(0, 5))
  log('КОНСОЛЬ (хвост):', consoleTail.join('\n  '))
  log('ПИК ПАМЯТИ ХРОМА:', peakMB, 'МБ')
} finally {
  await browser.close()
  server.kill()
}
