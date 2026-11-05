// ============================================================
// v33 «НОЧНАЯ СМЕНА»: ПЕРЕСЪЁМКА после VLM-дефектовки.
// Исправлено по итогам 3 волн VLM:
//  - фонарик 480 кд (3.4 кд не освещал стены)
//  - луна крупнее (40 ед., «моря» контрастнее, гало ярче)
//  - млечный путь ярче
//  - шлагбаум КПП полосатый красно-белый (был сплошной красный)
//  - БАГФИКС v31: знак Р-20 (Рис. «Р-1» + «undefined»)
// Снимки:
//  1. v33_sign.jpg — день: пикетный столбик Р-20 крупно
//     (теперь читается «Р-20 … ТЮРЬМА «ЮЖНАЯ»»)
//  2. v33_day_sun.jpg — день: солнце в небе (контроль v29/v33)
//  3. v33_sunset.jpg — закат: тюрьма ИЗНУТРИ двора
//  4. v33_night_church.jpg — ночь: фонарик освещает храм
//  5. v33_night_sky.jpg — ночь: луна (моря!) + звёзды
//  6. v33_night_prison.jpg — ночь: двор в прожекторах
//  7. v33_night_lighthouse.jpg — ночь: маяк с СЕВЕРА
//     (домик смотрителя не закрывает башню)
//  8. v33_night_town.jpg — ночь: Луговое ВБЛИЗИ фонаря
// Запуск: bun scripts/v33_reshoot.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'

const results = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}
function pkill(pattern) { spawnSync('pkill', ['-f', pattern], { stdio: 'ignore' }) }
async function freePort() {
  if (await httpGet(PORT_URL) !== 200) return true
  pkill('next de[v] -p 3000'); pkill('bun run de[v]')
  await sleep(1500)
  return (await httpGet(PORT_URL)) === 0
}
async function startDev() {
  if (!(await freePort())) throw new Error('порт 3000 не освободился')
  const log = fs.openSync('/tmp/v33_dev2.log', 'w')
  const child = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
  const t0 = Date.now()
  while (Date.now() - t0 < 180000) {
    if (await httpGet(PORT_URL) === 200) return child
    await sleep(800)
  }
  throw new Error('dev не поднялся')
}
async function stopDev(child) {
  if (!child) return
  try { process.kill(-child.pid, 'SIGTERM') } catch {}
  for (let i = 0; i < 15; i++) { await sleep(500); if (await httpGet(PORT_URL) === 0) break }
  try { process.kill(-child.pid, 'SIGKILL') } catch {}
  await sleep(800)
}
const snap = (page, name, desc) => page.screenshot({ path: `/home/z/my-project/download/${name}`, type: 'jpeg', quality: 80 })
  .then(() => console.log(`снимок: ${name} (${desc})`))

async function main() {
  let dev = null
  try {
    dev = await startDev()
    check('dev-сервер поднят', true)
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on('pageerror', e => errors.push(String(e).slice(0, 250)))
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })
    await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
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
    check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      g.weather.foggy = false
      g.weather.active = false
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

    // фонари: координаты ламп экспортированы?
    const lamps = await page.evaluate(() => window.__gameRef.current.world.lampSpots.length)
    check('лампы: координаты экспортированы (lampSpots)', lamps >= 30, `${lamps} шт.`)

    // ---------- 1. ЗНАК Р-20 крупно (день) ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 100
      const pl = g.player
      pl.pos.set(-54.4, 8.1, 516); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.atan2(-0, -9)   // на табличку (к z+)
      pl.pitch = 0.1
      g.update()
    })
    await sleep(900)
    await snap(page, 'v33_sign.jpg', 'день: пикетный столбик Р-20 крупно (после багфикса)')

    // ---------- 2. СОЛНЦЕ днём ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(-30, 13.8, -330); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = -1.326   // на солнце (восток-юго-восток, высота 43°)
      pl.pitch = 0.6
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_day_sun.jpg', 'день: солнечный диск с гало (контроль)')

    // ---------- 3. ЗАКАТ: тюрьма изнутри ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 305
      const pl = g.player
      pl.pos.set(-55, 9.6, 602); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.atan2(-23, -40)   // на ЮВ вышку через двор
      pl.pitch = 0.06
      g.update()
    })
    await sleep(700)
    await snap(page, 'v33_sunset.jpg', 'закат: двор тюрьмы изнутри, вышки с прожекторами')

    // ---------- 4. НОЧЬ: храм с фонариком (1000 кд, 12 м от стены) ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 460
      if (!g.flashlight) g.toggleFlashlight()
      const pl = g.player
      pl.pos.set(-30, 12.2, -343); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0                 // на южную стену наоса (к z−)
      pl.pitch = 0.04
      g.update()
    })
    await sleep(900)
    await snap(page, 'v33_night_church.jpg', 'ночь: фонарик 1000 кд — яркое пятно на белой стене')

    // ---------- 5. НОЧЬ: луна + звёзды (без облаков — луна чисто) ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      // композиционный кадр: облака убираем, чтобы луна была
      // открыта (в других кадрах облака остаются)
      g.world.clouds.visible = false
      const pl = g.player
      pl.pos.set(-742, 8.9, -100); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0.558   // ТОЧНО на луну (азимут 3.70, высота 34°)
      pl.pitch = 0.5
      g.update()
    })
    await sleep(900)
    await snap(page, 'v33_night_sky.jpg', 'ночь: луна с «морями» + звёзды над морем')

    // ---------- 6. НОЧЬ: двор тюрьмы ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.world.clouds.visible = true   // облака обратно
      const pl = g.player
      pl.pos.set(-55, 9.6, 602); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.atan2(-23, -40)
      pl.pitch = 0.06
      g.update()
    })
    await sleep(900)
    await snap(page, 'v33_night_prison.jpg', 'ночь: двор тюрьмы, лучи прожекторов')

    // ---------- 7. НОЧЬ: маяк с севера ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(-768, 8.5, -95); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0            // на башню с севера (домик не мешает)
      pl.pitch = 0.25
      g.update()
    })
    await sleep(900)
    await snap(page, 'v33_night_lighthouse.jpg', 'ночь: маяк с севера, полосы, лучи')

    // ---------- 8. НОЧЬ: Луговое вблизи фонаря ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.toggleFlashlight()   // лампы без фонарика игрока
      // ближайший к центру Лугового фонарь
      const lamps = g.world.lampSpots
      let best = null, bd = 1e9
      for (const L of lamps) {
        const d = Math.hypot(L.x + 180, L.z + 160)
        if (d < bd) { bd = d; best = L }
      }
      const pl = g.player
      // стоим в 11 м к югу от фонаря (z−11), смотрим НА НЕГО (к z+)
      pl.pos.set(best.x, best.y + 0.15, best.z - 11); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.atan2(-0, -11)
      pl.pitch = 0.32
      g.update()
      return { x: best.x, z: best.z, n: lamps.length }
    })
    await sleep(900)
    await snap(page, 'v33_night_town.jpg', 'ночь: Луговое, горящий уличный фонарь крупно')

    check('0 ошибок JS/console', errors.length === 0, errors.slice(0, 3).join(' | ') || 'чисто')
    await browser.close()
  } catch (e) {
    check('пересъёмка упала', false, String(e).slice(0, 200))
  } finally {
    await stopDev(dev)
  }
  const ok = results.filter(r => r.ok).length
  console.log(`\nПЕРЕСЪЁМКА v33: ${ok}/${results.length}`)
  if (ok < results.length) process.exit(1)
}

main()
