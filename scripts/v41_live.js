// ============================================================
// v41 «КАРТА» — ЖИВОЙ облёт дефектных зон по репорту игрока:
//  бухта (канатка/пирс/лодка/текстуры берега), здания на трассах,
//  трава над асфальтом (Р-4 спуск), хутора, карта (М)
// Запуск: node scripts/v41_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v41'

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
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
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
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await setup(page)
  await sleep(600)

  const cam = (x, y, z, yaw, pitch) => page.evaluate(
    ([x, y, z, yaw, pitch]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(x, y, z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.yaw = yaw; pl.pitch = pitch; pl.freeYaw = 0
      g.update()
    }, [x, y, z, yaw, pitch])
  const look = (cx, cy, cz, tx, ty, tz) => {
    const dx = tx - cx, dz = tz - cz
    const yaw = Math.atan2(-dx, -dz)
    const pitch = -Math.atan2(ty - cy, Math.hypot(dx, dz))
    return cam(cx, cy, cz, yaw, pitch)
  }
  const snap = async n => { await sleep(1700); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  // ---- БУХТА: канатка/пирс/лодка/текстуры ----
  await look(252, 2.2, 204, 214, 3, 195); await snap('01_boat_to_pier')
  await look(200, 2.5, 240, 160, 8, 210); await snap('02_shore_from_water')
  await look(85, 12, 262, 105, 10, 245); await snap('03_cable_station')
  await look(250, 45, 262, 228, 2, 198); await snap('04_pier_aerial')
  await look(185, 95, 300, 180, 5, 200); await snap('05_bay_aerial')

  // ---- ЗДАНИЯ НА ТРАССАХ ----
  await look(-18, 24, 24, -50, 22, 55); await snap('06_central_R1_house')
  await look(56, 24, 28, 30, 22, 45); await snap('07_central_R4_house')
  await look(-190, 17.5, -130, -217, 16, -112); await snap('08_lugovoe_R12')
  await look(500, 13.5, 45, 516, 12, 15); await snap('09_port_R9')
  await look(-178, 13.5, -575, -200, 12, -562); await snap('10_ruins_R19')
  await look(412, 16, -368, 391, 14, -385); await snap('13_dubki_R3')
  await look(-350, 11.5, -308, -374, 10, -327); await snap('15_primorsk_R2')
  await look(112, 27.5, -78, 89, 26, -95); await snap('16_baza_R3')
  await look(-364, 15, 22, -386, 14, 37); await snap('17_pilorama_R8')

  // ---- ТРАВА НАД АСФАЛЬТОМ: спуск Р-4 к Центральному ----
  await look(118, 16.5, 128, 80, 16, 88); await snap('11_R4_grass_cut')
  // и на Р-3 у базы
  await look(190, 15.5, -190, 155, 16, -160); await snap('12_R3_grass_cut')

  // ---- ХУТОРА (ищем «проваленный» дом) ----
  await look(-92, 10.5, -532, -110, 8, -549); await snap('14_hutor_burial')

  // ---- КАРТА ----
  await page.keyboard.press('m')
  await sleep(1200)
  await page.screenshot({ path: `${OUT}/18_map.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: 18_map')
  await page.keyboard.press('m')
  await sleep(400)

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
