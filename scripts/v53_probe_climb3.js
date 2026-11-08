// ============================================================
// v53_probe_climb3.js — микрофон подъёма СТРЕЛА: каждый кадр
// печатаем y/r/grounded/vel.y/floorH — найдём механизм скачков.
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
    g.player.takeDamage = () => 0
    g.player.onFallDamage = () => 0
  })

  const log = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const cfg = { cx: -253.979, cz: -285.497, gy: 26.5, R: 1.25, a0: -2.33, DA: Math.PI * 2 / 19 }
    const sx = cfg.cx + Math.cos(cfg.a0) * cfg.R
    const sz = cfg.cz + Math.sin(cfg.a0) * cfg.R
    p.pos.set(sx, cfg.gy + 0.02, sz)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true; p.keys['ShiftLeft'] = false
    let curYaw = 0
    const rows = []
    for (let f = 0; f < 260; f++) {
      const curA = Math.atan2(p.pos.z - cfg.cz, p.pos.x - cfg.cx)
      const targetA = curA + cfg.DA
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
      const preY = p.pos.y
      g.update()
      const r = Math.hypot(p.pos.x - cfg.cx, p.pos.z - cfg.cz)
      const fh = window.__fh(p.pos.x, p.pos.z, p.pos.y)
      if (f % 4 === 0) rows.push({
        f, x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2), y: +p.pos.y.toFixed(2), dy: +(p.pos.y - preY).toFixed(2),
        r: +r.toFixed(2), gr: p.grounded, vy: +p.vel.y.toFixed(2), fh: +fh.toFixed(2),
        yaw: +curYaw.toFixed(2),
      })
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return rows
  })
  for (const row of log) console.log(JSON.stringify(row))
  console.log('ERRORS:', errs.length ? errs.slice(0, 5) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
