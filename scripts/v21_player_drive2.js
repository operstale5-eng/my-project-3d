// ФИНАЛЬНЫЙ тест: игрок за рулём через весь мост (корректный jump + защита от автоджампа)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  // ждём ИГРУ и фазу 'plane' (не только __gameRef!)
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => {
      const g = window.__gameRef ? window.__gameRef.current : null
      return !!g && g.phase === 'plane' && !!g.plane
    })
    if (ok) break
    await sleep(300)
  }
  // прыгаем и ПРОВЕРЯЕМ, что прыжок случился
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    const j = await page.evaluate(() => window.__gameRef.current.planeJumped)
    if (j) break
    await sleep(500)
  }
  if (!await page.evaluate(() => window.__gameRef.current.planeJumped)) {
    console.log('не удалось прыгнуть'); await browser.close(); return
  }
  // ждём НАСТОЯЩЕЙ посадки
  for (let i = 0; i < 200; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  const drive = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    if (!veh) return { err: 'нет джипа' }
    const A = { x: -520, z: 480 }, B = { x: 0, z: 0 }
    const len = Math.hypot(B.x - A.x, B.z - A.z)
    const ux = (B.x - A.x) / len, uz = (B.z - A.z) / len
    veh.pos.set(A.x + ux * 62, 8.5, A.z + uz * 62)
    veh.yaw = Math.atan2(ux, uz)
    veh.speed = 12; veh.hp = 100
    // телепортируем игрока к машине и сажаем за руль
    pl.pos.set(A.x + ux * 60, 8.3, A.z + uz * 60)
    g.vehicles.enter(veh, pl)
    pl.keys['KeyW'] = true
    const prof = []
    for (let i = 0; i < 300; i++) {
      await new Promise(r => setTimeout(r, 200))
      const d = (veh.pos.x + 520) * ux + (veh.pos.z - 480) * uz
      const p = (veh.pos.x + 520) * -uz + (veh.pos.z - 480) * ux
      prof.push([+d.toFixed(1), +veh.pos.y.toFixed(3), +veh.speed.toFixed(1), +p.toFixed(2), veh.hp, veh.occupied ? 1 : 0])
      if (d > 505) break
    }
    pl.keys['KeyW'] = false
    g.vehicles.exitPlayer(veh, pl)
    g.debugSkipRender = false
    return { prof }
  })
  if (drive.err) { console.log(drive.err); await browser.close(); return }
  console.log('=== ИГРОК ЗА РУЛЁМ ЧЕРЕЗ ВЕСЬ МОСТ ===')
  let pj = 0, maxPj = 0
  for (let i = 1; i < drive.prof.length; i++) {
    const dy = Math.abs(drive.prof[i][1] - drive.prof[i - 1][1])
    const dd = Math.abs(drive.prof[i][0] - drive.prof[i - 1][0])
    if (dy > 0.4 && dd < 3) { pj++; maxPj = Math.max(maxPj, dy) }
  }
  for (let i = 0; i < drive.prof.length; i += 7) {
    const q = drive.prof[i]
    console.log(`d=${q[0]} y=${q[1]} v=${q[2]} p=${q[3]} hp=${q[4]} occ=${q[5]}`)
  }
  const last = drive.prof[drive.prof.length - 1]
  console.log(`скачков Y>0.4: ${pj} (макс ${maxPj.toFixed(2)}); конец d=${last[0]} v=${last[2]} hp=${last[4]} — ${last[0] > 490 ? 'ПРОЕХАЛ ВЕСЬ МОСТ ✓' : 'НЕ ДОЕХАЛ ✗'}`)
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
