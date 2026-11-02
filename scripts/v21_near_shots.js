// Точечные скриншоты входа на мост со стороны Каменки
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
  // ось Р-1
  const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
  const len = Math.hypot(B.x - A.x, B.z - A.z)
  const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
  const at = d => ({ x: A.x + ux * d, z: A.z + uz * d })
  // yaw для взгляда в сторону увеличения d (к Центральному):
  // forward = (-sin yaw, -cos yaw) = (ux, uz) => yaw = atan2(-ux, -uz)
  const yawFwd = Math.atan2(-ux, -uz)
  const yawBack = Math.atan2(ux, uz)

  const shots = [
    // на пандусе (d=100), взгляд НАЗАД к Каменке: виден спуск 8->6.8 и город
    { name: 'v21_near_ramp_look_back', d: 100, y: 7.2, yaw: yawBack, pitch: -0.18 },
    // на съезде с города (d=70), взгляд ВПЕРЁД на мост: виден вход+пандус+палуба
    { name: 'v21_approach_look_fwd', d: 70, y: 8.4, yaw: yawFwd, pitch: -0.10 },
    // на палубе сразу после пандуса (d=125), взгляд назад
    { name: 'v21_deck_edge_look_back', d: 125, y: 7.3, yaw: yawBack, pitch: -0.25 },
    // вид сверху вниз на палубу у пандуса (швы плит)
    { name: 'v21_deck_seams_topdown', d: 125, y: 7.3, yaw: yawBack, pitch: -1.2 },
  ]
  for (const s of shots) {
    const p = at(s.d)
    await page.evaluate(shot => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.takeDamage = () => 0; pl.zoneDamage = () => {}
      pl.pos.set(shot.x, shot.y, shot.z)
      pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
      pl.yaw = shot.yaw; pl.pitch = shot.pitch
      pl.crouched = false; pl.prone = false
    }, { ...p, yaw: s.yaw, pitch: s.pitch, y: s.y })
    await sleep(1000)
    await page.screenshot({ path: `/home/z/my-project/download/${s.name}.jpg`, type: 'jpeg', quality: 80 })
    console.log('снимок:', s.name)
  }
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
