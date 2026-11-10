// v66_shots2.js — пересъёмка после v66-fix (VLM-дефектовка):
//  1. room15b  — угол шахта↔секция A крупно (столбик-заглушка)
//  2. room15c  — проём секции A с отступа (перемычка видна)
//  3. hall15b  — глубина этажа (стыки панелей)
//  4. stair15b — зигзаг маршей снизу-сбоку
//  5. top30b   — 30-й сверху: комнаты C/B + шахта
//  6. shchit2  — ЩИТОВАЯ изнутри: сейф + стол прораба
//  7. crane2   — кран-люлька снаружи (север), клетка в кадре
//  8. crane_top2 — с клети у стрелы: крыша в ровном ракурсе
//  9. camp2    — ПРОРАБСКАЯ с распахнутым полотном двери
// 10. map2     — карта целиком + кроп юго-востока (читаемость ВЫСОТКИ)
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
    await page.screenshot({ path: `download/v66/${name}.jpg`, quality: 86, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // 1. Угол шахта↔секция A крупно (15-й, L=52.5): столбик закрывает щель
  await look('v66_room15b', 472.4, 54.0, 426.4, 470.9, 53.4, 428.2, -0.12, 3200)
  // 2. Проём секции A с отступа: перемычка + простенки
  await look('v66_room15c', 476.6, 54.0, 424.6, 473.5, 53.5, 428.3, -0.1)
  // 3. Глубина этажа 15 вдоль секций
  await look('v66_hall15b', 474.5, 54.1, 425.2, 489.0, 53.6, 428.0, -0.1)
  // 4. Зигзаг маршей снизу-сбоку (из A-юг у двери шахты)
  await look('v66_stair15b', 472.3, 54.6, 429.2, 468.4, 56.8, 423.2, 0.12)
  // 5. 30-й этаж сверху: комнаты C/B + шахта
  await look('v66_top30b', 481.0, 100.1, 431.5, 477.5, 97.6, 424.5, -0.55)
  // 6. ЩИТОВАЯ изнутри: сейф (468, 433.5) + стол (469.6, 431.2)
  await look('v66_shchit2', 471.9, 11.9, 433.9, 467.9, 11.1, 433.4, -0.1)
  // 7. Кран-люлька снаружи (север, 11 м от клети)
  await look('v66_crane2', 477.5, 11.9, 403.5, 477.5, 12.3, 415.0, 0.06)
  // 8. С клети у стрелы: крыша в ровном ракурсе
  await look('v66_crane_top2', 477.5, 101.1, 415.8, 473.5, 99.5, 426.0, -0.28)
  // 9. ПРОРАБСКАЯ: распахнутое полотно у западной стены
  await look('v66_camp2', 480.5, 11.8, 447.2, 484.6, 12.1, 452.2, 0.1)
  // 10. Карта целиком + кроп юго-востока
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await page.keyboard.press('KeyM')
  await sleep(700)
  await page.screenshot({ path: 'download/v66/v66_map2.jpg', quality: 86, type: 'jpeg' })
  await page.keyboard.press('KeyM')
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  console.log('shot: v66_map2')

  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
