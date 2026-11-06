// ============================================================
// v44 (продолжение): остальные локации + карта.
// Запуск: node scripts/v44_rest.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v44'

async function main() {
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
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
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.matchTime = 60
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch
      const g2 = window.__gameRef.current
      if (!w || !g2) return
      const pl = g2.player
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch
      pl.freeYaw = 0; pl.freePitch = 0
      pl.viewModel.visible = false
      g2.player.driving = null
    }, 33)
  })
  await sleep(600)

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])

  const terrainH = (x, z) => page.evaluate(([x, z]) => window.__terr(x, z), [x, z])

  const towns = await page.evaluate(() =>
    window.__gameRef.current.world.towns.map(t => ({ name: t.name, x: t.x, z: t.z })))
  for (const t of towns) {
    const nm = 't_' + t.name.replace(/[^A-ZА-Я0-9]+/gi, '_').slice(0, 22)
    if (fs.existsSync(`${OUT}/${nm}.jpg`)) continue
    const ox = t.x + 55, oz = t.z + 55
    const h = (await terrainH(ox, oz)) + 80
    const th = await terrainH(t.x, t.z)
    await look(ox, h, oz, t.x, th + 4, t.z)
    await sleep(900)
    await page.screenshot({ path: `${OUT}/${nm}.jpg`, type: 'jpeg', quality: 85 })
    console.log('снимок: ' + nm)
  }

  await page.keyboard.press('m')
  await sleep(1200)
  await page.screenshot({ path: `${OUT}/map.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: map')

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
