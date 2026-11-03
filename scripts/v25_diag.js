// v25: диагностика дальнего вида на обсерваторию — рендерится ли купол
// с ~300 м (raycast из камеры + снятие сверху). Запуск: bun scripts/v25_diag.js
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
function pkill(pattern) {
  spawnSync('pkill', ['-f', pattern], { stdio: 'ignore' })
}
async function freePort() {
  if (await httpGet(PORT_URL) !== 200) return true
  pkill('next de[v] -p 3000'); pkill('bun run de[v]')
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
  if (!(await freePort())) throw new Error('порт не освободился')
  const log = fs.openSync('/tmp/v25_dev_diag.log', 'w')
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
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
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

    // ---- телепорт на дальнюю точку, читаем состояние камеры ----
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-450, 10, -380); pl.vel.set(0, 0, 0); pl.grounded = true
      const dx = -150 - (-450), dz = -420 - (-380)
      pl.yaw = Math.atan2(-dx, -dz)
      pl.pitch = 0.05
    })
    await sleep(2000)
    const cam = await page.evaluate(() => {
      const g = window.__gameRef.current
      const c = g.camera
      const pl = g.player
      return {
        pos: { x: +c.position.x.toFixed(1), y: +c.position.y.toFixed(1), z: +c.position.z.toFixed(1) },
        player: { x: +pl.pos.x.toFixed(1), y: +pl.pos.y.toFixed(1), z: +pl.pos.z.toFixed(1), yaw: +pl.yaw.toFixed(3), pitch: +pl.pitch.toFixed(3), state: pl.state },
      }
    })
    console.log('камера/игрок:', JSON.stringify(cam))

    // ---- raycast из камеры точно на центр купола ----
    const ray1 = await page.evaluate(() => {
      const g = window.__gameRef.current
      const THREE = window.__THREE__ // может не быть — fallback ниже
      return null
    }).catch(() => null)
    // THREE в замыкании модуля недоступен — используем конструктор через geometry?
    // Проще: проверим видимость через bounding box мешей сцены относительно камеры.
    const vis = await page.evaluate(() => {
      const g = window.__gameRef.current
      const cam = g.camera
      // ищем в сцене меши вблизи обсерватории (-150,-420): обходом дерева
      const found = []
      const walk = (obj) => {
        if (!obj) return
        if (obj.isMesh || obj.isLineSegments) {
          const p = obj.getWorldPosition ? obj.getWorldPosition(new (obj.position.constructor)(0, 0, 0)) : null
          if (p && Math.hypot(p.x + 150, p.z + 420) < 60) {
            found.push({
              pos: [p.x.toFixed(1), p.y.toFixed(1), p.z.toFixed(1)],
              visible: obj.visible,
              culled: obj.frustumCulled,
              verts: obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position ? obj.geometry.attributes.position.count : 0,
            })
          }
        }
        if (obj.children) obj.children.forEach(walk)
      }
      walk(g.scene)
      return { camPos: [cam.position.x.toFixed(1), cam.position.y.toFixed(1), cam.position.z.toFixed(1)], meshes: found.slice(0, 40), total: found.length }
    })
    console.log('меши в радиусе 60 м от обсерватории:', vis.total)
    console.log(JSON.stringify(vis.meshes, null, 1).slice(0, 2500))

    // ---- снимок сверху над куполом (купол под камерой) ----
    await page.evaluate(() => {
      const pl = window.__gameRef.current.player
      pl.pos.set(-150, 60, -420); pl.vel.set(0, 0, 0); pl.grounded = true
      pl.yaw = 0; pl.pitch = -1.4
    })
    await sleep(1800)
    await page.screenshot({ path: '/home/z/my-project/download/v25_diag_topdown.jpg', type: 'jpeg', quality: 80 })
    console.log('снимок: v25_diag_topdown.jpg')

    await browser.close()
    browser = null
  } finally {
    if (browser) { try { await browser.close() } catch {} }
    await stopDev(dev)
  }
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
