// ============================================================
// Быстрая проверка здоровья: dev-сервер + браузер + матч.
// Цель: доказать, что игра цела (после перезапуска песочницы
// процесс сервера умер — отсюда «висящая Z» в предпросмотре).
// Запуск: bun scripts/health_check.js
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
  const log = fs.openSync('/tmp/health_dev.log', 'w')
  const child = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
  const t0 = Date.now()
  while (Date.now() - t0 < 180000) {
    if (await httpGet(PORT_URL) === 200) return child
    await sleep(800)
  }
  throw new Error('dev не поднялся')
}

async function main() {
  let dev = null
  try {
    dev = await startDev()
    check('dev-сервер поднялся (HTTP 200)', true)
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    const errors = []
    page.on('pageerror', e => errors.push(String(e).slice(0, 250)))
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)) })
    await page.goto(PORT_URL, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await sleep(5000)
    const menuUp = await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).isVisible().catch(() => false)
    check('меню: кнопка «НАЧАТЬ МАТЧ» на месте', menuUp)
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
    for (let i = 0; i < 240; i++) {
      if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
      await sleep(400)
    }
    check('матч: фаза «самолёт»', await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane')
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    for (let i = 0; i < 250; i++) {
      if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
      await sleep(300)
    }
    check('десант: приземление', await page.evaluate(() => window.__gameRef.current.player.state) === 'ground')
    const info = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        pos: { x: +g.player.pos.x.toFixed(1), y: +g.player.pos.y.toFixed(1), z: +g.player.pos.z.toFixed(1) },
        hp: g.player.hp,
        bots: g.bots.bots.length,
        sceneKids: g.scene.children.length,
        matchTime: +g.matchTime.toFixed(1),
      }
    })
    check('мир: сцена собрана, боты на месте', info.sceneKids > 50 && info.bots > 0,
      `scene=${info.sceneKids}, ботов=${info.bots}, pos=(${info.pos.x}, ${info.pos.y}, ${info.pos.z})`)
    await page.screenshot({ path: '/tmp/health.jpg', type: 'jpeg', quality: 78 })
    check('рендер: скриншот снят', fs.existsSync('/tmp/health.jpg') && fs.statSync('/tmp/health.jpg').size > 30000,
      `${Math.round(fs.statSync('/tmp/health.jpg').size / 1024)} КБ`)
    check('консоль: 0 ошибок страницы', errors.length === 0, errors.slice(0, 3).join(' | ') || 'чисто')
    await browser.close()
  } catch (e) {
    check('неожиданный сбой', false, String(e).slice(0, 300))
  } finally {
    if (dev) { try { process.kill(-dev.pid, 'SIGTERM') } catch {} }
  }
  const ok = results.filter(r => r.ok).length
  console.log(`\n=== HEALTH: ${ok}/${results.length} ===`)
  process.exit(results.every(r => r.ok) ? 0 : 1)
}
main()
