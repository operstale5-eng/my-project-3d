// v66_diag_safe.js — диагностика «невидимого сейфа» ЩИТОВОЙ:
// ставим камеру в 2 м к востоку от сейфа, снимаем, рейкастим из
// глаза к сейфу — какой МЕШ первый на луче (если не сам сейф).
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'; p.hp = 100
    g.debugSkipRender = true
    g.matchTime = 210
    p.pos.set(478, 10.5, 428)
  })
  await sleep(1500)
  await page.evaluate(() => {
    const cv = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => cv, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(470.2, 11.9, 433.5)
    p.yaw = Math.PI / 2   // строго на запад
    p.pitch = -0.12
    g.debugSkipRender = false
  })
  await sleep(3000)
  await page.screenshot({ path: 'download/v66/v66_diag_safe.jpg', quality: 90, type: 'jpeg' })
  const diag = await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    const THREE = window.__THREE__
    const cam = g.camera
    const safe = window.__safes.find(s => Math.abs(s.x - 468) < 0.3 && Math.abs(s.z - 433.5) < 0.3)
    const out = {
      playerPos: { x: +p.pos.x.toFixed(2), y: +p.pos.y.toFixed(2), z: +p.pos.z.toFixed(2) },
      camPos: cam ? { x: +cam.position.x.toFixed(2), y: +cam.position.y.toFixed(2), z: +cam.position.z.toFixed(2) } : null,
      safe: safe ? { x: safe.x, y: safe.y, z: safe.z, dial: safe.dial } : null,
      hits: [],
    }
    if (cam && safe && THREE) {
      const target = new THREE.Vector3(468, 11.2, 433.5)
      const dir = target.clone().sub(cam.position).normalize()
      const ray = new THREE.Raycaster(cam.position, dir, 0.1, 50)
      const hits = ray.intersectObjects(g.scene.children, true)
      for (const h of hits.slice(0, 6)) {
        const nm = h.object.name || ''
        out.hits.push({
          dist: +h.distance.toFixed(2),
          mesh: nm || h.object.type,
          mat: h.object.material && h.object.material.color ? '#' + h.object.material.color.getHexString() : '?',
          geo: h.object.geometry && h.object.geometry.boundingBox ? 'bbox' : (h.object.geometry ? h.object.geometry.type : '?'),
          scale: h.object.scale ? [+h.object.scale.x.toFixed(2), +h.object.scale.y.toFixed(2), +h.object.scale.z.toFixed(2)] : null,
          pos: [+h.object.position.x.toFixed(1), +h.object.position.y.toFixed(1), +h.object.position.z.toFixed(1)],
          parent: h.object.parent ? h.object.parent.type : '?',
        })
      }
    }
    return out
  })
  console.log(JSON.stringify(diag, null, 1))
  await browser.close()
}
main().catch(e => { console.error('CRASH', e); process.exit(2) })
