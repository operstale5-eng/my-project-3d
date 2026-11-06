// ============================================================
// v41 «УЛИЦЫ» — контрольный облёт ПОСЛЕ фиксов:
//  бухта (пляж-апарель/пирс/лодка), чистые трассы в Луговом/
//  Порту/Руинах/Центральном, ровные хутора, провода ЛЭП над
//  холмом, карта
// Запуск: node scripts/v41_live3.js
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

  // ---- БУХТА: пляж-апарель + пирс + лодка (те же ракурсы, что ДО) ----
  await look(252, 2.2, 204, 214, 2.5, 195); await snap('41_boat_to_pier')
  await look(230, 2.5, 178, 240, 2.0, 193); await snap('41_pier_side')
  await look(168, 10, 220, 182, 2, 198); await snap('41_bridge_shore')

  // ---- чистые трассы (были дома на асфальте) ----
  await look(-201, 17.5, -133, -218, 15, -111); await snap('41_lugovoe_R12_clean')
  await look(523, 14, 42, 516, 12, 15); await snap('41_port_R9_clean')
  await look(-168, 13.5, -562, -202, 11, -562); await snap('41_ruins_R19_clean')
  await look(-30, 26, 30, -90, 21, 80); await snap('41_central_R1_clean')

  // ---- хутор на ровном пятне (−47,247, h=12.34) ----
  await look(-62, 14.5, 232, -47, 12.3, 247); await snap('41_hutor_flat')
  // и западный хутор на холме (−399,−194, h=12.18)
  await look(-385, 15, -180, -400, 12, -196); await snap('41_hutor_hill')

  // ---- Р-4: спуск с выемкой — трава и провода ----
  await look(118, 17, 128, 80, 14, 87); await snap('41_R4_desc_road')
  await look(140, 18, 110, 120, 16, 130); await snap('41_R4_wires_hill')

  // ---- карта ----
  await page.keyboard.press('m')
  await sleep(1200)
  await page.screenshot({ path: `${OUT}/41_map.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: 41_map')
  await page.keyboard.press('m')
  await sleep(300)

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
