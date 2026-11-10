// v66_shots.js — визуальный аудит v66 «ЭТАЖИ»: КОМНАТЫ НА ВСЕХ 30 ЭТАЖАХ:
//  1. room15   — комната секции A (15-й): перегородка + проём 1.1×2.1 +
//                перемычка, времянка-лампа, реквизит
//  2. hall15   — глубина этажа 15: 3 секции, чередование проёмов поперечных
//  3. stair15  — лестничная шахта: зигзаг маршей + площадки, лампа
//  4. studio16 — СТУДИЯ 16-го (снайперский зал B+C без поперечной)
//  5. top30    — 30-й этаж: военный лут + выход на крышу
//  6. crane    — кран-люлька на земле (цепи-калитки, борта, поручень)
//  7. crane_top— вид с клети у стрелы (89 м): крыша + остров
//  8. camp     — бытовой городок: вагоны ПРОРАБСКАЯ/СТОЛОВАЯ, штабель
//  9. shchit   — 1-й этаж «ЩИТОВАЯ ПРОРАБА»: сейф «ШИФР» + стол
// 10. map      — миникарта (регрессия подписи/пиктограммы)
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 210
    p.pos.set(478, 10.5, 428)
  })
  await sleep(2000)
  await page.evaluate(() => {
    const cv = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => cv, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })

  const look = async (name, px, py, pz, tx, ty, tz, pitch, wait = 2600) => {
    await page.evaluate(([px, py, pz, tx, ty, tz, pitch]) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = pitch
      g.debugSkipRender = false
    }, [px, py, pz, tx, ty, tz, pitch])
    await sleep(wait)
    await page.screenshot({ path: `download/v66/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // 1. Комната секции A, 15-й этаж (L=52.5): перегородка z=428.3 с проёмом 473.5
  await look('v66_room15', 474.8, 54.2, 425.6, 473.5, 53.6, 428.4, -0.06)
  // 2. Глубина этажа 15: взгляд по оси X через секции (проёмы поперечных)
  await look('v66_hall15', 474.0, 54.2, 424.6, 489.5, 53.2, 427.5, -0.1)
  // 3. Лестничная шахта с 15-го (L=52.5): зигзаг маршей А/В + площадки
  await look('v66_stair15', 473.2, 54.6, 426.2, 467.6, 53.4, 423.5, -0.18)
  // 4. СТУДИЯ 16-го (L=55.5): зал секций B+C без 2-й поперечной
  await look('v66_studio16', 480.5, 57.2, 424.2, 489.6, 56.0, 428.5, -0.12)
  // 5. 30-й этаж (L=97.5): военный лут в комнате C-юг, у шахты выход на крышу
  await look('v66_top30', 486.6, 99.2, 430.5, 471.0, 98.2, 427.0, -0.08)
  // 6. Кран-люлька на земле (477.5, 415): клетка, цепи, борта
  await look('v66_crane', 477.5, 11.7, 421.5, 477.5, 12.5, 414.5, 0.1)
  // 7. Вид с клети у стрелы (89 м, cageY 99.5): крыша + остров
  await look('v66_crane_top', 477.5, 101.2, 415.5, 470.0, 97.0, 428.0, -0.22)
  // 8. Бытовой городок: вагоны (487/472, 452.5), штабель плит у ворот
  await look('v66_camp', 481.5, 11.7, 446.5, 487.5, 12.5, 453.0, 0.12)
  // 9. «ЩИТОВАЯ ПРОРАБА» (1-й этаж): сейф (468, 433.5) + стол (469.6, 431.2)
  await look('v66_shchit', 470.8, 12.2, 431.0, 467.9, 11.4, 433.3, -0.12)
  // 10. Миникарта (М): регрессия — пиктограмма-высотка + подпись
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await page.keyboard.press('KeyM')
  await sleep(700)
  await page.screenshot({ path: 'download/v66/v66_map.jpg', quality: 82, type: 'jpeg' })
  await page.keyboard.press('KeyM')
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  console.log('shot: v66_map')

  await browser.close()
  console.log('done')
}

main().catch(e => { console.error('CRASH', e); process.exit(2) })
