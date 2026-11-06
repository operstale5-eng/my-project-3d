// ============================================================
// v44_target.js — прицельные пересъёмы подозрительных мест
// по результатам VLM-дефектовки облёта. Запуск:
// node scripts/v44_target.js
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

  const snap = async n => {
    await sleep(850)
    await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 92 })
    console.log('снимок: ' + n)
  }
  // камера на высоте H над рельефом, взгляд на цель (цель тоже по рельефу + dy)
  const shot = async (n, x, z, H, tx, tz, dy = 2) => {
    const h = (await terrainH(x, z)) + H
    const th = await terrainH(tx, tz)
    await look(x, h, z, tx, th + dy, tz)
    await snap(n)
  }

  // 1. ВЕТРОПАРК: ряд турбин вдоль (с юга, низко) + флагман
  await shot('w_wind_row', 40, -640, 3, 40, -470, 25)
  await shot('w_wind_t3', 40, -610, 2, W3x(), W3z(), 20)
  function W3x() { return 40 } // заглушка (не используется)
  function W3z() { return -560 }

  // 2. КПП Р-3 у базы: восточные ворота (155,-155) и южные (45,-45)
  await shot('w_r3_gate_e', 130, -155, 6, 170, -155, 3)
  await shot('w_r3_gate_s', 45, -18, 6, 45, -55, 3)

  // 3. ЛУГОВОЕ: «жёлтый параллелограмм» — общий вид + запад (Р-15)
  await shot('w_lug_over', -125, -105, 40, -180, -160, 2)
  await shot('w_lug_west', -150, -140, 6, -400, -175, 4)

  // 4. МАЯК: пирс (док на запад) + дорога (на восток)
  await shot('w_mayak_pier', -740, -135, 8, -810, -135, 3)
  await shot('w_mayak_road', -760, -135, 6, -600, -150, 6)

  // 5. КАМЕНКА: мост через пролив (с юга на север)
  await shot('w_kamenka_br', -292, 390, 10, -292, 250, 12)

  // 6. АЭРОДРОМ: «утопленный дом» СЗ от центра
  await shot('w_aero_house', 560, -80, 25, 505, -130, 6)
  await shot('w_aero_house2', 520, -100, 4, 480, -140, 4)

  // 7. ПОРТ: «наклонённое здание» юг города
  await shot('w_port_build', 540, 100, 30, 505, 155, 6)
  await shot('w_port_build2', 520, 140, 4, 500, 170, 4)

  // 8. САНАТОРИЙ: дача «Западная» + серпантин Р-18
  await shot('w_san_dacha', 145, 178, 30, 105, 155, 6)
  await shot('w_san_serpen', 160, 205, 5, 60, 240, 14)

  // 9. ПРИМОРСК: «дом на перекрёстке» + дом на склоне
  await shot('w_prim_house', -430, -380, 30, -400, -340, 5)
  await shot('w_prim_house2', -420, -360, 4, -460, -330, 4)

  // 10. ОБСЕРВАТОРИЯ: купол и ЛЭП (в сторону ветропарка)
  await shot('w_obs_dome', -150, -420, 25, -150, -420, 10)
  await shot('w_obs_wires', -160, -400, 8, -60, -530, 18)

  // 11. ПИЛОРАМА: «дорога обрывается в траве»
  await shot('w_saw_roadend', -380, 120, 30, -350, 80, 4)

  // 12. РАЗЪЕЗД: «обрывок дороги в траве»
  await shot('w_rz_stub', -60, 430, 30, -95, 390, 4)

  // 13. ТЮРЬМА: стена/дорога + «тёмный провал»
  await shot('w_prison_wall', -60, 620, 30, -60, 570, 5)
  await shot('w_prison_gate', -60, 660, 4, -60, 620, 6)

  // 14. КАРЬЕР: «парящая тёмная палка» — общий вид с юга
  await shot('w_quarry_pole', -455, -75, 70, -455, -75, 10)

  // 15. ЦЕНТРАЛЬНЫЙ: ЛЭП через дома
  await shot('w_cent_pylons', 0, 0, 35, -60, 60, 6)

  // 16. ДУБКИ: дома у асфальта
  await shot('w_dubki_house', 430, -430, 30, 400, -390, 5)

  // 17. БАЗА «ЩИТ»: дом на внутренней дороге (западная стена)
  await shot('w_base_house', 60, -140, 45, -20, -140, 5)

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
