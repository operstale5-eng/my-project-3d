// ============================================================
// v52_shots.js — контрольные снимки v52 «СТРЕЛА» с выверенных
// ракурсов + экспорт канваса миникарты в PNG:
//   1. башня целиком с ЮЗ (~40 м, телу всю высоту в кадр)
//   2. башня + станция крупно (мачта/домик/башня в одном кадре)
//   3. POV спуска с середины троса (вдоль троса вниз к ЛУГОВОЕ)
//   4. финиш: столбы/брус/скамейка/щит
//   5. конус ВПП (живой, провис шарниром)
//   6. миникарта (канвас 512 → png)
// Запуск: node scripts/v52_shots.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const DIR = '/home/z/my-project/download/v52'
fs.mkdirSync(DIR, { recursive: true })

async function shot(page, name, place) {
  await page.evaluate(place)
  // headless rAF ~3 fps: камера синхронизируется только в render —
  // ждём достаточно кадров (урок v52: 1 с МАЛО, камера оставалась в самолёте)
  await sleep(4500)
  await page.screenshot({ path: `${DIR}/${name}.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок:', name + '.jpg')
}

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
  await sleep(600)

  // 1. башня с ЗАПАДА (14 м): ствол+винт+палуба+консоль в одном кадре
  await shot(page, 'v52_tower_full', () => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-268, window.__terr(-268, -281.5) + 0.02, -281.5)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(-254 - p.pos.x), -(-285.5 - p.pos.z))
    p.pitch = 0.26
  })
  // 1b. винт-лестница крупно (6 м, у самой ступени)
  await shot(page, 'v52_tower_stairs', () => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-258, window.__terr(-258, -290) + 0.02, -290)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(-254 - p.pos.x), -(-285.5 - p.pos.z))
    p.pitch = 0.38
  })
  // 2. станция + башня крупно (мачта слева, башня справа)
  await shot(page, 'v52_station_tower', () => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-281, window.__terr(-281, -322) + 0.02, -322)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(-262 - p.pos.x), -(-299 - p.pos.z))
    p.pitch = 0.22
  })
  // 3. POV спуска с середины троса: катимся до t=0.5, взгляд вдоль троса
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-252.1, 32.6, -283.7); p.driving = false
    g.interact()
    g.debugSkipRender = true
    const orig = g.clock.getDelta.bind(g.clock)
    g.clock.getDelta = () => 0.05
    for (let i = 0; i < 130 && g.zipline.riding; i++) g.update()
    g.clock.getDelta = orig
    g.debugSkipRender = false
  })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pitch = -0.38
  })
  await sleep(4500)
  await page.screenshot({ path: `${DIR}/v52_ride_pov.jpg`, type: 'jpeg', quality: 90 })
  console.log('снимок: v52_ride_pov.jpg')
  // сошли (не мешает дальнейшим секциям)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    if (g.zipline.riding) g.zipline.exit(g.player)
  })

  // 4. финиш: столбы/брус/скамейка/щит — с юга в 18 м
  await shot(page, 'v52_finish_station', () => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-146, window.__terr(-146, -168) + 0.02, -168)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(-155 - p.pos.x), -(-190 - p.pos.z))
    p.pitch = 0.02
  })
  // 4b. финиш вдоль троса (трос уходит вверх к башне)
  await shot(page, 'v52_finish_along', () => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(-149, window.__terr(-149, -185) + 0.02, -185)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(-254 - p.pos.x), -(-285.5 - p.pos.z))
    p.pitch = 0.34
  })
  // 5. конус ВПП с торца (виден провис и кольца)
  await shot(page, 'v52_windsock2', () => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(636, window.__terr(636, -150) + 0.02, -150)
    p.vel.set(0, 0, 0); p.grounded = true; p.driving = false
    p.yaw = Math.atan2(-(636 - p.pos.x), -(-165 - p.pos.z))
    p.pitch = 0.42
  })
  // 6. миникарта: канвас 512 → png
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const cv = g.world.minimapImage
    const url = cv.toDataURL('image/png')
    const a = document.createElement('a')
    a.href = url
    window.__mmData = url.split(',')[1]
  })
  const mmData = await page.evaluate(() => window.__mmData)
  fs.writeFileSync(`${DIR}/v52_minimap.png`, Buffer.from(mmData, 'base64'))
  console.log('снимок: v52_minimap.png (канвас 512)')

  await browser.close()
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
