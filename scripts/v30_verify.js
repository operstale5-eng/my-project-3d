// v30: проверка реального существования площадки/лестницы в живой игре
// (сброс игрока с высоты + запрос мешей сцены у T3)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const { spawn, spawnSync } = require('child_process')
const http = require('http')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

const ROOT = '/home/z/my-project'
const PORT_URL = 'http://localhost:3000'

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
  if (!(await freePort())) throw new Error('порт не освободился')
  const log = fs.openSync('/tmp/v30_dev4.log', 'w')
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
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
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
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.weather.foggy = false
      g.weather.active = false
    })

    // RAF в headless не тикает без кадров — форсируем рендер
    // мини-скриншотами
    async function forceFrames(n) {
      for (let i = 0; i < n; i++) {
        await page.screenshot({ path: '/tmp/v30_force.jpg', type: 'jpeg', quality: 30 })
        await sleep(220)
      }
    }

    // 1. СБРОС на площадку сверху (state=ground, grounded=false —
    //    без автопарашюта freefall): должны остановиться на 39.4
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(42, 41.5, -547.5); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = false
    })
    await forceFrames(8)
    const drop = await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      return { y: +pl.pos.y.toFixed(2), state: pl.state }
    })
    console.log(`СБРОС на площадку: y=${drop.y}, state=${drop.state} (ожидание 39.4)`)

    // 2. СБРОС на середину лестницы (22-я ступень ~ 13+13.2=26.2,
    //    угол A0+21*DA): должны поймать ступень
    await page.evaluate(() => {
      const g = window.__gameRef.current
      const pl = g.player
      const a = Math.PI / 2 + 0.35 + 21 * (Math.PI * 3 / 44)
      pl.pos.set(42 + Math.cos(a) * 2.8, 28, -550 + Math.sin(a) * 2.8)
      pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = false
    })
    await forceFrames(8)
    const drop2 = await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      return { y: +pl.pos.y.toFixed(2) }
    })
    console.log(`СБРОС на лестницу (ст.22): y=${drop2.y} (ожидание ~26.2)`)

    // 3. Роторы: позиция/высота
    const rot = await page.evaluate(() => {
      const g = window.__gameRef.current
      return g.world.turbines.map(t => ({
        x: +t.position.x.toFixed(0), y: +t.position.y.toFixed(1), z: +t.position.z.toFixed(0),
        spin: +(t.userData.spin || 0).toFixed(2),
      }))
    })
    console.log('Роторы:', JSON.stringify(rot))

    await browser.close()
  } finally {
    await stopDev(dev)
  }
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
