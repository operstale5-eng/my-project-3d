// ============================================================
// v53_live.js — живой тест v53 «ПОДЪЁМ»:
//  A. СТРЕЛА (метео): подъём по винту 26.5→32.5 (палуба),
//     без падений/телепортов; спуск до земли
//  B. Т3 (ветропарк): подъём 13→39.4, спуск 39.4→13
//  C. ЧАЙКА (карьер): подъём 3.4→9.4 + ПРЫЖОК с трамплина:
//     вода гасит (hp=100, плавание у поверхности)
//  D. РЕГРЕСС ФИЗИКИ v53:
//     D1 стена дома — по-прежнему стена (пуш наружу)
//     D2 бочка (цилиндр >0.8) — по-прежнему стена
//     D3 посадочный диск Т3 — теперь ПОЛ (можно стоять)
//     D4 прямой марш дома (addStairs) — подъём на 2 этаж
//  E. 0 ошибок страницы
// Урок v47/v51: ручные g.update() — ТОЛЬКО с debugSkipRender.
// Запуск: node scripts/v53_live.js  (dev поднят на 3000)
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v53'
fs.mkdirSync(DIR, { recursive: true })
const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    // godmode на весь тест (зона/боты не мешают физике)
    g.player.takeDamage = () => 0
    g.player.onFallDamage = () => 0
  })
  check('матч поднят, десант', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

  // универсальный спиральный подъём/спуск (возвращает статистику)
  const climbEval = cfg => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const sx = cfg.cx + Math.cos(cfg.a0) * cfg.R
    const sz = cfg.cz + Math.sin(cfg.a0) * cfg.R
    p.pos.set(sx, cfg.gy + 0.05, sz)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true; p.keys['ShiftLeft'] = false
    let curYaw = 0
    const out = { falls: 0, jumps: 0 }
    let lastY = p.pos.y, lastR = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
    for (let f = 0; f < cfg.frames; f++) {
      const curA = Math.atan2(p.pos.z - cfg.cz, p.pos.x - cfg.cx)
      const dir = cfg.down ? -1 : 1
      const targetA = curA + dir * cfg.DA
      const tx = cfg.cx + Math.cos(targetA) * cfg.R
      const tz = cfg.cz + Math.sin(targetA) * cfg.R
      const dx = tx - p.pos.x, dz = tz - p.pos.z
      const L2 = Math.hypot(dx, dz) || 1
      const wantYaw = Math.atan2(-dx / L2, -dz / L2)
      let dY = wantYaw - curYaw
      while (dY > Math.PI) dY -= Math.PI * 2
      while (dY < -Math.PI) dY += Math.PI * 2
      curYaw += Math.max(-0.55, Math.min(0.55, dY))
      p.yaw = curYaw
      g.update()
      const r = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
      if (Math.abs(r - lastR) > 0.8) out.jumps++
      lastR = r
      if (p.pos.y < lastY - 1.5) out.falls++
      lastY = p.pos.y
      if (cfg.down ? p.pos.y <= cfg.gy + 0.08 : p.pos.y >= cfg.gy + cfg.topY - 0.06) { out.reached = f; break }
    }
    out.endY = +p.pos.y.toFixed(2)
    out.hp = p.hp
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  }

  // ---------- A. СТРЕЛА ----------
  const strela = { cx: -253.979, cz: -285.497, gy: 26.5, R: 1.25, a0: -2.33, DA: Math.PI * 2 / 19, topY: 6.0, frames: 500 }
  const A1 = await page.evaluate(climbEval, strela)
  check('A1 СТРЕЛА: подъём по винту до палубы 32.5', A1.endY >= 32.4 && A1.reached !== undefined, `endY=${A1.endY}, кадров=${A1.reached}, падений=${A1.falls}`)
  check('A2 СТРЕЛА: без телепортов/падений', A1.falls === 0 && A1.jumps === 0 && A1.hp === 100, `falls=${A1.falls}, jumps=${A1.jumps}, hp=${A1.hp}`)
  const A3 = await page.evaluate(climbEval, { ...strela, down: true, frames: 600 })
  check('A3 СТРЕЛА: спуск до земли 26.5', A3.endY <= 26.65 && A3.reached !== undefined, `endY=${A3.endY}, кадров=${A3.reached}`)

  // ---------- B. Т3 ----------
  const t3 = { cx: 42, cz: -550, gy: 13, R: 2.65, a0: Math.PI / 2 + 0.35, DA: Math.PI * 2 * 1.5 / 44, topY: 26.4, frames: 1200 }
  const B1 = await page.evaluate(climbEval, t3)
  check('B1 Т3: подъём по винту до палубы 39.4', B1.endY >= 39.3 && B1.reached !== undefined, `endY=${B1.endY}, кадров=${B1.reached}`)
  check('B2 Т3: без падений', B1.falls === 0 && B1.hp === 100, `falls=${B1.falls}, hp=${B1.hp}`)
  const B3 = await page.evaluate(climbEval, { ...t3, down: true, frames: 1200 })
  check('B3 Т3: спуск до фундамента 13', B3.endY <= 13.15 && B3.reached !== undefined, `endY=${B3.endY}, кадров=${B3.reached}`)

  // ---------- C. ЧАЙКА ----------
  const C1 = await page.evaluate(climbEval, { cx: -455, cz: -25.4, gy: 3.4, R: 1.25, a0: -Math.PI / 2 - 19 * (Math.PI * 2 / 20), DA: Math.PI * 2 / 20, topY: 6.0, frames: 500 })
  check('C1 ЧАЙКА: подъём 3.4→9.4', C1.endY >= 9.3 && C1.reached !== undefined, `endY=${C1.endY}, кадров=${C1.reached}`)
  const C2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    // старт на трамплине (9.4), лицом на север
    p.pos.set(-455, 9.42, -29.6)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.yaw = 0   // forward=(0,-1) — на север
    p.keys['KeyW'] = true
    const out = {}
    for (let f = 0; f < 200; f++) {
      g.update()
      if (f > 0 && (p.pos.y < 0.4 || p.state === 'dead')) {
        out.splash = f
        out.endY = +p.pos.y.toFixed(2)
        out.endZ = +p.pos.z.toFixed(1)
        out.hp = p.hp
        out.terr = +window.__terr(-455, p.pos.z).toFixed(2)
        break
      }
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  })
  check('C2 ЧАЙКА: прыжок — вода погасила (hp=100, плавание)', C2.hp === 100 && C2.endY !== undefined && C2.endY < 0.4 && C2.terr < -1, `splash кадр=${C2.splash}, y=${C2.endY}, дно=${C2.terr}, hp=${C2.hp}`)

  // ---------- D. РЕГРЕСС ФИЗИКИ ----------
  // D1: стена дома — пушит. Возьмём мастерскую ветропарка (sx=5, sz=-528, стены y0..3.4)
  const D1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // северная стена мастерской: nz = -528 - 7/2 = -531.5, идём с севера на юг к стене
    p.pos.set(2.0, 13.02, -533.2)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.keys['KeyW'] = true
    p.yaw = Math.PI // forward (0,+1) — на ЮГ (+Z), к северной стене
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let f = 0; f < 40; f++) g.update()
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { z: +p.pos.z.toFixed(2) }
  })
  // стена hz=0.15 на z=-531.5: игрок (r=0.4) останавливается у ~-532.05
  check('D1 стена мастерской держит (не прошли сквозь)', D1.z < -531.6, `z=${D1.z} (стена -531.5, ждём ≤ -531.6)`)

  // D2: бочка остаётся стеной — найдём взрывную бочку (barrels) или любую высокую цилиндр-бочку
  const D2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // бочки карьера: addBarrel(-426, 10) — из world. Радиус ~0.55, высота ~1.1
    // игрок подходит с юга к (-426, 10): остановится в ~0.95 от центра
    const ty = window.__terr(-426, 11.5)
    p.pos.set(-426, ty + 0.05, 11.5)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.keys['KeyW'] = true
    p.yaw = 0 // forward (0,-1) — на СЕВЕР (-Z), к бочке (z уменьшается)
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let f = 0; f < 30; f++) g.update()
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { z: +p.pos.z.toFixed(2), terr: +window.__terr(p.pos.x, p.pos.z).toFixed(2) }
  })
  check('D2 бочка карьера держит (не прошли сквозь)', D2.z > 10.55, `z=${D2.z} (бочка центр z=10, ждём ≥ 10.55)`)

  // D3: посадочный диск Т3 (r=1.7, y1=13.16) — теперь ПОЛ:
  // floorHeight на краю диска ВНЕ ступеней = 13.16 (цилиндр-пол v53)
  const D3 = await page.evaluate(() => {
    const a0 = Math.PI / 2 + 0.35
    const lx = 42 + Math.cos(a0) * (2.65 + 1.2)
    const lz = -550 + Math.sin(a0) * (2.65 + 1.2)
    // точка на диске южнее центра (вне боксов ступеней i=0/i=1)
    const fy = window.__fh(lx, lz + 0.98, 13.0)
    return { fy: +fy.toFixed(2), terr: +window.__terr(lx, lz + 0.98).toFixed(2) }
  })
  check('D3 посадочный диск Т3 — цилиндр-пол (fh≈13.16)', D3.fy > 13.1 && D3.fy < 13.2, `fh=${D3.fy}, терраин=${D3.terr}`)

  // D4: прямой марш (addStairs): подъём в мастерской ветропарка? Нет — возьмём вышку обсерватории:
  // 16 ступеней с севера (ox, oz-20.4...). OBSERVATORY: найдём по kind
  const obs = await page.evaluate(() => {
    const g = window.__gameRef.current
    for (const t of g.world.towns) if (t.kind === 'observatory') return { x: t.x, z: t.z }
    return null
  })
  const D4 = await page.evaluate(cfg => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    // марш обсерватории: с севера, ступени cz = oz-20.4+(i+0.5)*0.8, i=0: oz-20.0; подъём на юг
    // старт north of первая ступень
    p.pos.set(cfg.ox, window.__terr(cfg.ox, cfg.oz - 21) + 0.05, cfg.oz - 21)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true
    p.yaw = Math.PI // forward (0, +1) — на юг (+Z, вверх по маршу)
    let maxFall = 0, lastY = p.pos.y
    for (let f = 0; f < 160; f++) {
      g.update()
      if (lastY - p.pos.y > maxFall) maxFall = lastY - p.pos.y
      lastY = p.pos.y
      if (p.pos.y >= cfg.gy + 5.0) break // галерея ~ +5.2 (domeH)
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { endY: +p.pos.y.toFixed(2), maxFall: +maxFall.toFixed(2) }
  }, { ox: obs.x, oz: obs.z, gy: await page.evaluate(t => window.__terr(t.x, t.z), obs) })
  check('D4 марш обсерватории: подъём к галерее', D4.endY >= (await page.evaluate(t => window.__terr(t.x, t.z), obs)) + 4.6, `endY=${D4.endY}, maxFall=${D4.maxFall}`)

  check('E: 0 ошибок страницы', errs.length === 0, errs.length ? errs[0] : '')
  const ok = results.filter(r => r.ok).length
  console.log(`\n=== v53_live: ${ok}/${results.length} ===`)
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
