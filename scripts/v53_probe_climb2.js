// ============================================================
// v53_probe_climb2.js — ЧЕЛОВЕЧЕСКИЙ подъём: движение строго
// по спирали (yaw по касательной к окружности винта, плавное
// доведение), godmode от ботов/зоны. Замер: чистый подъём
// без падений/застреваний на винтах СТРЕЛА и Т3.
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 300)))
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
    // godmode: боты/зона не мешают физике подъёма
    g.player.takeDamage = () => 0
    g.player.onFallDamage = () => 0
  })
  console.log('state:', await page.evaluate(() => window.__gameRef.current.player.state))

  const spiralClimb = cfg => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const out = { frames: [], falls: 0, maxFallDy: 0, maxR: 0, minR: 99 }
    // старт: чуть НИЖЕ первой ступени, на радиусе винта, лицом вперёд по спирали
    const sx = cfg.cx + Math.cos(cfg.a0) * cfg.R
    const sz = cfg.cz + Math.sin(cfg.a0) * cfg.R
    p.pos.set(sx, cfg.gy + 0.02, sz)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true; p.keys['ShiftLeft'] = false
    let curA = cfg.a0
    let lastY = p.pos.y
    let curYaw = 0
    for (let f = 0; f < cfg.frames; f++) {
      // цель = ТОЧКА на спирали на одну ступень вперёд (хорда
      // центростремительна — сама держит радиус винта)
      curA = Math.atan2(p.pos.z - cfg.cz, p.pos.x - cfg.cx)
      const targetA = curA + cfg.DA
      const tx = cfg.cx + Math.cos(targetA) * cfg.R
      const tz = cfg.cz + Math.sin(targetA) * cfg.R
      const dx = tx - p.pos.x, dz = tz - p.pos.z
      const L2 = Math.hypot(dx, dz) || 1
      const wantYaw = Math.atan2(-dx / L2, -dz / L2)  // forward=(-sin,-cos)
      // плавное доведение yaw (человек не дёргает головой)
      let dY = wantYaw - curYaw
      while (dY > Math.PI) dY -= Math.PI * 2
      while (dY < -Math.PI) dY += Math.PI * 2
      curYaw += Math.max(-0.55, Math.min(0.55, dY))
      p.yaw = curYaw
      g.update()
      const r = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
      out.maxR = Math.max(out.maxR, r); out.minR = Math.min(out.minR, r)
      const dy = p.pos.y - lastY
      if (dy < -0.8) { out.falls++; out.maxFallDy = Math.min(out.maxFallDy, dy) }
      lastY = p.pos.y
      if (f % 15 === 0) out.frames.push({ f, y: +p.pos.y.toFixed(2), r: +r.toFixed(2) })
      if (p.pos.y >= cfg.gy + cfg.topY - 0.06) { out.reached = f; break }
    }
    out.endY = +p.pos.y.toFixed(2)
    out.targetY = +(cfg.gy + cfg.topY).toFixed(2)
    out.hp = p.hp
    out.r = +Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz).toFixed(2)
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  }

  // ---------- A. «СТРЕЛА» (метео) ----------
  const TC = { x: -253.979, z: -285.497 }
  const gyT = 26.5
  const resA = await page.evaluate(spiralClimb, { cx: TC.x, cz: TC.z, gy: gyT, R: 1.25, a0: -2.33, DA: Math.PI * 2 / 19, topY: 6.0, frames: 500 })
  console.log('=== A. «СТРЕЛА» spiral ===')
  console.log(JSON.stringify(resA))

  // ---------- B. Турбина Т3 ----------
  const resB = await page.evaluate(spiralClimb, { cx: 42, cz: -550, gy: 13, R: 2.65, a0: Math.PI / 2 + 0.35, DA: Math.PI * 2 * 1.5 / 44, topY: 26.4, frames: 1200 })
  console.log('=== B. Т3 spiral ===')
  console.log(JSON.stringify(resB))

  console.log('ERRORS:', errs.length ? errs.slice(0, 6) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
