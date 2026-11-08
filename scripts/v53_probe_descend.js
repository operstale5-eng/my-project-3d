// v53_probe_descend.js — СПУСК по винтам + прямые маршы (тюрьма/вышка)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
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
    g.player.takeDamage = () => 0
    g.player.onFallDamage = () => 0
  })

  // ---- A. СПУСК со СТРЕЛЫ (палуба → земля) ----
  const resA = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const cfg = { cx: -253.979, cz: -285.497, gy: 26.5, R: 1.25, a0: -2.33, DA: Math.PI * 2 / 19, topY: 6.0 }
    // старт НА ПАЛУБЕ у прихода
    const arrival = (cfg.a0 + 18 * cfg.DA) % (Math.PI * 2)
    p.pos.set(cfg.cx + Math.cos(arrival) * 1.25, cfg.gy + 6.02, cfg.cz + Math.sin(arrival) * 1.25)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true
    let curYaw = 0
    const out = { frames: [], bigFalls: 0 }
    let lastY = p.pos.y
    for (let f = 0; f < 400; f++) {
      // спуск: цель — ступень НИЖЕ (угол назад по спирали)
      const curA = Math.atan2(p.pos.z - cfg.cz, p.pos.x - cfg.cx)
      const idx = Math.round((p.pos.y - cfg.gy) / 0.3)
      const targetA = curA - cfg.DA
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
      if (p.pos.y < lastY - 1.5) out.bigFalls++
      lastY = p.pos.y
      if (f % 15 === 0) out.frames.push({ f, y: +p.pos.y.toFixed(2) })
      if (p.pos.y <= cfg.gy + 0.1) { out.reached = f; break }
    }
    out.endY = +p.pos.y.toFixed(2)
    out.hp = p.hp
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  })
  console.log('=== СПУСК СТРЕЛА ===', JSON.stringify({ endY: resA.endY, reached: resA.reached, bigFalls: resA.bigFalls, hp: resA.hp, y: resA.frames.map(f => f.y).slice(0, 14) }))

  // ---- B. Тюремная вышка: прямой марш (тюрьма на карте где?) ----
  // PRISON из world: ищем по TOWNS_LAYOUT
  const prison = await page.evaluate(() => {
    const g = window.__gameRef.current
    // координаты тюрьмы из констант мира (недоступны напрямую) — берём из towns
    const t = g.world ? null : null
    return { x: null }
  })
  // используем известные константы PRISON (из world.ts): x=? — проверим по рендеру
  const resB = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    // PRISON.x/z неизвестны в рантайме — найдём вышку по коллайдерам?
    // Проще: TELEPORT к тюрьме по миникарте нельзя — используем
    // известные из world.ts константы: PRISON { x: ?, z: ? } — 
    // из файла: не экспортировано в window. Возьмём из TOWNS_LAYOUT через world
    const w = g.world
    // ищем город kind='prison'
    let px = null, pz = null
    for (const t of (w.towns || [])) {
      if (t.kind === 'prison') { px = t.x; pz = t.z; break }
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { px, pz, towns: !!(w && w.towns) }
  })
  console.log('prison town:', JSON.stringify(resB))
  console.log('ERRORS:', errs.length ? errs.slice(0, 4) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
