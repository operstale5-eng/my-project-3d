// v61_dbg3.js — проекция маяка в NDC: в кадре он или нет
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { const g = window.__gameRef.current; g.jumpFromPlane(); g.player.pitch = -0.9 })
  await sleep(3500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(139, window.__terr(139, 522) + 0.1, 522)
    p.hp = 100
    g.debugSkipRender = true
    p.inv.slots[0] = { weaponId: 'flare', mag: 1, att: [] }
    p.inv.ammo.flare = 3
    p.switchSlot(0)
    p.pitch = 0.42
    p.yaw = 0.2
  })
  await sleep(900)
  await page.evaluate(() => window.__gameRef.current.player.tryFire())
  let beacon = null
  for (let i = 0; i < 60; i++) { await sleep(500); beacon = await page.evaluate(() => { const f = window.__gameRef.current.flares[0]; return f ? { burnT: +f.burnT.toFixed(1), x: Math.round(f.mesh.position.x), z: Math.round(f.mesh.position.z), y: Math.round(f.mesh.position.y) } : null }); if (beacon && beacon.burnT >= 0) break }
  console.log('BEACON:', JSON.stringify(beacon))
  const proj = await page.evaluate(() => {
    const g = window.__gameRef.current
    const f = g.flares[0]
    if (!f) return null
    const px = f.mesh.position.x - 9, pz = f.mesh.position.z - 5
    g.player.pos.set(px, window.__terr(px, pz) + 0.1, pz)
    const eye = g.player.pos.clone(); eye.y += 1.6
    const d = f.mesh.position.clone().sub(eye); const len = Math.max(0.001, d.length())
    g.player.yaw = Math.atan2(-d.x, -d.z)
    g.player.pitch = Math.asin(Math.max(-1, Math.min(1, d.y / len)))
    g.debugSkipRender = false
    // ждём 2 кадра рендера и проверяем проекцию
    return new Promise(res => setTimeout(() => {
      const cam = g.camera
      const cy = Math.cos(g.player.pitch), sy = Math.sin(g.player.pitch), cyw = Math.cos(g.player.yaw), syw = Math.sin(g.player.yaw); const camDir = { x: -syw * cy, y: sy, z: -cyw * cy }
      const rel = f.mesh.position.clone().sub(cam.position); const x2 = rel.x, y2 = rel.y, z2 = rel.z; const yaw = g.player.yaw, pitch = g.player.pitch; const c1 = Math.cos(yaw), s1 = Math.sin(yaw), c2 = Math.cos(pitch), s2 = Math.sin(pitch); const vx = x2 * (-s1) + y2 * 0 + z2 * (-c1); const vy0 = x2 * c1 + z2 * (-s1); const vy = y2 * c2 - (-vy0) * s2; const vz = y2 * s2 + vy0 * c2; const v = { x: vx / (Math.abs(vz) < 0.001 ? 0.001 : vz) * (1280/720) / (2 * Math.tan(cam.fov * Math.PI / 360)) * 2, y: vy / (Math.abs(vz) < 0.001 ? 0.001 : vz) / (2 * Math.tan(cam.fov * Math.PI / 360)) * 2, z: vz }
      const fl = g.flares[0]
      res({
        inView: Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1,
        ndc: { x: +v.x.toFixed(2), y: +v.y.toFixed(2), z: +v.z.toFixed(2) },
        px: { x: Math.round((v.x + 1) / 2 * 1280), y: Math.round((1 - v.y) / 2 * 720) },
        camDir: { x: +camDir.x.toFixed(2), y: +camDir.y.toFixed(2), z: +camDir.z.toFixed(2) },
        dirTo: { x: +(d.x / len).toFixed(2), y: +(d.y / len).toFixed(2), z: +(d.z / len).toFixed(2) },
        burnT: fl ? +fl.burnT.toFixed(1) : 'gone',
        dist: Math.round(len),
      })
    }, 1200))
  })
  console.log('PROJ:', JSON.stringify(proj))
  await page.screenshot({ path: 'download/v61/v61_beacon_dbg.jpg', quality: 72, type: 'jpeg' })
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
