// v244_winter_probe.mjs — живой прогон «ЗИМЫ» v244 на статическом бандле
// (desktop-web): новогодние ёлки (герой + рощицы + украшения), снеговики
// у ёлок, сосульки на карнизах, скольжение машины; скрины + числа.
// Запуск: PROBE_Q=high node scripts/v244_winter_probe.mjs   (low|high|ultra)
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const PORT = +(process.env.PROBE_PORT || 8091)
const Q = process.env.PROBE_Q || 'high'
const OUT = process.env.PROBE_OUT || '/tmp/w244/probe_' + Q
const VW = +(process.env.PROBE_W || 640)
mkdirSync(OUT, { recursive: true })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/home/z/my-project/desktop-web'], { stdio: 'ignore' })
await sleep(1200)

const { chromium } = await import('/home/z/.npm-global/lib/node_modules/playwright/index.mjs')
const browser = await chromium.launch({
  env: { ...process.env, CHROME_LOG_FILE: OUT + '/chrome.log' },
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--js-flags=--max-old-space-size=420', '--renderer-process-limit=1',
    '--disable-features=BackForwardCache,TranslateUI,OptimizationHints', '--disable-dev-shm-usage', '--disable-audio-output',
    // v245: кит (37 GLB × parse) на SwiftShader в 4ГБ песочнице роняет
    // вкладку на ~2,6ГБ RSS — режем JS-кучу жёстче (420МБ) и гасим
    // фоновые таймеры браузера, чтобы рендерер не раздувался
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--memory-pressure-off'],
})
const page = await browser.newPage({ viewport: { width: VW, height: Math.round(VW * 9 / 16) } })
const errors = []
const shaderErrors = []
const consoleAll = []
page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 300)))
page.on('crash', () => { errors.push('PAGE CRASH'); log('!!! CRASH') })
page.on('console', m => {
  const t = m.text()
  consoleAll.push(t.slice(0, 220))
  if (consoleAll.length > 4000) consoleAll.shift()
  if (/Shader Error|WebGLProgram|FRAGMENT|VERTEX/.test(t) && /error|Error/i.test(t)) shaderErrors.push(t.slice(0, 500))
})
const clickBtn = async (name, timeout = 6000) => {
  const loc = page.getByRole('button', { name })
  try { await loc.first().click({ timeout }); return true } catch { return loc.first().dispatchEvent('click').then(() => true).catch(() => false) }
}
// ТЕСТ-ХАК зонда (как в v239): софт-рендер держит текстуры в ОЗУ — режем
// загрузку до 512 px; геометрия/шейдеры/логика настоящие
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
const shot = async name => { await page.screenshot({ path: `${OUT}/${name}.jpg`, quality: 72, type: 'jpeg' }); log('кадр', name) }
const ev = fn => page.evaluate(fn).catch(e => ({ err: String(e).slice(0, 200) }))
const report = {}

