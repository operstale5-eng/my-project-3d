// v65_shots.js — визуальный аудит ВЫСОТКИ «ДОЛГОСТРОЙ»:
//  1. far    — силуэт с запада (от Ж-ска): 90-м корпус + кран
//  2. facade — южный фасад: панели/проёмы/фанера/рольставня
//  3. hoist  — люлька + решётчатые мачты
//  4. deck10 — палуба 10-го: перила со стойками, паз люльки
//  5. roof   — крыша: парапет, будка ВШЭ, стрела крана над головой
//  6. view   — обзор с крыши на Ж-ск и остров
//  7. site   — стройплощадка: забор, ворота, кран, крюк
//  8. map    — миникарта: пиктограмма-высотка + кран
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
    await page.evaluate(([n, px, py, pz, tx, ty, tz, pitch]) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(px, py, pz)
      const dx = tx - px, dz = tz - pz
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = pitch
      g.debugSkipRender = false
    }, [name, px, py, pz, tx, ty, tz, pitch])
    await sleep(wait)
    await page.screenshot({ path: `download/v65/${name}.jpg`, quality: 82, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // 1. Дальний вид с запада (равнина Ж-ска), взгляд на верх башни
  await look('v65_far', 330, 13.7, 380, 478, 100.5, 428, 0.42)
  // 2. Южный фасад снизу: панели/окна/рольставня вестибюля
  await look('v65_facade', 478, 11.7, 452, 478, 60, 435, 0.62)
  // 3. Люлька + мачты (с юга-востока)
  await look('v65_hoist', 474, 11.2, 443, 470, 25, 436.6, 0.35)
  // 4. Палуба 10-го этажа (игрок стоит на плите у паза)
  await look('v65_deck10', 474, 38.2, 434.5, 462, 37.5, 437.6, 0.0)
  // 5. Крыша: парапет + будка + стрела над головой
  await look('v65_roof', 476, 101.7, 433, 478, 103, 421, 0.25)
  // 6. Обзор с крыши на запад (Ж-ск и остров)
  await look('v65_view', 482, 101.7, 428, 350, 80, 380, -0.18)
  // 7. Стройплощадка: забор/ворота/кран/крюк
  await look('v65_site', 458, 11.7, 434, 462, 40, 415, 0.5)
  // 8. Миникарта (М): пиктограмма-высотка
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = false })
  await page.keyboard.press('KeyM')
  await sleep(700)
  await page.screenshot({ path: 'download/v65/v65_map.jpg', quality: 82, type: 'jpeg' })
  await page.keyboard.press('KeyM')
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  console.log('shot: v65_map')

  await browser.close()
  console.log('done')
}

main().catch(e => { console.error('CRASH', e); process.exit(2) })
