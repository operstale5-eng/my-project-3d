// v78_fresh.js — свежая группа vs группа сияния: дамп всех свойств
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
    const meteo = w.meteorPool[0].mesh
    const mat = new meteo.material.constructor({ color: 0xff0000 })
    // своя свежая группа с той же плоскостью
    const fresh = new w.aurora.constructor()
    const p1 = new meteo.constructor(meteo.geometry, mat)
    p1.scale.set(2, 10, 1); p1.position.set(0, 2, -120)
    p1.quaternion.copy(g.camera.quaternion)
    fresh.add(p1)
    fresh.position.copy(w.aurora.position)
    g.scene.add(fresh)
    // та же плоскость в группу сияния
    const p2 = new meteo.constructor(meteo.geometry, mat)
    p2.scale.set(2, 10, 1); p2.position.set(60, 2, -120)  // сместим вбок, чтоб не совпадали
    p2.quaternion.copy(g.camera.quaternion)
    w.aurora.add(p2)
    g.renderer.render(g.scene, g.camera)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    g.scene.remove(fresh)
    w.aurora.remove(p2)
    mat.dispose()
    // дамп свойств обеих групп
    const dump = o => ({
      visible: o.visible, layers: o.layers.mask, upMask: o.matrixAutoUpdate,
      scale: o.scale.toArray().map(x => x.toFixed(3)),
      rot: o.rotation.toArray().map(x => (+x).toFixed(3)),
      pos: o.position.toArray().map(x => x.toFixed(1)),
      parentVis: o.parent ? o.parent.visible : null,
      inScene: g.scene.children.includes(o),
      children: o.children.length,
      matWorldPos: o.matrixWorld.elements.slice(12, 15).map(x => x.toFixed(1)),
      frustumCulled: o.frustumCulled,
      renderOrder: o.renderOrder,
      type: o.type,
    })
    return { fresh: dump(fresh), aurora: dump(w.aurora), data: d }
  })
  const fs = require('fs')
  fs.writeFileSync('/tmp/v78_fresh.jpg', Buffer.from(r.data.split(',')[1], 'base64'))
  console.log(JSON.stringify({ fresh: r.fresh, aurora: r.aurora }, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
