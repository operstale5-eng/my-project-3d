// v61_dbg_shots.js — отладка съёмки: логирует состояние на каждом шаге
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
    g.debugSkipRender = false
    p.inv.slots[0] = { weaponId: 'flare', mag: 1, att: [] }
    p.inv.ammo.flare = 3
    p.switchSlot(0)
    p.pitch = 0.42
    p.yaw = 0.2
  })
  await sleep(700)
  const fired = await page.evaluate(() => { window.__gameRef.current.player.tryFire(); return window.__gameRef.current.flares.length })
  console.log('FIRE: flares =', fired)
  await sleep(420)
  const st1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const f = g.flares[0]
    if (!f) return null
    const eye = g.player.pos.clone(); eye.y += 1.6
    const d = f.mesh.position.clone().sub(eye); const len = d.length()
    g.player.yaw = Math.atan2(-d.x, -d.z)
    g.player.pitch = Math.asin(Math.max(-1, Math.min(1, d.y / len)))
    return { d: Math.round(len), y: Math.round(f.mesh.position.y), life: f.life.toFixed(1) }
  })
  console.log('STAR:', JSON.stringify(st1))
  await sleep(250)
  await page.screenshot({ path: 'download/v61/v61_star.jpg', quality: 72, type: 'jpeg' })
  // маяк
  let beacon = null
  for (let i = 0; i < 30; i++) { await sleep(500); beacon = await page.evaluate(() => { const f = window.__gameRef.current.flares[0]; return f ? { burnT: f.burnT } : null }); if (beacon && beacon.burnT >= 0) break }
  console.log('BEACON:', JSON.stringify(beacon))
  const st2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const f = g.flares[0]
    if (!f) return null
    const px = f.mesh.position.x - 9, pz = f.mesh.position.z - 4
    g.player.pos.set(px, window.__terr(px, pz) + 0.1, pz)
    const eye = g.player.pos.clone(); eye.y += 1.6
    const d = f.mesh.position.clone().sub(eye); const len = Math.max(0.001, d.length())
    g.player.yaw = Math.atan2(-d.x, -d.z)
    g.player.pitch = Math.asin(Math.max(-1, Math.min(1, d.y / len)))
    return { d: Math.round(len), burnT: f.burnT.toFixed(1), flY: Math.round(f.mesh.position.y), plY: Math.round(g.player.pos.y) }
  })
  console.log('BEACON AIM:', JSON.stringify(st2))
  await sleep(700)
  await page.screenshot({ path: 'download/v61/v61_beacon.jpg', quality: 72, type: 'jpeg' })
  // ящик
  let box = null
  for (let i = 0; i < 110; i++) { await sleep(700); box = await page.evaluate(() => { const b = window.__gameRef.current.airdrop2box; return b ? { landed: b.landed, y: Math.round(b.pos.y) } : null }); if (box && box.landed) break }
  console.log('BOX:', JSON.stringify(box))
  const st3 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.airdrop2box
    if (!b) return null
    const px = b.pos.x - 13, pz = b.pos.z
    g.player.pos.set(px, window.__terr(px, pz) + 0.1, pz)
    g.player.hp = 100
    const eye = g.player.pos.clone(); eye.y += 1.6
    const d = b.pos.clone().sub(eye); const len = Math.max(0.001, d.length())
    g.player.yaw = Math.atan2(-d.x, -d.z)
    g.player.pitch = Math.asin(Math.max(-1, Math.min(1, d.y / len)))
    return { d: Math.round(len), pitch: g.player.pitch.toFixed(2), boxY: Math.round(b.pos.y), plY: Math.round(g.player.pos.y) }
  })
  console.log('BOX AIM:', JSON.stringify(st3))
  await sleep(900)
  await page.screenshot({ path: 'download/v61/v61_crate.jpg', quality: 72, type: 'jpeg' })
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
