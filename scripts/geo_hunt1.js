// ============================================================
// ДЕФЕКТОВКА ГЕОМЕТРИИ v39: фото обвинений игрока.
//  1) ТРРАССЫ: низкий ракурс вдоль полотна Р-10 (у АЗС),
//     серпантин карьера, Р-8 (крутые уклоны).
//  2) ЗДАНИЯ: город с застройкой на склоне, крупно двери.
//  3) ЦЕРКОВЬ (-30,-360) — все ракурсы.
//  4) КАНАТКА: точка встречи кабин (середина трассы).
// Камера: игрок телепортом + yaw/pitch (game.ts читает
// player.viewYaw/viewPitch в YXZ).
// Запуск: node scripts/geo_hunt1.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/geohunt'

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

/** поставить камеру: x,y,z (мир), yaw (рад, 0=север/-Z), pitch (рад, +вверх) */
const setCam = page => (x, y, z, yaw, pitch) => page.evaluate(
  ([x, y, z, yaw, pitch]) => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(x, y, z); pl.vel.set(0, 0, 0)
    pl.state = 'ground'; pl.grounded = true
    pl.yaw = yaw; pl.pitch = pitch; pl.freeYaw = 0
    g.update()
  }, [x, y, z, yaw, pitch])

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  await setup(page)
  await sleep(600)
  const cam = setCam(page)
  const snap = async n => { await sleep(1400); await page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88 }); console.log('снимок: ' + n) }

  // ---- 1. ТРРАССЫ ----
  // Р-10 у АЗС (465,172): стоим на обочине, смотрим вдоль дороги на восток
  await cam(448, 14, 168, -Math.PI / 2 + 0.2, -0.02); await snap('01_road_r10_azs')
  await cam(448, 14, 168, Math.PI / 2 + 0.15, -0.02); await snap('02_road_r10_azs_back')
  // серпантин карьера: сверху на спираль
  await cam(150, 30, 60, 2.2, -0.45); await snap('03_road_spiral')
  // Р-8 — крутая дорога (Приморск?): найдём в живую — общий вид трасс издалека
  await cam(0, 60, 0, 0.8, -0.7); await snap('04_roads_overview')

  // ---- 2. ЗДАНИЯ ----
  // Каменка — береговая деревня; снимем вдоль улицы и крупно фасад с дверью
  await cam(-620, 22, -80, -0.6, -0.15); await snap('05_town_kamenka')
  await cam(-610, 20, -60, 1.2, -0.1); await snap('06_town_kamenka2')
  // Дубки/Заречье — крупные города
  await cam(60, 25, 60, 2.4, -0.35); await snap('07_town_center')

  // ---- 3. ЦЕРКОВЬ (-30,-360) ----
  await cam(-30, 24, -300, Math.PI, -0.25); await snap('08_church_front')
  await cam(-60, 26, -360, Math.PI / 2, -0.2); await snap('09_church_side')
  await cam(-30, 40, -320, Math.PI + 0.3, -0.6); await snap('10_church_top')

  // ---- 4. КАНАТКА: точка встречи кабин на середине трассы ----
  // A(105,245) B(-105,-385): середина (0,-70); камера рядом со встречей
  await cam(20, 45, -40, -2.3, -0.35); await snap('11_cablecar_meet')
  await sleep(3000)
  await cam(20, 45, -40, -2.3, -0.35); await snap('12_cablecar_meet2')
  // кабинки на станции (нижняя)
  await cam(95, 16, 240, -2.0, -0.15); await snap('13_cablecar_station')

  console.log('ошибок страницы:', errors.length, errors.slice(0, 5))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
