// ============================================================
// v25 «ЗЕНИТ»: прицельные крупные планы для VLM-проверки
// (дополняет v25_live.js — как v24_shots.js к v24_live.js).
// Dev-сервер поднимается и останавливается самим скриптом.
//  1. ФИЗИЧЕСКИЙ подъём по внешней лестнице (реальный ввод W):
//     плато 16.5 → галерея 21.7 — лестница проходима
//  2. Вид сверху вниз по лестнице + купол со щелью-створкой
//  3. Фирменный бинокль «ЗЕНИТ-10»: светящийся лут на галерее
// Скриншоты — download/v25_*.jpg. Запуск: bun scripts/v25_shots.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'

// ---------- жизненный цикл dev-сервера (как в v25_live.js) ----------
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}

function pkill(pattern) {
  // скобка в паттерне: pkill не должен убивать shell собственной команды
  const r = spawnSync('pkill', ['-f', pattern], { stdio: 'ignore' })
  return r.status === 0
}

async function freePort() {
  if (await httpGet(PORT_URL) !== 200) return true
  console.log('порт 3000 занят — останавливаем посторонний dev-сервер')
  pkill('next de[v] -p 3000')
  pkill('bun run de[v]')
  await sleep(1500)
  if (await httpGet(PORT_URL) === 0) return true
  // упорный слушатель (next-server без «next dev» в cmdline) — убить по порту
  try {
    const out = spawnSync('bash', ['-c', "ss -tlnp | grep ':3000 ' | grep -o 'pid=[0-9]*' | cut -d= -f2"], { encoding: 'utf8' })
    for (const pid of (out.stdout || '').split('\n').map(s => s.trim()).filter(Boolean)) {
      try { process.kill(+pid, 'SIGKILL') } catch {}
    }
  } catch {}
  await sleep(1200)
  return (await httpGet(PORT_URL)) === 0
}

async function startDev() {
  if (!(await freePort())) throw new Error('не удалось освободить порт 3000')
  const log = fs.openSync('/tmp/v25_dev_shots.log', 'w')
  const child = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
  const t0 = Date.now()
  while (Date.now() - t0 < 180000) {
    if (await httpGet(PORT_URL) === 200) return child
    let alive = true
    try { process.kill(child.pid, 0) } catch { alive = false }
    if (!alive) break
    await sleep(800)
  }
  try { process.kill(-child.pid, 'SIGKILL') } catch {}
  throw new Error('dev-сервер не поднялся за 180 с (см. /tmp/v25_dev_shots.log)')
}

async function stopDev(child) {
  if (!child) return
  try { process.kill(-child.pid, 'SIGTERM') } catch {}
  for (let i = 0; i < 15; i++) {
    await sleep(500)
    if (await httpGet(PORT_URL) === 0) break
  }
  try { process.kill(-child.pid, 'SIGKILL') } catch {}
  await sleep(800)
  const still = await httpGet(PORT_URL)
  console.log(still === 0 ? '✓ dev-сервер остановлен (порт 3000 свободен)' : `✗ порт 3000 всё ещё отвечает (${still})`)
}

let failed = 0
function check(name, ok, extra = '') {
  if (!ok) failed++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

async function main() {
  let dev = null
  let browser = null
  try {
    dev = await startDev()
    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
    page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))

    await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await sleep(5000)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
    for (let i = 0; i < 240; i++) {
      const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' })
      if (ok) break
      await sleep(400)
    }
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    for (let i = 0; i < 250; i++) {
      if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
      await sleep(300)
    }
    console.log('✓ десант: приземление')
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      // убрать кулаки из кадра — дать пистолет (как v24_shots)
      g.player.inv.slots[0] = { weaponId: 'p92', mag: 15, att: [] }
      g.player.inv.activeSlot = 0
      g.player.switchTimer = 0
    })

    // ---------- 1. ФИЗИЧЕСКИЙ ПОДЪЁМ ПО ЛЕСТНИЦЕ (ввод W) ----------
    // база лестницы: север купола, z≈-441; лестница ведёт на юг
    // (к галерее), подъём 16.5 → 21.7 за 16 ступеней
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(-150, 16.5, -441); pl.grounded = true; pl.vel.set(0, 0, 0)
      pl.keys = {}
      pl.yaw = Math.PI // на юг — вверх по лестнице
      pl.pitch = 0.05
    })
    await sleep(600)
    await page.keyboard.down('w')
    let climbY = 0, climbZ = 0
    for (let i = 0; i < 90; i++) {
      await sleep(500)
      const p = await page.evaluate(() => {
        const pl = window.__gameRef.current.player
        return { y: +pl.pos.y.toFixed(2), z: +pl.pos.z.toFixed(1) }
      })
      climbY = p.y; climbZ = p.z
      if (climbY >= 21.5) break
    }
    await page.keyboard.up('w')
    check('лестница: физический подъём W — вышли на галерею (y≈21.7)',
      Math.abs(climbY - 21.7) < 0.3, `y=${climbY}, z=${climbZ}`)

    // с верха лестницы — вниз по маршу (север) + перила
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.yaw = 0 // на север — вниз по лестнице
      pl.pitch = -0.25
    })
    await sleep(1200)
    await page.screenshot({ path: '/home/z/my-project/download/v25_stairs_top.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v25_stairs_top.jpg (лестница с галереи)')

    // панорама с галереи после подъёма (юг): плато + корпус лаборатории
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.yaw = Math.PI
      pl.pitch = -0.05
    })
    await sleep(1200)
    await page.screenshot({ path: '/home/z/my-project/download/v25_gallery_climb.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v25_gallery_climb.jpg (с галереи после живого подъёма)')

    // ---------- 2. КУПОЛ СО ЩЕЛЬЮ (с галереи, азимут створки 0.9) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      // точка кольца на азимуте щели: купол + створка + мачта
      pl.pos.set(-150 + Math.cos(0.9) * 7.7, 21.7, -420 + Math.sin(0.9) * 7.7)
      pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = -150 - pl.pos.x, dz = -420 - pl.pos.z
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.38
    })
    await sleep(1500)
    await page.screenshot({ path: '/home/z/my-project/download/v25_dome_slit.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v25_dome_slit.jpg (купол: щель-створка + мачта)')

    // ---------- 3. ФИРМЕННЫЙ БИНОКЛЬ НА ГАЛЕРЕЕ ----------
    // светящийся лут на южной точке кольца (-150, -412.3)
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      // стоим на кольце чуть восточнее лута (азимут π/3)
      pl.pos.set(-150 + Math.cos(Math.PI / 3) * 7.7, 21.7, -420 + Math.sin(Math.PI / 3) * 7.7)
      pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = -150 - pl.pos.x, dz = -412.3 - pl.pos.z // на предмет
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = -0.34
    })
    await sleep(1500)
    await page.screenshot({ path: '/home/z/my-project/download/v25_binoc_pickup.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v25_binoc_pickup.jpg (бинокль «ЗЕНИТ-10» на галерее)')

    await browser.close()
    browser = null
  } finally {
    if (browser) { try { await browser.close() } catch {} }
    await stopDev(dev)
  }

  console.log(failed === 0 ? '\nВСЕ ДОПОЛНИТЕЛЬНЫЕ СЪЁМКИ v25 ПРОШЛИ ✓' : `\n✗ ПРОВАЛОВ: ${failed}`)
  process.exit(failed > 0 ? 1 : 0)
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
