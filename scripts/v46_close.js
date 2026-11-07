// ============================================================
// v46_close.js — НАЗЕМНЫЕ пересъёмы подозрений аудита v46
// (viewmodel scale 0 — «блоки внизу кадра» были руками игрока)
// Запуск: node scripts/v46_close.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v46c'
fs.rmSync(OUT, { recursive: true, force: true })
fs.mkdirSync(OUT, { recursive: true })

async function setup(page) {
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
  })
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)))
  await setup(page)
  await sleep(600)

  await page.evaluate(() => {
    window.__camWatch = null
    window.__camTimer = setInterval(() => {
      const w = window.__camWatch
      const g = window.__gameRef.current
      if (!w || !g) return
      const pl = g.player
      pl.pos.set(w.x, w.y, w.z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = w.yaw; pl.pitch = w.pitch
      pl.freeYaw = 0; pl.freePitch = 0
      pl.viewModel.scale.set(0, 0, 0) // v42-урок: руки внизу кадра
    }, 33)
  })

  const look = (cx, cy, cz, tx, ty, tz) => page.evaluate(
    ([cx, cy, cz, tx, ty, tz]) => {
      const dx = tx - cx, dz = tz - cz
      const pitch = Math.atan2(ty - cy, Math.hypot(dx, dz))
      const yaw = Math.atan2(-dx, -dz)
      window.__camWatch = { x: cx, y: cy, z: cz, yaw, pitch, hold: true }
      window.__gameRef.current.update()
    }, [cx, cy, cz, tx, ty, tz])

  const snap = async n => {
    await sleep(850)
    await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 })
    console.log('снимок: ' + n)
  }

  // R1: ЮЗ угол — «блоки над водой» (руины? берег?)
  await look(-480, 40, -480, -600, 0, -600); await snap('R1_sw_blocks')
  await look(-250, 30, -500, -250, 6, -560); await snap('R1b_ruins')
  // R2: мост к Руинам «через воду разорван»
  await look(-250, 25, -460, -250, 4, -620); await snap('R2_ruin_bridge')
  // R3: узкоколейка — «тёмная лента в воздухе»
  await look(-58, 8, 425, 0, 6, 380); await snap('R3_railway_ground')
  await look(30, 14, 350, -30, 7, 420); await snap('R3b_railway_mid')
  // R4: парк — «красный барьер поперёк дороги»
  await look(120, 14, 545, 120, 10, 495); await snap('R4_park_entry')
  await look(96, 12, 505, 140, 10, 490); await snap('R4b_park_road')
  // R5: порт — «разрыв дороги»
  await look(540, 16, 100, 540, 5, 130); await snap('R5_port_road')
  await look(500, 14, 120, 560, 5, 90); await snap('R5b_port_cross')
  // R6: ферма — «дорога растворяется»
  await look(40, 14, 160, 0, 12, 190); await snap('R6_farm_road')
  await look(-10, 12, 200, 40, 12, 170); await snap('R6b_farm_dirt')
  // R7: Каменка — «наклонённый дом»
  await look(-520, 12, 455, -520, 8, 500); await snap('R7_kamenka')
  await look(-545, 10, 470, -500, 8, 495); await snap('R7b_kamenka2')
  // R8: юг моря — «сетчатая белая текстура на воде» (z=640)
  await look(0, 60, 560, -120, 0, 680); await snap('R8_sea_net')
  await look(-60, 30, 640, -60, 2, 720); await snap('R8b_prison_sea')
  // R9: санаторий — «мост заканчивается в воздухе»
  await look(145, 12, 165, 145, 3, 210); await snap('R9_sanat_pier')
  // R10: Центральный — «столб ЛЭП наклонён»
  await look(0, 16, 40, 30, 10, -20); await snap('R10_lep_pole')

  console.log('page errors: ' + errors.length)
  for (const e of errors) console.log('ERR: ' + e)
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
