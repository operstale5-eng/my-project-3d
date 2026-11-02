// Полный проход по мосту пешком (плавность) + джип через мост
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  // --- ПЕШКОМ через весь мост ---
  const walk = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    g.debugSkipRender = true
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    pl.pos.set(A.x + ux * 60, 9, A.z + uz * 60)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.atan2(-ux, -uz); pl.pitch = 0
    pl.keys['KeyW'] = true
    const prof = []
    for (let i = 0; i < 190; i++) {
      await new Promise(r => setTimeout(r, 200))
      const d = (pl.pos.x + 520) * ux + (pl.pos.z - 480) * uz
      prof.push([+d.toFixed(1), +pl.pos.y.toFixed(3), pl.grounded ? 1 : 0])
    }
    pl.keys = {}
    g.debugSkipRender = false
    return prof
  })
  console.log('=== ХОДЬБА ЧЕРЕЗ МОСТ (0.2 с ≈ 1.1 м) ===')
  let prev = null, jumps = 0, maxJ = 0
  for (const [d, y, gr] of walk) {
    if (prev !== null) {
      const j = y - prev[1]
      if (Math.abs(j) > 0.3 && Math.abs(d - prev[0]) < 2.5) { jumps++; maxJ = Math.max(maxJ, Math.abs(j)) }
    }
    prev = [d, y]
  }
  for (let i = 0; i < walk.length; i += 5) console.log(`d=${walk[i][0]} y=${walk[i][1]} gr=${walk[i][2]}`)
  console.log(`скачков Y>0.3: ${jumps} (макс ${maxJ.toFixed(2)})`)

  // --- ДЖИП через мост ---
  const drive = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    g.debugSkipRender = true
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed)
    if (!veh) return { err: 'нет джипа' }
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    veh.pos.set(A.x + ux * 60, 8.5, A.z + uz * 60)
    veh.yaw = Math.atan2(ux, uz)
    veh.speed = 11
    veh.hp = 100
    const prof = []
    for (let i = 0; i < 120; i++) {
      await new Promise(r => setTimeout(r, 200))
      const d = (veh.pos.x + 520) * ux + (veh.pos.z - 480) * uz
      prof.push([+d.toFixed(1), +veh.pos.y.toFixed(3), +veh.speed.toFixed(1)])
      if (d > 500) break
    }
    g.debugSkipRender = false
    return { prof }
  })
  if (drive.err) console.log(drive.err)
  else {
    console.log('=== ДЖИП ЧЕРЕЗ МОСТ ===')
    let pj = 0
    for (let i = 1; i < drive.prof.length; i++) {
      const dy = Math.abs(drive.prof[i][1] - drive.prof[i - 1][1])
      const dd = Math.abs(drive.prof[i][0] - drive.prof[i - 1][0])
      if (dy > 0.4 && dd < 3) pj++
    }
    for (let i = 0; i < drive.prof.length; i += 4) console.log(`d=${drive.prof[i][0]} y=${drive.prof[i][1]} v=${drive.prof[i][2]}`)
    console.log(`скачков Y>0.4: ${pj}`)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