try {
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(3500)
  log('кнопка ЗИМЫ в меню:', await page.getByRole('button', { name: /ЗИМА · ЗАМЁРЗШИЙ ОСТРОВ/ }).count())
  const qName = Q === 'low' ? 'БЫСТРАЯ' : Q === 'ultra' ? 'УЛЬТРА' : 'ВЫСОКАЯ'
  log('графика ' + qName + ':', await clickBtn(new RegExp('^' + qName + '$'), 4000))
  log('клик ЗИМА:', await clickBtn(/ЗИМА · ЗАМЁРЗШИЙ ОСТРОВ/, 20000))
  let entered = false
  for (let i = 0; i < 60 && !entered; i++) {
    entered = await clickBtn(/ИГРАТЬ СЕЙЧАС|ВЫСАДКА/, 2000)
    if (!entered) await sleep(1000)
  }
  log('вход в матч:', entered)
  for (let i = 0; i < 120; i++) {
    const st = await ev(() => window.__gameRef?.current?.player?.state)
    if (st === 'ground') break
    await sleep(500)
  }
  // ждать кит с ёлками: строка [xmas] v244 ёлки в консоли
  let kit = null
  for (let i = 0; i < 240; i++) {
    const n = await ev(() => window.__gameRef.current?.xmasTrees?.length ?? 0)
    const done = consoleAll.some(t => /^\[xmas\] v244 ёлки/.test(t))
    if (n > 0 && done) { kit = { n, waited: i * 2 }; break }
    await sleep(2000)
  }
  log('кит с ёлками:', JSON.stringify(kit))
  report.xmasLog = consoleAll.filter(t => /^\[xmas\]|общих атласов|\[nature\] v217|atlas/.test(t)).slice(-8)
  log('лог ёлок:', JSON.stringify(report.xmasLog))
  report.trees = await ev(() => {
    const g = window.__gameRef.current
    const byKind = {}
    for (const t of g.xmasTrees) byKind[t.kind] = (byKind[t.kind] || 0) + 1
    const sp = g.player.pos
    return {
      byKind, total: g.xmasTrees.length,
      decor: g.xmasDecor?.stats?.(),
      nearest: g.xmasTrees.map(t => ({ kind: t.kind, x: +t.x.toFixed(1), y: +t.y.toFixed(1), z: +t.z.toFixed(1), h: +t.h.toFixed(1), d: +Math.hypot(t.x - sp.x, t.z - sp.z).toFixed(1) }))
        .sort((a, b) => a.d - b.d).slice(0, 6),
      spawn: [+sp.x.toFixed(1), +sp.y.toFixed(1), +sp.z.toFixed(1)], yaw: +g.player.yaw.toFixed(2),
      snowmen: g.snowmen?.snowmen?.map?.(s => [+s.group.position.x.toFixed(1), +s.group.position.z.toFixed(1)]) ?? null,
      quality: g.settings.quality, icicleHomes: g.icicles?.children?.reduce((s, c) => s + (c.count || 0), 0) ?? 0,
    }
  })
  log('ЁЛКИ:', JSON.stringify(report.trees))
  await sleep(5000)
  await shot('01_spawn')

  // --- ёлка-герой: встать в 8 м, смотреть на середину кроны ---
  const hero = await ev(() => {
    const g = window.__gameRef.current
    const sp = g.player.pos
    const t = g.xmasTrees.filter(t => t.kind === 'xmas_tree').sort((a, b) => Math.hypot(a.x - sp.x, a.z - sp.z) - Math.hypot(b.x - sp.x, b.z - sp.z))[0]
    if (!t) return null
    const d = 8.5, a = Math.PI * 0.72
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
    g.player.pos.set(x, t.y + 0.3, z); g.player.vel.set(0, 0, 0)
    g.player.yaw = Math.atan2(t.x - x, t.z - z)
    g.player.pitch = Math.atan2(t.h * 0.5 - 1.6, d)   // положительный — вверх
    return { x: t.x, y: t.y, z: t.z, h: t.h, px: x, pz: z, snowmenNear: (g.snowmen?.snowmen ?? []).filter(s => Math.hypot(s.group.position.x - t.x, s.group.position.z - t.z) < 14).length }
  })
  log('ЁЛКА-ГЕРОЙ:', JSON.stringify(hero))
  report.hero = hero
  await sleep(4000)
  await shot('02_hero_day')

  // --- рощица пихт: ближайшая группа (≥3 пихты в радиусе 14 м) ---
  const grove = await ev(() => {
    const g = window.__gameRef.current
    const firs = g.xmasTrees.filter(t => t.kind !== 'xmas_tree')
    let best = null
    for (const a of firs) {
      const near = firs.filter(b => Math.hypot(a.x - b.x, a.z - b.z) < 14)
      if (!best || near.length > best.near.length) best = { a, near }
    }
    if (!best) return null
    const cx = best.near.reduce((s, t) => s + t.x, 0) / best.near.length
    const cz = best.near.reduce((s, t) => s + t.z, 0) / best.near.length
    const d = 11, an = Math.PI * 1.2
    const x = cx + Math.cos(an) * d, z = cz + Math.sin(an) * d
    g.player.pos.set(x, best.a.y + 0.3, z); g.player.vel.set(0, 0, 0)
    g.player.yaw = Math.atan2(cx - x, cz - z); g.player.pitch = -0.12
    return { n: best.near.length, cx: +cx.toFixed(1), cz: +cz.toFixed(1), kinds: best.near.map(t => t.kind + ' ' + t.h.toFixed(1)) }
  })
  log('РОЩИЦА:', JSON.stringify(grove))
  report.grove = grove
  await sleep(4000)
  await shot('03_grove_day')

  // --- ночь: огоньки/ореолы/отсветы. Фаза дня p = (0.05 + matchTime/480)
  // % 1; подбираем p с максимальным nightK (по кадру на вариант) ---
  let bestNight = { p: 0, k: -1 }
  for (let i = 0; i < 10; i++) {
    const p = i / 10 + 0.05
    const k = await ev(p => {
      const g = window.__gameRef.current
      g.matchTime = (p - 0.05) * 480
      return new Promise(res => requestAnimationFrame(() => requestAnimationFrame(() => res(g._dayState.nightK))))
    }, p)
    const kk = typeof k === 'number' ? k : -1
    log('фаза', p.toFixed(2), 'nightK', kk)
    if (kk > bestNight.k) bestNight = { p, k: kk }
  }
  await ev(p => { window.__gameRef.current.matchTime = (p - 0.05) * 480 }, bestNight.p)
  log('НОЧЬ:', JSON.stringify(bestNight))
  report.night = bestNight
  await sleep(5000)
  await shot('04_grove_night')
  // снова к ёлке-герою
  if (hero) {
    await ev(h => {
      const g = window.__gameRef.current
      g.player.pos.set(h.px, h.y + 0.3, h.pz); g.player.vel.set(0, 0, 0)
      g.player.yaw = Math.atan2(h.x - h.px, h.z - h.pz); g.player.pitch = Math.atan2(h.h * 0.5 - 1.6, 8.5)
    }, hero)
    await sleep(5000)
    await shot('05_hero_night')
  }

  // --- сосульки: ближайший карниз к игроку (матрицы инстансов),
  // встаём в 7 м со стороны двора (не дома) и смотрим вверх ---
  const ic = await ev(() => {
    const g = window.__gameRef.current
    const grp = g.icicles
    if (!grp) return { err: 'нет группы сосулек' }
    const sp = g.player.pos
    const V = g.player.pos.constructor
    let best = null
    grp.updateMatrixWorld(true)
    for (const im of grp.children) {
      const a = im.instanceMatrix.array
      for (let i = 0; i < im.count; i++) {
        const w = im.localToWorld(new V(a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]))
        const d = Math.hypot(w.x - sp.x, w.z - sp.z)
        if (!best || d < best.d) best = { d, x: w.x, y: w.y, z: w.z }
      }
    }
    if (!best) return { err: 'инстансов нет', n: grp.children.length }
    // сторона двора: где НЕ «под крышей»
    let side = null
    for (let k = 0; k < 8 && !side; k++) {
      const an = k / 8 * Math.PI * 2
      const x = best.x + Math.cos(an) * 7, z = best.z + Math.sin(an) * 7
      if (!g.underRoof(x, -1e9, z) && Math.abs(g.world.meshHeight(x, z) - best.y) < 12) side = { an, x, z }
    }
    if (!side) return { err: 'нет свободной стороны', best }
    const y = g.world.meshHeight(side.x, side.z)
    g.player.pos.set(side.x, y + 0.3, side.z); g.player.vel.set(0, 0, 0)
    g.player.yaw = Math.atan2(best.x - side.x, best.z - side.z)
    g.player.pitch = Math.atan2(best.y - y - 1.6, 7) * 0.9
    return { icicles: grp.children.reduce((s, c) => s + c.count, 0), eave: [+best.x.toFixed(1), +best.y.toFixed(1), +best.z.toFixed(1)], stand: [+side.x.toFixed(1), +y.toFixed(1), +side.z.toFixed(1)] }
  })
  log('СОСУЛЬКИ:', JSON.stringify(ic))
  report.icicles = ic
  await sleep(4000)
  await shot('06_icicles')
  // вторая точка — ближе (4 м), видны сами сосульки
  await ev(() => {
    const g = window.__gameRef.current
    const p = g.player.pos
    const dx = Math.sin(g.player.yaw), dz = Math.cos(g.player.yaw)
    const x = p.x + dx * 3, z = p.z + dz * 3
    if (!g.underRoof(x, -1e9, z)) { g.player.pos.set(x, g.world.meshHeight(x, z) + 0.3, z); g.player.pitch += 0.12 }
  })
  await sleep(3000)
  await shot('07_icicles_close')

  // --- машина: скольжение ---
  const veh = await ev(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.nearest(g.player.pos, 900)
    if (!v) return null
    g.player.pos.set(v.pos.x + 2.5, v.pos.y + 1, v.pos.z)
    return { kind: v.kind, entered: g.vehicles.enter(v, g.player) }
  })
  log('МАШИНА:', JSON.stringify(veh))
  await page.keyboard.down('w'); await sleep(8000)
  const d1 = await ev(() => { const v = window.__gameRef.current.vehicles.current(); return v ? { speed: +v.speed.toFixed(1), yaw: +v.yaw.toFixed(2), slideYaw: +(v.slideYaw ?? 0).toFixed(3) } : null })
  await page.keyboard.up('w'); await page.keyboard.down('a'); await sleep(3500)
  const d2 = await ev(() => { const v = window.__gameRef.current.vehicles.current(); return v ? { speed: +v.speed.toFixed(1), yaw: +v.yaw.toFixed(2), slideYaw: +(v.slideYaw ?? 0).toFixed(3), throttle: +(v.throttleK ?? 0).toFixed(2) } : null })
  await shot('08_car_slide')
  await page.keyboard.up('a')
  log('РАЗГОН:', JSON.stringify(d1), 'ПОВОРОТ (без газа, руль):', JSON.stringify(d2))
  report.car = { veh, d1, d2 }

  log('ОШИБКИ СТРАНИЦЫ:', errors.length, errors.slice(0, 5))
  log('ОШИБКИ ШЕЙДЕРОВ:', shaderErrors.length, shaderErrors.slice(0, 3))
  report.errors = errors; report.shaderErrors = shaderErrors
  writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2))
} catch (e) {
  log('СБОЙ ЗОНДА:', String(e.stack || e).slice(0, 600))
  log('ОШИБКИ СТРАНИЦЫ:', errors.slice(0, 5))
  log('КОНСОЛЬ (хвост):', consoleAll.slice(-25).join('\n  '))
  writeFileSync(`${OUT}/report.json`, JSON.stringify({ ...report, fail: String(e), errors, shaderErrors }, null, 2))
} finally {
  await browser.close()
  server.kill()
}
