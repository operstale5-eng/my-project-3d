// v53_audit_phys.js — последствия физ-изменений:
// A. Т3 СПУСК живьём
// B. все статичные цилиндры <0.8 м (стали проходимыми) — список
// C. тонкие висячие боксы (стали мягкими) — список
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

  // ---- A. Т3 спуск ----
  const desc = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const cfg = { cx: 42, cz: -550, R: 2.65, a0: Math.PI / 2 + 0.35, DA: Math.PI * 2 * 1.5 / 44 }
    const arrival = (cfg.a0 + 43 * cfg.DA) % (Math.PI * 2)
    p.pos.set(cfg.cx + Math.cos(arrival) * cfg.R, 39.42, cfg.cz + Math.sin(arrival) * cfg.R)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true
    let curYaw = 0
    const ys = []
    for (let f = 0; f < 900; f++) {
      const curA = Math.atan2(p.pos.z - cfg.cz, p.pos.x - cfg.cx)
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
      if (f % 20 === 0) ys.push(+p.pos.y.toFixed(1))
      if (p.pos.y <= 13.05) { ys.push(+p.pos.y.toFixed(1)); break }
    }
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return { endY: +p.pos.y.toFixed(2), ys: ys.slice(0, 16) }
  })
  console.log('T3 DESCENT:', JSON.stringify(desc))

  // ---- B+C: скан мира по сетке (статичные рядом с игроком в 0) ----
  const scan = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    const lowCyl = []
    const thinHang = []
    const seen = new Set()
    // телепорт по сетке точек карты, собираем collidersNear
    for (let gx = -800; gx <= 800; gx += 50) {
      for (let gz = -800; gz <= 800; gz += 50) {
        p.pos.set(gx, 500, gz) // высоко — не важно
        const near = window.__cn(gx, gz)
        for (const c of near) {
          if (seen.has(c)) continue
          seen.add(c)
          if (c.kind === 'cylinder' && (c.y1 - c.y0) < 0.8 && !c.vehicle) {
            lowCyl.push({ cx: Math.round(c.cx), cz: Math.round(c.cz), h: +(c.y1 - c.y0).toFixed(2), r: c.r })
          }
          if (c.kind === 'box' && (c.y1 - c.y0) <= 0.25 && c.y0 > 1.0 && !c.vehicle && !c.stair) {
            thinHang.push({ cx: Math.round(c.cx), cz: Math.round(c.cz), y0: +c.y0.toFixed(1), h: +(c.y1 - c.y0).toFixed(2) })
          }
        }
      }
    }
    return { lowCylCount: lowCyl.length, lowCyl: lowCyl.slice(0, 14), thinHangCount: thinHang.length, thinHang: thinHang.slice(0, 14) }
  })
  console.log('LOW CYLINDERS (<0.8, теперь проходимы):', JSON.stringify(scan.lowCylCount), JSON.stringify(scan.lowCyl))
  console.log('THIN HANGING BOXES (теперь мягкие):', JSON.stringify(scan.thinHangCount), JSON.stringify(scan.thinHang))
  console.log('ERRORS:', errs.length ? errs.slice(0, 4) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
