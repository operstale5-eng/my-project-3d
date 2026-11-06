// ============================================================
// v44_eye.js — наземные снимки на высоте глаз (viewmodel scale 0)
// по подозрительным точкам. Запуск: node scripts/v44_eye.js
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
      pl.viewModel.scale.set(0, 0, 0)   // v42-паттерн: кулаки не мешают VLM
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
  // наземный кадр: стоим в (x,z) на глазах, смотрим на (tx,tz)+dy
  const eye = async (n, x, z, tx, tz, dy = 2) => {
    const h = (await terrainH(x, z)) + 1.7
    const th = await terrainH(tx, tz)
    await look(x, h, z, tx, th + dy, tz)
    await snap(n)
  }

  // 1. МАЯК: пирс-док (запад) — стоим на плато маяка
  await eye('e_mayak_pier', -760, -135, -820, -140, 2)
  // 2. АЭРОДРОМ: «дом слипся с зелёным строением» СЗ
  await eye('e_aero_nw', 545, -60, 500, -125, 4)
  await eye('e_aero_nw2', 510, -95, 470, -140, 3)
  // 3. БАЗА: красный контейнер (запад base) — обходим
  await eye('e_base_w', 30, -140, -30, -140, 3)
  await eye('e_base_sw', -10, -110, -50, -170, 3)
  // 4. САНАТОРИЙ: дача/панели
  await eye('e_san_dacha', 130, 165, 100, 150, 4)
  // 5. ТЮРЬМА: белый дом у берега (запад-юг)
  await eye('e_prison_shore', -80, 600, -120, 560, 4)
  // 6. КАРЬЕР: «парящая палка» — западный борт
  await eye('e_quarry_w', -420, -40, -520, -90, 8)
  // 7. ОБСЕРВАТОРИЯ: купол близко (щель-створка?)
  await eye('e_obs_dome', -150, -405, -150, -420, 12)
  // 8. ДУБКИ: КПП у моста (восточная стена базы z≈-155)
  await eye('e_dubki_gate', 120, -155, 165, -155, 4)
  // 9. Р-4: низкий провод у (124,121)
  await eye('e_r4_wire', 100, 100, 150, 145, 6)
  // 10. ЛУГОВОЕ: жёлтое поле на дороге Р-12
  await eye('e_lug_field', -170, -140, -215, -115, 3)
  // 11. ПОРТ: «наклонённое здание» юг
  await eye('e_port_s', 530, 130, 495, 175, 4)
  // 12. ПРИМОРСК: дом у перекрёстка
  await eye('e_prim_c', -400, -350, -440, -390, 4)

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
