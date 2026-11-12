// v78_ultimatum.js — красная плоскость в scene vs в группе сияния, ОДНОВРЕМЕННО
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(18000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 150; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.weather.seed = 1 })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340; g.player.yaw = Math.PI; g.player.pitch = 0.12
    g.update()
  })
  await sleep(1500)
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const out = {}
    const meteo = w.meteorPool[0].mesh
    const V = g.player.pos.constructor
    // 1: красная плоскость прямо в scene, в 60 м перед камерой (крупная)
    const matA = new meteo.material.constructor({ color: 0xff0000 })
    const pA = new meteo.constructor(meteo.geometry, matA)
    pA.scale.set(4, 20, 1)   // 440×100
    const dir = new V(0, 0, -1).applyQuaternion(g.camera.quaternion)
    pA.position.copy(g.camera.position).addScaledVector(dir, 60)
    pA.quaternion.copy(g.camera.quaternion)
    pA.renderOrder = -96     // тот же порядок, что у дуг!
    g.scene.add(pA)
    // 2: красная плоскость в группе сияния, y=0 (на уровне камеры)
    const matB = new meteo.material.constructor({ color: 0xff0000 })
    const pB = new meteo.constructor(meteo.geometry, matB)
    pB.scale.set(4, 20, 1)
    pB.position.set(0, 0, 0)
    pB.quaternion.copy(g.camera.quaternion)
    w.aurora.add(pB)
    g.renderer.render(g.scene, g.camera)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    g.scene.remove(pA)
    w.aurora.remove(pB)
    matA.dispose(); matB.dispose()
    out.auroraParent = w.aurora.parent === g.scene ? 'scene' : String(w.aurora.parent?.type)
    out.auroraInScene = g.scene.children.includes(w.aurora)
    out.childrenInfo = w.aurora.children.map(m => ({
      vis: m.visible, parent: m.parent === w.aurora, autoUpd: m.matrixAutoUpdate,
      layers: m.layers.mask, ro: m.renderOrder,
    }))
    out.auroraLayers = w.aurora.layers.mask
    out.data = d
    return out
  })
  fs.writeFileSync('/tmp/v78_ultimatum.jpg', Buffer.from(r.data.split(',')[1], 'base64'))
  console.log(JSON.stringify({ auroraParent: r.auroraParent, auroraInScene: r.auroraInScene, childrenInfo: r.childrenInfo, auroraLayers: r.auroraLayers }))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
