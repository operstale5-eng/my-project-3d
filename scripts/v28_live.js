// ============================================================
// v28 «ВЫСОТА»: живые проверки канатной дороги «ЗАРЯ».
//  1. Мир собирается, десант, канатка в сцене (6 кабин)
//  2. Нижняя станция: палуба/лестницы/шкив на месте
//  3. ПОСАДКА: interact() у платформы → driving, кабина едет
//  4. ПОЕЗДКА: вид из кабины над плато военной базы (скриншот)
//  5. ВЫСАДКА у верхней станции → ground на палубе обсерватории
//  6. ПРЫЖОК в пути → freefall
//  7. Миникарта: линия канатки + ромбы станций
// Запуск: bun scripts/v28_live.js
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
  const log = fs.openSync('/tmp/v28_dev.log', 'w')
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

// курс игрока, чтобы смотреть вдоль трассы A→B
const YAW_ALONG = 0.322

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
      const hide = () => {
        for (const d of document.querySelectorAll('div')) {
          if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
            if (d.parentElement) d.parentElement.classList.add('snap-hide')
          }
        }
      }
      hide(); setInterval(hide, 2000)
    })

    // ---------- 1. система канатки жива ----------
    const sysInfo = await page.evaluate(() => {
      const g = window.__gameRef.current
      const cabs = g.cable.cabins.map(c => ({ d: c.d, side: c.side }))
      return { n: cabs.length, ds: cabs.map(c => Math.round(c.d)) }
    })
    check('канатка: 6 кабин циркулируют', sysInfo.n === 6, `d=[${sysInfo.ds.join(',')}]`)

    // ---------- 2. НИЖНЯЯ СТАНЦИЯ снаружи ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(116, 9.4, 254); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.atan2(116 - 109, 254 - 240)   // на станцию
      pl.pitch = 0.02
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v28_station_low.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v28_station_low.jpg (нижняя станция: палуба, шкив, канат в гору)')

    // ---------- 3. ВИД ВДОЛЬ КАНАТА с палубы ----------
    await page.evaluate(yy => {
      const pl = window.__gameRef.current.player
      pl.pos.set(107, 10.3, 249); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = yy; pl.pitch = 0.12
    }, YAW_ALONG)
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v28_view_along.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v28_view_along.jpg (вдоль каната: опора №1, провис, кабина)')

    // ---------- 4. ПОСАДКА ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(105.5, 10.35, 246.5); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0.322; pl.pitch = 0
    })
    let boarded = false, boardLabel = ''
    for (let i = 0; i < 200 && !boarded; i++) {
      boardLabel = await page.evaluate(() => window.__gameRef.current.interact())
      if (boardLabel && boardLabel.includes('КАНАТКА')) boarded = true
      else await sleep(150)
    }
    check('посадка: interact() у платформы сел в кабину', boarded, boardLabel)
    check('посадка: player.driving=true', await page.evaluate(() => window.__gameRef.current.player.driving) === true)

    // ---------- 5. ПОЕЗДКА: ждём середину трассы (fast-forward) ----------
    let midOk = false, midD = -1
    for (let i = 0; i < 200; i++) {
      const d = await page.evaluate(() => {
        const g = window.__gameRef.current
        g.cable.update(0.5, g.player)   // ускоряем канатку (виртуально х15)
        return g.cable.riding?.d ?? -1
      })
      if (d > 300 && d < 360) { midOk = true; midD = d; break }
      await sleep(60)
    }
    check('поездка: кабина доехала до середины (d≈300)', midOk, `d=${Math.round(midD)}`)
    await page.evaluate(yy => {
      const pl = window.__gameRef.current.player
      pl.yaw = yy; pl.pitch = -0.18
    }, YAW_ALONG)
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v28_riding.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v28_riding.jpg (вид из кабины над плато военной базы)')
    const hudRide = await page.evaluate(() => {
      const g = window.__gameRef.current
      const h = g.hudState()
      return { riding: h.riding, alt: h.cableAlt, left: h.cableLeft }
    })
    check('HUD: панель кабины (riding, высота, остаток)', hudRide.riding === true && hudRide.alt > 4 && hudRide.left > 200,
      `alt=${hudRide.alt}м left=${hudRide.left}м`)

    // ---------- 6. ВЫСАДКА у верхней станции (fast-forward) ----------
    let exited = false, exitMsg = '', exitState = '', exitY = 0
    for (let i = 0; i < 200; i++) {
      const d = await page.evaluate(() => {
        const g = window.__gameRef.current
        g.cable.update(0.5, g.player)
        return g.cable.riding?.d ?? -1
      })
      if (d > 650) {
        exitMsg = await page.evaluate(() => window.__gameRef.current.interact())
        exitState = await page.evaluate(() => window.__gameRef.current.player.state)
        exitY = await page.evaluate(() => window.__gameRef.current.player.pos.y)
        exited = true
        break
      }
      await sleep(60)
    }
    check('высадка у верхней станции: ground на палубе', exited && exitState === 'ground',
      `${exitMsg} y=${exitY.toFixed(1)}`)
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.yaw = Math.atan2(-105 - (-150), -385 - (-420)) // на обсерваторию
      pl.pitch = 0.1
    })
    await sleep(1600)
    await page.screenshot({ path: '/home/z/my-project/download/v28_station_top.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v28_station_top.jpg (верхняя станция: купол обсерватории рядом)')

    // ---------- 7. ПРЫЖОК в пути ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-100, 17.6, -380); pl.vel.set(0, 0, 0); pl.grounded = true
    })
    let boarded2 = false
    for (let i = 0; i < 200 && !boarded2; i++) {
      const lbl = await page.evaluate(() => window.__gameRef.current.interact())
      if (lbl && lbl.includes('КАНАТКА')) boarded2 = true
      else await sleep(150)
    }
    let jumped = false, jumpState = ''
    for (let i = 0; i < 300; i++) {
      const d = await page.evaluate(() => {
        const g = window.__gameRef.current
        g.cable.update(0.5, g.player)
        return g.cable.riding?.d ?? -1
      })
      if (d > 100 && d < 500) {
        const msg = await page.evaluate(() => window.__gameRef.current.interact())
        jumpState = await page.evaluate(() => window.__gameRef.current.player.state)
        // с высоты каната (4..30 м) авто-парашют открывается сразу —
        // принимаем оба состояния падения
        jumped = msg.includes('ПРЫЖОК') && (jumpState === 'freefall' || jumpState === 'parachute')
        break
      }
      await sleep(60)
    }
    check('прыжок в пути: свободное падение с парашютом', jumped, `state=${jumpState}`)
    // мягко приземляемся для карты
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(105, 9.5, 245); pl.vel.set(0, 0, 0)
      if (pl.state !== 'ground') { pl.state = 'ground'; pl.grounded = true }
    })
    await sleep(800)

    // ---------- 8. КАРТА ----------
    await page.keyboard.press('KeyM')
    await sleep(1200)
    await page.screenshot({ path: '/home/z/my-project/download/v28_map.jpg', type: 'jpeg', quality: 76 })
    await page.keyboard.press('KeyM')
    console.log('снимок: v28_map.jpg (карта: линия канатки, ромбы станций)')

    const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
    check('ФПС (headless-софтрендер, порог 3)', fps > 3, `${fps.toFixed(1)}`)
    check('ошибок страницы нет', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : '')
    await browser.close()
  } finally {
    await stopDev(dev)
  }
  console.log()
  const failed = results.filter(r => !r.ok).length
  console.log(failed === 0 ? `ВСЕ ЖИВЫЕ ПРОВЕРКИ v28 ПРОШЛИ ✓ (${results.length})` : `ПРОВАЛЕНО: ${failed} из ${results.length}`)
  process.exit(failed === 0 ? 0 : 1)
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
