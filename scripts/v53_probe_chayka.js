// v53_probe_chayka.js — вышка «ЧАЙКА»: подъём по винту + прыжок в воду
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
  // подъём
  const climb = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    const cfg = { cx: -455, cz: -25.4, gy: 3.4, R: 1.25, a0: -Math.PI / 2 - 19 * (Math.PI * 2 / 20), DA: Math.PI * 2 / 20, topY: 6.0 }
    const sx = cfg.cx + Math.cos(cfg.a0) * cfg.R
    const sz = cfg.cz + Math.sin(cfg.a0) * cfg.R
    p.pos.set(sx, cfg.gy + 0.05, sz)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.keys['KeyW'] = true
    let curYaw = 0
    const out = { falls: 0 }
    let lastY = p.pos.y
    for (let f = 0; f < 500; f++) {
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
      g.update()
      if (p.pos.y < lastY - 1.5) out.falls++
      lastY = p.pos.y
      if (p.pos.y >= cfg.gy + cfg.topY - 0.06) { out.reached = f; break }
    }
    out.endY = +p.pos.y.toFixed(2)
    out.hp = p.hp
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  })
  console.log('CLIMB:', JSON.stringify(climb))
  // прыжок с трамплина: телепорт на палубу, шаг с края
  const jump = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    // палуба 9.4; трамплин центр z=-25.4-1.5-1.7=-28.6, конец z=-30.3
    p.pos.set(-455, 9.42, -29.6)
    p.vel.set(0, 0, 0); p.grounded = true
    p.driving = false; p.riding = false; p.manning = false
    p.prone = false; p.crouched = false; p.hp = 100
    p.yaw = Math.PI // лицом на север (-Z): forward=(-sin(pi),-cos(pi))=(0,1)? нет: (−sin, −cos) = (0, +1) — это ЮГ. Нужен -Z: yaw=0: forward=(-0,-1)=(0,-1) ✓ север
    p.yaw = 0
    p.keys['KeyW'] = true
    const out = {}
    for (let f = 0; f < 200; f++) {
      g.update()
      if (f === 0) out.startY = +p.pos.y.toFixed(2)
      if (p.pos.y < 8 && !out.leftDeck) { out.leftDeck = f; out.airY = +p.pos.y.toFixed(2) }
      if (f > 0 && (p.pos.y < 0.4 || p.state === 'dead')) { out.splash = f; out.endY = +p.pos.y.toFixed(2); out.endZ = +p.pos.z.toFixed(1); out.hp = p.hp; out.state = p.state; break }
    }
    out.terrAtEnd = window.__terr ? +window.__terr(-455, p.pos.z).toFixed(2) : null
    p.keys['KeyW'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
    return out
  })
  console.log('JUMP:', JSON.stringify(jump))
  console.log('ERRORS:', errs.length ? errs.slice(0, 4) : 'none')
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
