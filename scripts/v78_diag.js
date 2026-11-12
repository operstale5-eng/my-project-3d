// v78_diag.js — где дуги на экране (NDC) и что в текстуре (альфа)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 90000 })
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'playing') break
    await sleep(300)
  }
  await page.evaluate(() => { window.__gameRef.current.weather.seed = 1 })
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.matchTime = 340; g.player.yaw = Math.PI; g.player.pitch = 0.12
    g.update()
  })
  await sleep(2000)
  const r = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const out = {}
    // 1) NDC-проекция вершин первой дуги
    const m = w.aurora.children[0]
    m.updateMatrixWorld(true)
    const pos = m.geometry.attributes.position
    const v = new (window.__gameRef.current.player.pos.constructor)()
    const ndc = []
    for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 10))) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
      v.project(g.camera)
      ndc.push([+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)])
    }
    out.ndc = ndc
    out.camFar = g.camera.far
    out.mat = { op: m.material.opacity, visible: m.visible, groupVis: w.aurora.visible, map: !!m.material.map }
    // 2) альфа-канал текстуры
    const img = m.material.map.image
    const c = document.createElement('canvas')
    c.width = img.width; c.height = img.height
    const cx = c.getContext('2d')
    cx.drawImage(img, 0, 0)
    let alpha = []
    for (const [x, y] of [[10, 460], [512, 400], [512, 256], [512, 100], [1000, 60], [512, 505]]) {
      alpha.push(cx.getImageData(x, y, 1, 1).data)
    }
    out.texPixels = alpha
    // 3) размеры групп
    out.children = w.aurora.children.length
    out.groupPos = [w.aurora.position.x.toFixed(0), w.aurora.position.y.toFixed(0), w.aurora.position.z.toFixed(0)]
    out.sky = { visible: w.skyMesh.visible, order: w.skyMesh.renderOrder, transparent: w.skyMesh.material.transparent }
    out.starsOrder = w.stars.renderOrder
    return out
  })
  console.log(JSON.stringify(r, null, 1).slice(0, 1600))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
