// blocker5 — скан в точке стопора y=31.3
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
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
  })
  const out = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    // ПОСТАВИТЬ игрока в стопорную точку (r=2.83, y=31.3) на угле как в пробе
    const cx = -253.979, cz = -285.497
    // угол из данных: r=2.83, раньше точка была (-254.83,-282.71): угол atan2(2.79,-0.85)=1.867
    const ang = 1.867
    const X = cx + Math.cos(ang) * 2.83, Z = cz + Math.sin(ang) * 2.83
    p.pos.set(X, 31.3, Z)
    p.vel.set(0, 0, 0); p.grounded = true
    p.keys['KeyW'] = true
    // направление как у контроллера: к точке спирали впереди (угол+DA, R=1.25)
    const tx = cx + Math.cos(ang + 0.3306) * 1.25
    const tz = cz + Math.sin(ang + 0.3306) * 1.25
    p.yaw = Math.atan2(-(tx - X), -(tz - Z))
    const near = window.__cn(X, Z)
    const groundY = window.__gh(X, Z, 31.3)
    const R = 0.4, H = 1.8, feetY = 31.3
    const verdicts = []
    for (const c of near) {
      if (feetY + H < c.y0 || feetY > c.y1 - 0.05) continue
      if (c.kind === 'box') {
        const px = X - c.cx, pz = Z - c.cz
        const dx = px - Math.max(-c.hx, Math.min(c.hx, px))
        const dz = pz - Math.max(-c.hz, Math.min(c.hz, pz))
        const dist = Math.hypot(dx, dz)
        if (dist < R) {
          const thinCeil = c.y1 - c.y0 <= 0.25 && c.y0 > feetY + 1.05
          const stepUpMax = c.stair ? 1.25 : 0.8
          const exempt = !thinCeil && c.y1 <= feetY + stepUpMax && c.y1 > groundY
          verdicts.push({ kind: 'box', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), hx: +c.hx.toFixed(2), hz: +c.hz.toFixed(2), dist: +dist.toFixed(2), stair: !!c.stair, thinCeil, exempt, WALL: !exempt && !thinCeil })
        }
      } else {
        const dx = X - c.cx, dz = Z - c.cz
        const dist = Math.hypot(dx, dz)
        if (dist < c.r + R) {
          const cylExempt = c.y1 <= feetY + 0.8 && c.y1 > groundY
          verdicts.push({ kind: 'cyl', cx: +c.cx.toFixed(1), cz: +c.cz.toFixed(1), y0: +c.y0.toFixed(2), y1: +c.y1.toFixed(2), r: c.r, dist: +dist.toFixed(2), cylExempt, WALL: !cylExempt })
        }
      }
    }
    return { X: +X.toFixed(2), Z: +Z.toFixed(2), groundY: +groundY.toFixed(2), verdicts }
  })
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
