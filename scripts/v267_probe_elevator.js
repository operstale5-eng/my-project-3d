// v267_probe_elevator.js — LIVE-ЗОНД у элеватора «КОЛОС» (370,30):
// телепорт в 4 точки вокруг, yaw носом на центр, скрины от HUD-камеры
// (проверенный паттерн z_hunt7). Цель: опознать «большой объект у
// ангара» со скрина юзера 3 (высота 97 м, полёт над элеватором).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/tmp/v267elev'
const CX = 370, CZ = 30   // элеватор «КОЛОС»

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 150)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 150)) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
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
    g.matchTime = 90
  })
  // точки вокруг элеватора (дистанция 55-70 м, взгляд на центр комплекса)
  const pts = [
    { name: '1_юг_даль',  x: CX, z: CZ + 90, note: 'с юга в 90 м' },
    { name: '2_вост_55',  x: CX + 55, z: CZ, note: 'с востока в 55 м' },
    { name: '3_сз_70',    x: CX - 70, z: CZ - 70, note: 'с СЗ в 100 м' },
    { name: '4_юг_40',    x: CX, z: CZ + 40, note: 'вплотную с юга 40 м' },
  ]
  for (const p of pts) {
    await page.evaluate(([x, z, cx, cz]) => {
      const g = window.__gameRef.current
      const gy = g.groundHeight ? g.groundHeight(x, z) : 20
      g.player.pos.set(x, gy + 2.2, z)
      g.player.vel.set(0, 0, 0)
      // носом на центр: forward=(−sin,−cos) → yaw = atan2(−dx, −dz)
      const dx = cx - x, dz = cz - z
      g.player.yaw = Math.atan2(-dx, -dz)
      g.player.pitch = 0.12
      void gy
    }, [p.x, p.z, CX, CZ])
    await sleep(1200)
    await page.screenshot({ path: `${OUT}/${p.name}.jpg`, type: 'jpeg', quality: 86 })
    console.log('снимок:', p.name, p.note)
  }
  // свободная камера сверху: поднять игрока высоко (парашют-статично не выйдет) —
  // используем режим камеры: встать на галерею силосов (19.4 м) — телепорт на верх
  await page.evaluate(([x, z]) => {
    const g = window.__gameRef.current
    g.player.pos.set(x, 38, z)
    g.player.vel.set(0, 0, 0)
  }, [CX, CZ])
  await sleep(900)
  await page.screenshot({ path: `${OUT}/5_сверху_38м.jpg`, type: 'jpeg', quality: 86 })
  console.log('снимок: 5_сверху_38м')
  console.log('ошибки:', errors.length ? errors.slice(0, 4) : 'нет')
  await browser.close()
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
