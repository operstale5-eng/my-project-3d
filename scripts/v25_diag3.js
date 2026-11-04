// v25: диагностика №3 —почему купол не виден с уровня земли.
// Проверяем: frustum culling чанков (выключаем на кадр) + список
// статик-мешей с bounding sphere вокруг обсерватории.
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
async function startDev() {
  if (await httpGet(PORT_URL) === 200) {
    spawnSync('pkill', ['-f', 'next de[v] -p 3000'], { stdio: 'ignore' })
    spawnSync('pkill', ['-f', 'bun run de[v]'], { stdio: 'ignore' })
    await sleep(1500)
  }
  const log = fs.openSync('/tmp/v25_dev_diag3.log', 'w')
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
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.player.takeDamage = () => 0
      g.player.zoneDamage = () => {}
      g.player.inv.slots[0] = { weaponId: 'p92', mag: 15, att: [] }
      g.player.inv.activeSlot = 0
      g.player.switchTimer = 0
      if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4000 }
    })

    // ---- 150 м с юга, смотрим на купол ----
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-150, 16, -270); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0; pl.pitch = 0.06
    })
    await sleep(1500)

    // статик-меши: сколько, кто в радиусе 100 м от обсерватории, их сферы
    const statics = await page.evaluate(() => {
      const g = window.__gameRef.current
      const out = []
      g.scene.traverse(o => {
        if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
          const bs = o.geometry.boundingSphere
          if (bs) {
            const c = bs.center
            const d = Math.hypot(c.x + 150, c.z + 420)
            if (d - bs.radius < 100) {
              out.push({
                center: [c.x.toFixed(0), c.y.toFixed(0), c.z.toFixed(0)],
                r: +bs.radius.toFixed(0),
                verts: o.geometry.attributes.position.count,
                culled: o.frustumCulled,
                shadow: o.castShadow ? 1 : 0,
              })
            }
          }
        }
      })
      return out
    })
    console.log('статик-меши (сфера близка к обсерватории):', JSON.stringify(statics, null, 1))

    // полный рендер + frustumCulled=0 на ВСЕХ мешах сцены
    await page.evaluate(() => {
      const g = window.__gameRef.current
      g.renderScale = 1; g.applyRenderScale(); g.scaleTimer = 5
      g.scene.traverse(o => { if (o.isMesh) o.frustumCulled = false })
    })
    await sleep(900)
    await page.screenshot({ path: '/home/z/my-project/download/v25_diag_nocull.jpg', type: 'jpeg', quality: 88 })
    console.log('снимок: v25_diag_nocull.jpg (150 м, frustumCulled выключен)')

    await browser.close()
    browser = null
  } finally {
    if (browser) { try { await browser.close() } catch {} }
    await stopDev(dev)
  }
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
