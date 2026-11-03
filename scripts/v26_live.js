// ============================================================
// v26 «СОСНА»: живые проверки в браузере (Playwright).
// Геометрия санатория/мачете проверена юнит-тестами (test_v26.ts).
// Здесь: визуал + HUD + связка систем.
//  0. Dev-сервер: скрипт сам поднимает `bun run dev`, ждёт готовности
//     и ОСТАНАВЛИВАЕТ его в конце (никаких процессов-сирот)
//  1. Мир собирается без ошибок, десант
//  2. Санаторий: фирменный МЕДПАКЕТ на крыше-террасе, лодка у пирса
//  3. Снимки: панорама с воды (корпус+мост+пирс), колоннада,
//     променад с лестницей, крыша-терраса, беседка, карта, мачете
//  4. МАЧЕТЕ «ЛЕСНИК»: HUD в слоте 4, замах (cooldown), не стреляет
//  5. ФПС + ошибки страницы
// Скриншоты — download/v26_*.jpg. Запуск: bun scripts/v26_live.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'

const results = []
const errors = []
function check(name, ok, extra = '') {
  results.push({ name, ok })
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}

// ---------- жизненный цикл dev-сервера ----------
function httpGet(url) {
  return new Promise(resolve => {
    const req = http.get(url, res => { res.resume(); resolve(res.statusCode || 0) })
    req.on('error', () => resolve(0))
    req.setTimeout(3000, () => { req.destroy(); resolve(0) })
  })
}

