// v78_red.js — красная дуга без текстуры: видна ли геометрия?
const fs = require('fs')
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
  const data = await page.evaluate(() => {
    const g = window.__gameRef.current
    const w = g.world
    // сохранить исходные материалы
    const save = w.aurora.children.map(m => m.material)
    // красный непрозрачный
    const mkRed = () => {
      const M = save[0].constructor
      const m = new M({ color: 0xff0000, side: w.aurora.children[0].material.side })
      return m
    }
    for (const mesh of w.aurora.children) mesh.material = mkRed()
    // скрыть всё кроме сияния
    const restore = []
    for (const c of g.scene.children) if (c !== w.aurora) { restore.push([c, c.visible]); c.visible = false }
    g.renderer.render(g.scene, g.camera)
    const d = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    for (const [c, v] of restore) c.visible = v
    w.aurora.children.forEach((mesh, i) => { mesh.material.dispose?.(); mesh.material = save[i] })
    return d
  })
  fs.writeFileSync('/tmp/v78_red.jpg', Buffer.from(data.split(',')[1], 'base64'))
  await browser.close()
  console.log('red shot done')
}
main().catch(e => { console.error(e); process.exit(1) })
