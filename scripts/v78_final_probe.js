// v78_final_probe.js — атомарно: NDC + красный рендер + gl.readPixels
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r => ms))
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
  await sleep(1500)
  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    const out = { ndc: [], redPixels: 0, calls: 0 }
    // 1) NDC центральных вершин обеих дуг (средний кольцевой ряд)
    const V = g.player.pos.constructor
    const v = new V()
    for (const mesh of w.aurora.children) {
      mesh.updateMatrixWorld(true)
      const pos = mesh.geometry.attributes.position
      const ring = []
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
        v.project(g.camera)
        ring.push([+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)])
      }
      // вершины нижней/верхной кромок: min/max по y_ndc
      const ys = ring.map(p => p[1])
      out.ndc.push({ mesh: mesh.id, yMin: Math.min(...ys), yMax: Math.max(...ys), xRange: [Math.min(...ring.map(p => p[0])), Math.max(...ring.map(p => p[0]))] })
    }
    // 2) красные материалы
    const save = w.aurora.children.map(m => m.material)
    for (const mesh of w.aurora.children) {
      mesh.material = new save[0].constructor({ color: 0xff0000, side: save[0].side })
    }
    // 3) скрыть всё кроме группы
    const restore = []
    for (const c of g.scene.children) if (c !== w.aurora) { restore.push([c, c.visible]); c.visible = false }
    // 4) рендер
    g.renderer.info.autoReset = false
    g.renderer.info.reset()
    g.renderer.render(g.scene, g.camera)
    out.calls = g.renderer.info.render.calls
    g.renderer.info.autoReset = true
    // 5) readPixels 4 строк-полос (дёшево в swiftshader)
    const cv = g.renderer.domElement
    const gl = cv.getContext('webgl2') || cv.getContext('webgl')
    const W = Math.min(1024, cv.width), H = Math.min(576, cv.height)
    out.strips = []
    let redTotal = 0
    const buf = new Uint8Array(W * 4)
    for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const row = Math.floor(H * fy)
      gl.readPixels(0, row, W, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      let red = 0
      const mean = [0, 0, 0]
      for (let i = 0; i < buf.length; i += 4) {
        if (buf[i] > 80 && buf[i] > buf[i + 1] * 2 && buf[i] > buf[i + 2] * 2) red++
        mean[0] += buf[i]; mean[1] += buf[i + 1]; mean[2] += buf[i + 2]
      }
      redTotal += red
      out.strips.push({ fy, red, mean: mean.map(x => Math.round(x / W)) })
    }
    out.redPixels = redTotal
    out.canvasSize = [cv.width, cv.height]
    // вернуть
    for (const [c, vv] of restore) c.visible = vv
    w.aurora.children.forEach((mesh, i) => { mesh.material.dispose?.(); mesh.material = save[i] })
    return out
  })
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
