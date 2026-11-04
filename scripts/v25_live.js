// ============================================================
// v25 «ЗЕНИТ»: живые проверки в браузере (Playwright).
// Геометрия обсерватории/лестницы/бот-дропов проверена юнит-тестами
// (scripts/test_v25.ts). Здесь: визуал + HUD + связка систем.
//  0. Dev-сервер: скрипт сам поднимает `bun run dev`, ждёт готовности
//     и ОСТАНАВЛИВАЕТ его в конце (никаких процессов-сирот)
//  1. Мир собирается без ошибок, десант
//  2. Обсерватория «ЗЕНИТ»: фирменный бинокль на галерее,
//     пол кольца-галереи держит игрока (y≈21.7)
//  3. Снимки: дальний вид с куполом, купол+лестница, вид с галереи,
//     карта (Р-17 + «ЗЕНИТ»), АКС-74У, бинокль в ADS с сеткой
//  4. АКС-74У «КСЮХА»: HUD + выстрел списывает патрон
//  5. Бинокль «ЗЕНИТ-10»: сетка при ADS, НЕ стреляет
//  6. ФПС + ошибки страницы
// Скриншоты — download/v25_*.jpg. Запуск: bun scripts/v25_live.js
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
  const log = fs.openSync('/tmp/v25_dev_live.log', 'w')
  const child = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
  const t0 = Date.now()
  while (Date.now() - t0 < 180000) {
    if (await httpGet(PORT_URL) === 200) return child
    // процесс мог упасть (например, порт так и не освободился)
    let alive = true
    try { process.kill(child.pid, 0) } catch { alive = false }
    if (!alive) break
    await sleep(800)
  }
  try { process.kill(-child.pid, 'SIGKILL') } catch {}
  throw new Error('dev-сервер не поднялся за 180 с (см. /tmp/v25_dev_live.log)')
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

    // неуязвимость на время теста
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
    })

    // ---------- 2. ОБСЕРВАТОРИЯ «ЗЕНИТ» ----------
    // фирменный бинокль: гарантированный лут на южной точке галереи
    const binocLoot = await page.evaluate(() => {
      const g = window.__gameRef.current
      const e = g.loot.entities.find(l => l.item.id === 'binoc' && l.alive)
      return e ? { x: e.pos.x, y: e.pos.y, z: e.pos.z } : null
    })
    check('обсерватория: фирменный бинокль заспавнен на галерее',
      !!binocLoot && Math.hypot(binocLoot.x + 150, binocLoot.z + 412.3) < 2.5 && Math.abs(binocLoot.y - 21.9) < 0.8,
      binocLoot ? `(${binocLoot.x.toFixed(1)}, ${binocLoot.y.toFixed(1)}, ${binocLoot.z.toFixed(1)})` : 'нет сущности')

    // ---------- a. ДАЛЬНИЙ ВИД: купол с ~300 м ----------
    // туман (если есть) раздвигаем на кадр — паттерн v24_shots
    const fogInfo = await page.evaluate(() => {
      const g = window.__gameRef.current
      const fog = g.scene.fog
      const out = { foggy: g.weather.foggy, near: fog && fog.near, far: fog && fog.far }
      if (fog) { fog.near = 2500; fog.far = 4000 }
      return out
    })
    console.log('погода (туман раздвинут для дальних кадров):', JSON.stringify(fogInfo))
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-450, 10, -380); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = -150 - (-450), dz = -420 - (-380) // на купол (~303 м)
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.05
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v25_observatory_far.jpg', type: 'jpeg', quality: 74 })
    console.log('снимок: v25_observatory_far.jpg (холм + белый купол с ~300 м)')

    // ---------- b. КУПОЛ + ЛЕСТНИЦА + ГАЛЕРЕЯ ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-133, 16.5, -434); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = -150 - (-133), dz = -420 - (-434) // с СВ: лестница слева, купол в центре
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.22
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v25_dome_close.jpg', type: 'jpeg', quality: 74 })
    console.log('снимок: v25_dome_close.jpg (купол + внешняя лестница + галерея)')

    // ---------- c. ВИД С ГАЛЕРЕИ (северная точка кольца, взгляд на юг) ----------
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-150, 21.7, -427.7); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.PI // на юг
      pl.pitch = -0.08
    })
    await sleep(1500)
    const galY = await page.evaluate(() => window.__gameRef.current.player.pos.y)
    check('галерея: пол кольца держит игрока (y≈21.7)', Math.abs(galY - 21.7) < 0.3, `y=${galY.toFixed(2)}`)
    await page.screenshot({ path: '/home/z/my-project/download/v25_gallery_view.jpg', type: 'jpeg', quality: 74 })
    console.log('снимок: v25_gallery_view.jpg (с кольца-галереи, юг)')

    // ---------- d. КАРТА: Р-17 + «ЗЕНИТ» ----------
    await page.keyboard.press('KeyM')
    await sleep(1400)
    await page.screenshot({ path: '/home/z/my-project/download/v25_map.jpg', type: 'jpeg', quality: 74 })
    await page.keyboard.press('KeyM')
    console.log('снимок: v25_map.jpg (карта: Р-17 + «ЗЕНИТ» на СЗ)')

    // ---------- e. АКС-74У «КСЮХА» ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.inv.slots[0] = { weaponId: 'aks74u', mag: 30, att: [] }
      pl.inv.activeSlot = 0
      pl.inv.ammo['545'] = 90
      pl.switchTimer = 0
      // плато южнее купола: viewmodel + купол в кадре
      pl.pos.set(-150, 16.5, -396); pl.grounded = true; pl.vel.set(0, 0, 0)
      pl.yaw = 0 // на север, к куполу
      pl.pitch = 0.12
      pl.hp = 100
    })
    await sleep(1600)
    const aksHud = await page.evaluate(() => {
      const h = window.__gameRef.current.hudState()
      return { name: h.weaponName, mag: h.ammoMag, reserve: h.ammoReserve }
    })
    check('АКС-74У «КСЮХА»: HUD + магазин 30/90', aksHud.name.includes('КСЮХА') && aksHud.mag === 30 && aksHud.reserve === 90,
      `${aksHud.name} ${aksHud.mag}/${aksHud.reserve}`)
    await page.screenshot({ path: '/home/z/my-project/download/v25_aks74u.jpg', type: 'jpeg', quality: 74 })
    console.log('снимок: v25_aks74u.jpg (КСЮХА в руках, от бедра)')
    const aksShot = await page.evaluate(() => {
      const g = window.__gameRef.current
      const fired = g.player.tryFire()
      return { fired, mag: g.player.inv.slots[0].mag }
    })
    check('КСЮХА: выстрел ушёл, магазин 29', aksShot.fired && aksShot.mag === 29, `mag=${aksShot.mag}`)

    // ---------- f. БИНОКЛЬ «ЗЕНИТ-10» В ADS ----------
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.inv.slots[0] = { weaponId: 'binoc', mag: 0, att: [] }
      pl.inv.activeSlot = 0
      pl.switchTimer = 0
      pl.fireCooldown = 0
      // та же дальняя точка: купол в круге ×9
      pl.pos.set(-450, 10, -380); pl.grounded = true; pl.vel.set(0, 0, 0)
      const dx = -150 - (-450), dz = -420 - (-380)
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.05
      pl.ads = true // ПКМ: оптика
    })
    await sleep(2000) // FOV/модель плавно едут в ADS
    const binocHud = await page.evaluate(() => {
      const h = window.__gameRef.current.hudState()
      return { name: h.weaponName, binoc: h.binoc, scoped: h.scoped, fire: window.__gameRef.current.player.tryFire() }
    })
    check('бинокль: сетка при ADS (binoc=true, scoped=false)', binocHud.binoc === true && binocHud.scoped === false,
      `${binocHud.name}, binoc=${binocHud.binoc}`)
    check('бинокль: tryFire → false (не стреляет)', binocHud.fire === false)
    await page.screenshot({ path: '/home/z/my-project/download/v25_binoc_ads.jpg', type: 'jpeg', quality: 74 })
    console.log('снимок: v25_binoc_ads.jpg (сетка «ЗЕНИТ-10 · ×10», купол в круге)')
    await page.evaluate(() => { window.__gameRef.current.player.ads = false })

    // ---------- 6. ФПС + ошибки ----------
    await sleep(4000)
    const fps = await page.evaluate(() => window.__gameRef.current.hudState().fps)
    check('ФПС в игре (софтверный рендер)', fps > 4, `${fps} fps`)
    check('ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | ') || '—')

    await browser.close()
    browser = null
  } finally {
    if (browser) { try { await browser.close() } catch {} }
    await stopDev(dev)
  }

  const fails = results.filter(r => !r.ok).length
  console.log(fails === 0 ? '\nВСЕ ЖИВЫЕ ТЕСТЫ v25 ПРОШЛИ ✓' : `\n✗ ПРОВАЛОВ: ${fails}`)
  process.exit(fails > 0 ? 1 : 0)
}

main().catch(e => { console.error('CRASH:', e); process.exit(2) })
