// v24 отладка: трассировка спуска самосвала и ходьбы по мосткам
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' })
    if (ok) break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
  })

  // ---- трассировка ходьбы по мосткам ----
  console.log('--- walk test ---')
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    pl.pos.set(-451, 3.4, -144); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = 0; pl.pitch = -0.05
    pl.keys['KeyW'] = true
  })
  for (let i = 0; i < 14; i++) {
    await sleep(1000)
    const p = await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      return { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z, yaw: pl.yaw, driving: pl.driving, state: pl.state, dirx: pl.lookDir().x, dirz: pl.lookDir().z }
    })
    console.log(`t=${i + 1}s pos=(${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)}) yaw=${p.yaw.toFixed(2)} driving=${p.driving} state=${p.state} dir=(${p.dirx.toFixed(2)},${p.dirz.toFixed(2)})`)
  }
  await page.evaluate(() => { window.__gameRef.current.player.keys['KeyW'] = false })

  // ---- трассировка спуска самосвала ----
  console.log('--- truck test ---')
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => v.kind === 'truck' && !v.destroyed)
    const pl = g.player
    pl.pos.set(v.pos.x + 1.5, v.pos.y, v.pos.z); pl.vel.set(0, 0, 0)
    pl.yaw = v.yaw; pl.pitch = 0
  })
  await sleep(600)
  await page.keyboard.press('KeyF')
  await sleep(600)
  const dr = await page.evaluate(() => window.__gameRef.current.player.driving)
  console.log('driving:', dr)
  const trace = await page.evaluate(() => new Promise(resolve => {
    const g = window.__gameRef.current
    const v = g.vehicles.vehicles.find(v => v.kind === 'truck' && v.occupied)
    if (!v) { resolve('not driving'); return }
    const Q = { x: -455, z: -75 }
    const wps = []
    for (let i = 0; i <= 18; i++) {
      const t = i / 18
      const phi = 0 + 2.8 * t
      const r = 108 + (68 - 108) * t
      wps.push({ x: Q.x + Math.cos(phi) * r, z: Q.z + Math.sin(phi) * r })
    }
    let wi = 0
    const log = []
    const t0 = performance.now()
    const timer = setInterval(() => {
      const wp = wps[Math.min(wi, wps.length - 1)]
      const dx = wp.x - v.pos.x, dz = wp.z - v.pos.z
      const dist = Math.hypot(dx, dz)
      if (dist < 8 && wi < wps.length - 1) wi++
      const want = Math.atan2(dx, dz)
      let d = want - v.yaw
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      v.yaw += Math.max(-0.05, Math.min(0.05, d))
      g.player.keys['KeyW'] = true
      log.push({ t: Math.round((performance.now() - t0) / 1000), wi, x: Math.round(v.pos.x), z: Math.round(v.pos.z), y: +v.pos.y.toFixed(1), sp: +v.speed.toFixed(1) })
      if ((wi >= wps.length - 1 && dist < 8) || performance.now() - t0 > 45000) {
        clearInterval(timer)
        g.player.keys['KeyW'] = false
        resolve(log)
      }
    }, 120)
  }))
  if (typeof trace === 'string') console.log(trace)
  else for (const e of trace) console.log(`t=${e.t}s wp=${e.wi} pos=(${e.x}, ${e.z}) y=${e.y} speed=${e.sp}`)

  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
