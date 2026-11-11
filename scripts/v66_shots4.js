// v66_shots4.js — финальная волна: сейф из чистой позиции (игрок не на
// границе коллайдера стены — v66_diag_safe2: спавн 470.2 выталкивало на
// восток за стену), кран с 3/4 (мачта+канат в кадре), полотно двери
// ниже/ближе, карта с игроком в центре острова (маркер не на ВЫСОТКЕ).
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
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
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
    await page.screenshot({ path: `download/v66/${name}.jpg`, quality: 88, type: 'jpeg' })
    await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
    console.log('shot:', name)
  }

  // 1. СЕЙФ: игрок в ЮЗ-комнате на чистой позиции (стена шахты x 470.7..471.0,
  //    радиус игрока ~0.5 — держим x ≤ 469.8), сейф (468, 433.5)
  await look('v66_shchit4', 469.6, 11.9, 434.0, 468.0, 11.15, 433.5, -0.6)
  // 2. КРАН-ЛЮЛЬКА с 3/4 (северо-запад): клетка + мачта справа + канат вверх
  await look('v66_crane4', 473.5, 12.3, 411.0, 477.9, 11.6, 415.4, 0.04)
  // 3. ПОЛОТНО двери прорабской: ниже глазом и ближе — вся высота листа
  await look('v66_camp4', 481.2, 11.5, 449.0, 484.4, 11.7, 452.3, 0.04)
  // 4. КАРТА: игрок в центр острова (маркер прочь от ВЫСОТКИ), мышь в угол
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(0, 30, 0)
    p.vel.set(0, 0, 0)
    g.debugSkipRender = false
  })
  await sleep(1200)
  await page.mouse.move(40, 40)
  await page.keyboard.press('KeyM')
  await sleep(700)
  await page.screenshot({ path: 'download/v66/v66_map4.jpg', quality: 88, type: 'jpeg' })
  await page.keyboard.press('KeyM')
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  console.log('shot: v66_map4')

  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
