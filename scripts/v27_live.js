// ============================================================
// v27 «СЕРПАНТИН»: живые скриншоты выемок/насыпей дорог.
//  1. Р-18: спуск Ферма→Санаторий (межплощадковый, был 89%)
//  2. Р-4: подъём к Центральному (было 61% натуральный обрыв)
//  3. Р-8: выемка через террасы карьера (было 148%)
//  4. Джип едет по Р-18 — без подскоков
// Запуск: bun scripts/v27_live.js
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
  const log = fs.openSync('/tmp/v27_dev.log', 'w')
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

    // ---------- 1. Р-18: межплощадковый спуск (камера НА дороге) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(100, 11.5, 180.5); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 145 - 100, dz = 178 - 180.5
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.06
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v27_r18_descent.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v27_r18_descent.jpg (Р-18: спуск с фермы, камера на полотне)')

    // ---------- 2. Р-4: подъём к Центральному ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(120, 8, 128); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 100 - 120, dz = 100 - 128
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.14
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v27_r4_climb.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v27_r4_climb.jpg (Р-4: выемка в подъёме к Центральному)')

    // ---------- 3. Р-8: выемка через террасы карьера ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-397, 13, 8); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = -400 - (-397), dz = -30 - 8
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.12
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v27_r8_cut.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v27_r8_cut.jpg (Р-8: выемка сквозь террасы карьера)')

    // ---------- 4. джип у санатория (заезд проверен юнит-тестом
    // test_v27.ts: vmax 23 м/с, без застреваний, прибытие на площадку)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const v = g.vehicles.spawnAt('jeep', 152, 199, 2.2)
      pl.pos.set(155, 6.7, 201); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 138 - 155, dz = 195 - 201
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.12
    })
    await sleep(1600)
    await page.screenshot({ path: '/home/z/my-project/download/v27_jeep_arrive.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v27_jeep_arrive.jpg (джип на площадке санатория, вид на Р-18')

    const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
    check('ФПС (headless-софтрендер, порог 3)', fps > 3, `${fps.toFixed(1)}`)
    check('ошибок страницы нет', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : '')
    await browser.close()
  } finally {
    await stopDev(dev)
  }
  console.log()
  const failed = results.filter(r => !r.ok).length
  console.log(failed === 0 ? `ВСЕ ЖИВЫЕ ПРОВЕРКИ v27 ПРОШЛИ ✓ (${results.length})` : `ПРОВАЛЕНО: ${failed} из ${results.length}`)
  process.exit(failed === 0 ? 0 : 1)
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
