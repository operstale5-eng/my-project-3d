// Боковой низкий ракурс входа на мост (виадук) + профиль ходьбы
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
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
  const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
  const len = Math.hypot(B.x - A.x, B.z - A.z)
  const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
  const px = -uz, pz = ux

  // 1) профиль пола по оси (телепорт со snap-up)
  const prof = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    g.debugSkipRender = true
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    const out = []
    for (let d = 60; d <= 200; d += 1) {
      pl.pos.set(A.x + ux * d, -0.5, A.z + uz * d)
      pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}
      await new Promise(r => setTimeout(r, 55))
      out.push([d, +pl.pos.y.toFixed(3)])
    }
    g.debugSkipRender = false
    return out
  })
  console.log('=== ПРОФИЛЬ ВЪЕЗДА (d=60..200) ===')
  let prev = null
  for (const [d, y] of prof) {
    const j = prev !== null ? y - prev : 0
    if (d % 2 === 0 || Math.abs(j) > 0.25) console.log(`d=${d} y=${y}${Math.abs(j) > 0.25 ? ' << СКАЧОК' : ''}`)
    prev = y
  }

  // 2) боковой ракурс: с земли в 35 м сбоку от въезда, высота глаз 1.7
  const dEntrance = 84
  const sidePos = { x: A.x + ux * dEntrance - px * 32, z: A.z + uz * dEntrance - pz * 32 }
  // смотрим на точку въезда
  const tgt = { x: A.x + ux * (dEntrance + 18), z: A.z + uz * (dEntrance + 18) }
  const dx = tgt.x - sidePos.x, dz = tgt.z - sidePos.z
  const yaw = Math.atan2(-dx, -dz)
  await page.evaluate(p => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    pl.pos.set(p.x, p.y, p.z)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = p.yaw; pl.pitch = 0.02
  }, { x: sidePos.x, y: 8.2, z: sidePos.z, yaw })
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v21_viaduct_side.jpg', type: 'jpeg', quality: 82 })
  console.log('снимок: v21_viaduct_side.jpg')

  // 3) вид с палубы в пролёте вдоль моста (как v16_bridge_mid)
  const mid = { x: -315.0, z: 290.8 }
  await page.evaluate(p => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(p.x, 8.6, p.z)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    const dx = -183.1 - p.x, dz = 169.0 - p.z
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.06
  }, mid)
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v21_bridge_mid_new.jpg', type: 'jpeg', quality: 82 })
  console.log('снимок: v21_bridge_mid_new.jpg')
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
