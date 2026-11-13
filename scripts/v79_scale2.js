// v79_scale2.js — размер солдата в пикселях (каркас v79_tracks, без телепортов)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(15000)
  console.log('A: loaded')
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  console.log('B: clicked')
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => {
      const g = window.__gameRef?.current
      return g && g.bots.bots[0] && g.bots.bots[0].mesh.userData.soldier ? true : false
    })
    if (ok) break
    await sleep(300)
  }
  console.log('C: soldiers ready')
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const V = g.player.pos.constructor
    const out = []
    for (const b of g.bots.bots) {
      const s = b.mesh.userData.soldier
      if (!s || s.current !== 'aim') continue
      const m = b.mesh
      m.updateMatrixWorld(true)
      const px = name => {
        const o = m.getObjectByName(name)
        if (!o) return null
        const p = o.getWorldPosition(new V()).project(g.camera)
        return { x: +(p.x * 512 + 512).toFixed(0), y: +(-p.y * 288 + 288).toFixed(0) }
      }
      const head = px('mixamorigHead'), foot = px('mixamorigLeftFoot'), hips = px('mixamorigHips')
      if (!head || !foot) continue
      if (Math.abs(head.x - 512) > 420) continue // за кадром
      const meshInfo = []
      m.traverse(o => { if (o.isSkinnedMesh) meshInfo.push(o.scale.toArray().map(v => +v.toFixed(4))) })
      out.push({
        id: b.id,
        px: { head, foot, hips },
        heightPx: +(foot.y - head.y).toFixed(0),
        meshScales: meshInfo,
      })
      if (out.length >= 3) break
    }
    return { count: out.length, samples: out, camY: +g.camera.position.y.toFixed(1) }
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log(JSON.stringify(r, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FATAL', String(e).slice(0, 300)); process.exit(1) })