function pkill(pattern) {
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
  const log = fs.openSync('/tmp/v26_dev_live.log', 'w')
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
  throw new Error('dev-сервер не поднялся за 180 с (см. /tmp/v26_dev_live.log)')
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

async function main() {
  let dev = null
  let browser = null
  try {
    // ---------- 0. dev-сервер ----------
    dev = await startDev()
    check('dev-сервер поднят (bun run dev :3000)', true)

    browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.on('pageerror', e => errors.push(String(e).slice(0, 250)))
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })

    await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await sleep(5000)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
    for (let i = 0; i < 240; i++) {
      const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' })
      if (ok) break
      await sleep(400)
    }
    check('матч стартовал (фаза самолёта)', await page.evaluate(() => window.__gameRef.current.phase) === 'plane')
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    for (let i = 0; i < 250; i++) {
      if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
      await sleep(300)
    }
    check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')

    // неуязвимость на время теста + прячем подсказку захвата мыши
    // (DOM-оверлей в центре кадра мешал дефектовке скриншотов)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      const style = document.createElement('style')
      style.textContent = '.snap-hide { display: none !important }'
      document.head.appendChild(style)
      const hide = () => {
        for (const d of document.querySelectorAll('div')) {
          if (d.childElementCount === 0 && d.textContent && d.textContent.includes('ЗАХВАТИТЬ МЫШЬ')) {
            // ровно 2 уровня: чёрная плашка + контейнер-оверлей (z-38)
            if (d.parentElement) d.parentElement.classList.add('snap-hide')
          }
        }
      }
      hide()
      setInterval(hide, 2000)
    })

    // ---------- 2. САНАТОРИЙ: фирменный лут + лодка ----------
    const medkitLoot = await page.evaluate(() => {
      const g = window.__gameRef.current
      const e = g.loot.entities.find(l => l.item.id === 'medkit' && l.alive && Math.hypot(l.pos.x - 142, l.pos.z - 195) < 8)
      return e ? { x: e.pos.x, y: e.pos.y, z: e.pos.z } : null
    })
    check('санаторий: фирменный МЕДПАКЕТ на крыше-террасе',
      !!medkitLoot && Math.hypot(medkitLoot.x - 142, medkitLoot.z - 195) < 2.5 && Math.abs(medkitLoot.y - 15.55) < 0.8,
      medkitLoot ? `(${medkitLoot.x.toFixed(1)}, ${medkitLoot.y.toFixed(1)}, ${medkitLoot.z.toFixed(1)})` : 'нет сущности у корпуса')

    const boat = await page.evaluate(() => {
      const g = window.__gameRef.current
      const v = g.vehicles.vehicles.find(v => v.kind === 'boat' && Math.hypot(v.pos.x - 250, v.pos.z - 202) < 6)
      return v ? { x: v.pos.x, z: v.pos.z } : null
    })
    check('санаторий: лодка у Т-головки пирса (250, 202)', !!boat,
      boat ? `(${boat.x.toFixed(1)}, ${boat.z.toFixed(1)})` : 'лодки нет')

    // туман (если есть) раздвигаем на кадр — паттерн v25
    const fogInfo = await page.evaluate(() => {
      const g = window.__gameRef.current
      const fog = g.scene.fog
      const out = { foggy: g.weather.foggy, near: fog && fog.near, far: fog && fog.far }
      if (fog) { fog.near = 2500; fog.far = 4000 }
      return out
    })
    console.log('погода (туман раздвинут для дальних кадров):', JSON.stringify(fogInfo))

    // ---------- a. ПАНОРАМА С ВОДЫ: корпус + мост + пирс ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(252, -1.25, 168); pl.vel.set(0, 0, 0); pl.grounded = false
      const dx = 140 - 252, dz = 195 - 168 // на корпус с воды (мост справа)
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.08
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v26_from_bay.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v26_from_bay.jpg (панорама с воды: корпус, колоннада, мост справа)')

    // ---------- b. КОЛОННАДА + ФОНТААН (парадный двор, 3/4 ракурс) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(186, 5.5, 170); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 145 - 186, dz = 195 - 170 // на фасад с СВ угла
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.1
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v26_colonnade.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v26_colonnade.jpg (колоннада + фонтан + парадная лестница, 3/4)')

    // ---------- c. ПРОМЕНАД: лестница + скамейки + пирс ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(191, 3.2, 195); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 240 - 191, dz = 195 - 195 // на восток: полка → пирс
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.03
    })
    await sleep(1600)
    await page.screenshot({ path: '/home/z/my-project/download/v26_promenade.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v26_promenade.jpg (полка променада → пирс → бухта)')

    // ---------- d. КРЫША-ТЕРРАСА: вид на бухту/мост/пирс ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(147, 15.3, 194); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 240 - 147, dz = 195 - 194
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = -0.13
    })
    await sleep(1500)
    const roofY = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('крыша-терраса: пол держит игрока (y≈15.3)', Math.abs(roofY - 15.3) < 0.35, `y=${roofY.toFixed(2)}`)
    await page.screenshot({ path: '/home/z/my-project/download/v26_roof_view.jpg', type: 'jpeg', quality: 78 })
    console.log('снимок: v26_roof_view.jpg (с восточного края крыши: променад → пирс → бухта → мост)')

    // ---------- e. БЕСЕДКА ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(146, 5.5, 226); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = 160 - 146, dz = 218 - 226
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.16
    })
    await sleep(1500)
    await page.screenshot({ path: '/home/z/my-project/download/v26_gazebo.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v26_gazebo.jpg (беседка на лужайке)')

    // ---------- f. КАРТА: Р-18 + «СОСНОВЫЙ» ----------
    await page.keyboard.press('KeyM')
    await sleep(1400)
    await page.screenshot({ path: '/home/z/my-project/download/v26_map.jpg', type: 'jpeg', quality: 76 })
    await page.keyboard.press('KeyM')
    console.log('снимок: v26_map.jpg (карта: Р-18 + САНАТОРИЙ «СОСНОВЫЙ»)')

    // ---------- g. МАЧЕТЕ «ЛЕСНИК» в руках ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.inv.slots[3] = { weaponId: 'machete', mag: 0, att: [] }
      pl.inv.activeSlot = 3
      pl.switchTimer = 0
      pl.pos.set(178, 5.5, 186); pl.grounded = true; pl.vel.set(0, 0, 0)
      const dx = 138 - 178, dz = 195 - 186 // корпус в кадре
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.1
      pl.hp = 100
    })
    await sleep(1600)
    const macheteHud = await page.evaluate(() => {
      const h = window.__gameRef.current.hudState()
      return { name: h.weaponName, mag: h.ammoMag, reserve: h.ammoReserve }
    })
    check('МАЧЕТЕ «ЛЕСНИК»: HUD в слоте 4 (без патронов)',
      macheteHud.name.includes('ЛЕСНИК') && macheteHud.mag === 0 && macheteHud.reserve === 0,
      `${macheteHud.name} ${macheteHud.mag}/${macheteHud.reserve}`)
    await page.screenshot({ path: '/home/z/my-project/download/v26_machete.jpg', type: 'jpeg', quality: 76 })
    console.log('снимок: v26_machete.jpg (мачете в руках, вид на корпус)')
    // замах: cooldown 0.62, выстрела нет (патронов и не надо)
    const swing = await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.fireCooldown = 0
      const fired = g.player.tryFire()
      return { fired, cd: g.player.fireCooldown }
    })
    check('МАЧЕТЕ: замах работает (tryFire → cd 0.62)', swing.fired === true && Math.abs(swing.cd - 0.62) < 1e-6,
      `fired=${swing.fired}, cd=${swing.cd}`)

    // ---------- h. ФПС + итог ----------
    await sleep(2500)
    const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
    check('ФПС в браузере (headless-софтрендер, порог 3)', fps > 3, `${fps.toFixed(1)}`)
    check('ошибок страницы нет', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : '')
  } finally {
    if (browser) { try { await browser.close() } catch {} }
    await stopDev(dev)
  }

  console.log()
  const failed = results.filter(r => !r.ok).length
  console.log(failed === 0 ? `ВСЕ ЖИВЫЕ ПРОВЕРКИ v26 ПРОШЛИ ✓ (${results.length})` : `ПРОВАЛЕНО: ${failed} из ${results.length}`)
  process.exit(failed === 0 ? 0 : 1)
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
