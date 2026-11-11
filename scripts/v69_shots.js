// v69_shots.js — кадры для VLM-дефектовки v69:
//  1. вход в подкоп со двора (чёрный лаз + настил, щит откинут запад)
//  2. трап изнутри (с пола хода вверх)
//  3. кабина ЮВ вышки: кронштейн-анкер L6 + турель (обе зоны)
//  4. трасса L6 с вышки (трос над стеной в поле)
//  5. финиш L6 у ПОДКОПА (столбы/брус + колодец со щитом)
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = false
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100; p.grounded = true; p.vel.set(0, 0, 0)
    g.matchTime = 210
  })
  await sleep(2500)
  const shot = async (name, x, y, z, tx, ty, tz, fov = 70) => {
    await page.evaluate(({ x, y, z, tx, ty, tz, fov }) => {
      const g = window.__gameRef.current, p = g.player
      p.pos.set(x, y, z)
      const dx = tx - x, dy = ty - y, dz = tz - z
      p.yaw = Math.atan2(-dx, -dz)
      p.pitch = Math.atan2(dy, Math.hypot(dx, dz))
      g.update()
    }, { x, y, z, tx, ty, tz, fov })
    await sleep(900)
    await page.screenshot({ path: `download/v69/${name}.jpg`, type: 'jpeg', quality: 72 })
    console.log('shot', name)
  }
  fs.mkdirSync('download/v69', { recursive: true })
  // 1. вход в подкоп со двора (смотрим на юг, лаз по центру)
  await shot('v69_in_yard', -64.3, 10.2, 636.5, -64.3, 8.5, 643.5)
  // 2. из хода вверх на трап (смотрим на север)
  await shot('v69_trap_up', -64.2, 4.2, 646.5, -64.2, 8.8, 639.5)
  // 3. кабина ЮВ вышки: анкер-кронштейн ЮЗ угол + турель центр
  await shot('v69_tower_anchor', -31.2, 18.4, 641.2, -34.5, 17.5, 644.5)
  // 4. трасса L6 с крыши кабины вниз (трос над стеной)
  await shot('v69_line_south', -33.2, 19.6, 641.6, -40, 8, 665)
  // 5. финиш у ПОДКОПА: столбы + колодец
  await shot('v69_finish_podkop', -53.5, 12.4, 682.5, -60, 9.5, 690)
  await browser.close()
  console.log('done')
}
main().catch(e => { console.log('FATAL', e.message); process.exit(1) })
