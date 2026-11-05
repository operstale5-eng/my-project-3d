// ============================================================
// v33: ЭМПИРИКА фонарика — дифф яркости стены с фонарём ВЫКЛ/ВКЛ.
// Стоим в 6 м от белой стены наоса ночью; два снимка; Python
// потом сравнит центр. Запуск: bun scripts/v33_flash_probe.js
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
async function main() {
  let dev = null
  try {
    if (await httpGet(PORT_URL) !== 200) {
      pkill('next de[v] -p 3000'); pkill('bun run de[v]'); await sleep(1500)
      const log = fs.openSync('/tmp/v33_probe.log', 'w')
      dev = spawn('bun', ['run', 'dev'], { cwd: ROOT, detached: true, stdio: ['ignore', log, log] })
      const t0 = Date.now()
      while (Date.now() - t0 < 180000) { if (await httpGet(PORT_URL) === 200) break; await sleep(800) }
    }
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
    // ночь; стоим в 6 м к СЕВЕРУ от южной стены наоса (стена z=-360+4.5=-355.5)
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.matchTime = 460
      if (g.flashlight) g.toggleFlashlight()
      const pl = g.player
      pl.pos.set(-30, 12.2, -349.5); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = Math.atan2(-0, -6)
      pl.pitch = 0
      g.update()
    })
    await sleep(900)
    await page.screenshot({ path: '/tmp/v33_probe_off.jpg', type: 'jpeg', quality: 90 })
    await page.evaluate(() => { window.__gameRef.current.toggleFlashlight(); window.__gameRef.current.update() })
    await sleep(900)
    await page.screenshot({ path: '/tmp/v33_probe_on.jpg', type: 'jpeg', quality: 90 })
    const info = await page.evaluate(() => {
      const g = window.__gameRef.current
      return {
        inten: g.flashSpot.intensity,
        pos: g.flashSpot.position.toArray().map(v => +v.toFixed(1)),
        tgt: g.flashSpot.target.position.toArray().map(v => +v.toFixed(1)),
        dist: +g.flashSpot.distance.toFixed(1),
        angle: +g.flashSpot.angle.toFixed(3),
        decay: g.flashSpot.decay,
        inScene: !!g.flashSpot.parent,
        quality: g.settings.quality,
      }
    })
    console.log('spot:', JSON.stringify(info))
    await browser.close()
  } finally {
    if (dev) { try { process.kill(-dev.pid, 'SIGTERM') } catch {} }
    pkill('next de[v] -p 3000'); pkill('bun run de[v]')
    await sleep(1200)
  }
}
main()
