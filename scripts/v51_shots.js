// ============================================================
// v51_shots.js — правильные ракурсы beauty-снимков «ИКАРА»:
// конвенция курса forward = (−sin yaw, −cos yaw) — камера на
// объект через atan2(−dx, −dz). Трайк НЕ трогаем (свежий матч).
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v51'

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => window.__gameRef.current.jumpFromPlane())
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 700 && g.player.state !== 'ground'; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    const st = document.createElement('style')
    st.textContent = '.snap-hide { display: none !important }'
    document.head.appendChild(st)
    for (const d of document.querySelectorAll('div')) {
      if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
        if (d.parentElement) d.parentElement.classList.add('snap-hide')
      }
    }
  })

  // телепорт + взгляд на точку (yaw из конвенции forward=(-sin,-cos))
  const look = (px, pz, tx, tz, pitch, hOff = 1.7) => page.evaluate(([px, pz, tx, tz, pitch, hOff]) => {
    const g = window.__gameRef.current
    const pl = g.player
    const gy = window.__terr(px, pz) + 0.16
    pl.pos.set(px, gy + hOff, pz); pl.vel.set(0, 0, 0); pl.grounded = true
    pl.yaw = Math.atan2(-(tx - px), -(tz - pz))
    pl.pitch = pitch
    g.update()
  }, [px, pz, tx, tz, pitch, hOff])

  // 1. стоянка: с юго-запада, трик на разметке (655,-48)
  await look(649.5, -59.5, 655, -48, -0.07)
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_trike_parking.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_trike_parking.jpg')

  // 2. крупнее: крыло/тележка с носа
  await look(651, -41.5, 655, -48, -0.16)
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_trike_close.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_trike_close.jpg')

  // 3. щит «АЭРОКЛУБ» (646.5,-58), смотрим с востока
  await look(651, -57.5, 646.5, -58, -0.02)
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_sign.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_sign.jpg')

  // 4. ветровой конус (636,-158) снизу-сбоку
  await look(629.5, -154.5, 636, -158, 0.3)
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_windsock.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_windsock.jpg')

  // 5-6. в полёте: садимся, взлетаем (быстрые кадры), снимок хвостом
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(654, g.trike.pos.y + 0.1, -46); pl.vel.set(0, 0, 0); pl.grounded = true
    g.update()
    g.interact()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.player.keys['ShiftLeft'] = true
    for (let i = 0; i < 190; i++) g.update()
    g.player.keys['KeyS'] = true
    for (let i = 0; i < 20 && !g.trike.isAirborne; i++) g.update()
    g.player.keys['KeyS'] = false
    for (let i = 0; i < 160; i++) g.update()
    g.player.keys['ShiftLeft'] = false
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  // вид из кабины вперёд-вниз (курс полёта — север, yaw=0)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.yaw = 0; g.player.pitch = -0.4
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_flight.jpg`, type: 'jpeg', quality: 88 })
  console.log('снимок: v51_flight.jpg (из кабины, курс север)')

  // 7. высотный: поднимаемся ещё и смотрим на остров
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    g.player.keys['ShiftLeft'] = true
    g.player.keys['KeyS'] = true
    for (let i = 0; i < 260; i++) g.update()
    g.player.keys['KeyS'] = false
    g.player.keys['ShiftLeft'] = false
    for (let i = 0; i < 30; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    // взгляд на центр острова с высоты
    const pl = g.player
    pl.yaw = Math.atan2(-(0 - pl.pos.x), -(0 - pl.pos.z))
    pl.pitch = -0.55
    g.update()
  })
  await sleep(900)
  await page.screenshot({ path: `${DIR}/v51_air_map.jpg`, type: 'jpeg', quality: 88, timeout: 60000 })
  console.log('снимок: v51_air_map.jpg')
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
