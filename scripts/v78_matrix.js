// v78_matrix.js — 4 варианта размещения красной плоскости, рендер RAF:
// 1) прямой ребёнок scene 2) новая группа 3) группа сияния 4) группа облаков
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
  await sleep(1200)
  const place = host => page.evaluate(hostName => {
    const g = window.__gameRef.current
    const meteo = g.world.meteorPool[0].mesh
    const mat = new meteo.material.constructor({ color: 0xff0000 })
    const p = new meteo.constructor(meteo.geometry, mat)
    p.scale.set(2, 10, 1)
    p.position.set(0, 2, -120)
    p.quaternion.copy(g.camera.quaternion)
    if (hostName === 'scene') g.scene.add(p)
    else if (hostName === 'aurora') g.world.aurora.add(p)
    else if (hostName === 'clouds') g.world.clouds.add(p)
    else if (hostName === 'newgroup') {
      const G = g.world.aurora.constructor
      const grp = new G()
      grp.position.copy(g.camera.position)
      grp.add(p)
      g.scene.add(grp)
      window.__grp = grp
    }
    window.__mk = p
  }, host)
  const cleanup = () => page.evaluate(() => {
    const g = window.__gameRef.current
    const p = window.__mk
    if (p) {
      p.parent?.remove(p)
      p.material.dispose?.()
    }
    if (window.__grp) { g.scene.remove(window.__grp); window.__grp = null }
    window.__mk = null
  })
  const hosts = ['scene', 'newgroup', 'aurora', 'clouds']
  for (const host of hosts) {
    await place(host)
    await sleep(1500)   // RAF-кадры
    const file = `/tmp/v78_mx_${host}.jpg`
    await page.screenshot({ path: file, quality: 85, type: 'jpeg' })
    await cleanup()
    console.log('shot:', host)
  }
  await browser.close()
  console.log('matrix done')
}
main().catch(e => { console.error(e); process.exit(1) })
