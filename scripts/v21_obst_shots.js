// Обзор «препятствия» на мосту у d≈146: вид назад с d=152 и сверху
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
  const yawBack = Math.atan2(ux, uz) // к Каменке
  const shots = [
    { name: 'v21_obst_from_152_back', d: 152, y: 9.4, yaw: yawBack, pitch: -0.25 },
    { name: 'v21_obst_topdown', d: 149, y: 9.4, yaw: yawBack, pitch: -1.25 },
    { name: 'v21_obst_from_160_back', d: 160, y: 9.4, yaw: yawBack, pitch: -0.35 },
  ]
  for (const s of shots) {
    await page.evaluate(p => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.takeDamage = () => 0; pl.zoneDamage = () => {}
      pl.pos.set(p.x, p.y, p.z)
      pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
      pl.yaw = p.yaw; pl.pitch = p.pitch
    }, { x: A.x + ux * s.d, y: s.y, z: A.z + uz * s.d, yaw: s.yaw, pitch: s.pitch })
    await sleep(900)
    await page.screenshot({ path: `/home/z/my-project/download/${s.name}.jpg`, type: 'jpeg', quality: 85 })
    console.log('снимок:', s.name)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
