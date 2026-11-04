// ============================================================
// v30 «ВЕТЕР»: пересъём ряда турбин с запада (вдоль оси ряда)
// + контрольный VLM-кадр с флагмана (лестница в кадре).
// Запуск: bun scripts/v30_reshoot.js
// ============================================================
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
  if (!(await freePort())) throw new Error('порт 3000 не освободился')
  const log = fs.openSync('/tmp/v30_dev2.log', 'w')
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
    const errors = []
    page.on('pageerror', e => errors.push(String(e).slice(0, 250)))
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

    // ряд с запада: (-90, 10.2, -540), взгляд на ВС (вдоль ряда)
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-90, 10.6, -540); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = -1.28; pl.pitch = 0.10
    })
    await sleep(1000)
    await page.screenshot({ path: '/home/z/my-project/download/v30_row_wide.jpg', type: 'jpeg', quality: 80 })
    console.log('снимок: v30_row_wide.jpg (ряд 5 турбин с запада, вдоль оси)')

    // флагман крупно: с юго-запада — лестница-винт в кадре
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(20, 13.3, -520); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0.86; pl.pitch = 0.42
    })
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v30_flagship.jpg', type: 'jpeg', quality: 80 })
    console.log('снимок: v30_flagship.jpg (флагман Т3: винтовая лестница, площадка)')

    // закатный вид с платформы (v29 солнышко + силуэты турбин)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 610
      const pl = g.player
      pl.pos.set(42, 39.65, -547); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 1.29; pl.pitch = -0.02
    })
    await sleep(1100)
    await page.screenshot({ path: '/home/z/my-project/download/v30_golden.jpg', type: 'jpeg', quality: 80 })
    console.log('снимок: v30_golden.jpg (золотой час с площадки 26.4 м)')

    check: {
      const fps = await page.evaluate(() => window.__gameRef.current.fpsAvg)
      console.log(`ФПС: ${fps.toFixed(1)}, ошибок: ${errors.length}`)
    }
    await browser.close()
  } finally {
    await stopDev(dev)
  }
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
