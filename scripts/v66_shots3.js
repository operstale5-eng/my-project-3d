// v66_shots3.js — контрольная пересъёмка после v66-fix волны 2:
//  1. room15d — угол шахта↔секция A + ПОТОЛОК (плита теперь вровень с фасадом)
//  2. hall15c — глубина этажа (торцы стен к фасаду — без вертикальных щелей)
//  3. shchit3 — СЕЙФ из ЮЗ-комнаты (западнее стены шахты — раньше смотрели
//               на глухую стену); стол прораба на заднем плане
//  4. crane3  — кран-люлька ИЗНУТРИ забора (север z=410; раньше забор
//               закрывал клетку снаружи)
//  5. crane_top3 — с клети, глаз ниже — поручень клети в кадре + крыша
//  6. camp3   — ПРОРАБСКАЯ ближе: ржавое полотно двери на петле
//  7. map3    — карта без курсора (мышь уведена в угол) + зум-кроп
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

  const look = async (name, px, py, pz, tx, ty, tz, pitch, wait = 3000) => {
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

  // 1. Угол + потолок после фикса (15-й этаж)
  await look('v66_room15d', 472.4, 54.0, 426.4, 470.9, 53.4, 428.2, -0.12)
  // 2. Глубина этажа после фикса торцов
  await look('v66_hall15c', 474.5, 54.1, 425.2, 489.0, 53.6, 428.0, -0.1)
  // 3. Сейф из ЮЗ-комнаты (западнее южной стены шахты x=470.85)
  await look('v66_shchit3', 469.9, 11.9, 434.1, 468.0, 11.1, 433.4, -0.1)
  // 4. Кран-люлька изнутри забора (клетка 477.5,415; забор север z=410)
  await look('v66_crane3', 477.5, 12.0, 411.8, 477.5, 11.8, 415.0, 0.02)
  // 5. С клети: поручень в кадре + ровная крыша
  await look('v66_crane_top3', 477.5, 100.7, 416.0, 474.0, 98.3, 427.0, -0.4)
  // 6. ПРОРАБСКАЯ: ржавое полотно у проёма (5.5 м)
  await look('v66_camp3', 480.8, 11.8, 449.3, 484.5, 11.9, 452.2, 0.08)
  // 7. Карта: мышь уводим в угол, чтобы не заслонять ВЫСОТКУ
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await page.mouse.move(40, 40)
  await page.keyboard.press('KeyM')
  await sleep(700)
  await page.screenshot({ path: 'download/v66/v66_map3.jpg', quality: 86, type: 'jpeg' })
  await page.keyboard.press('KeyM')
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  console.log('shot: v66_map3')

  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
