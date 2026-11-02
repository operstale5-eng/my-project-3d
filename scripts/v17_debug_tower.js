// ============================================================
// v17 ДЕБАГ вышки: существует ли геометрия/коллайдеры лестницы?
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.jumpFromPlane()
  })
  for (let i = 0; i < 60; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  const probe = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const out = []
    // медленно идём на север через лестницу, сэмплы
    pl.pos.set(614.6, 12.4, -6.5)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
    pl.keys = {}
    pl.yaw = 0; pl.pitch = 0
    pl.keys['KeyW'] = true
    window.__samples = []
    window.__siv = setInterval(() => window.__samples.push([+pl.pos.x.toFixed(2), +pl.pos.y.toFixed(2), +pl.pos.z.toFixed(2)]), 150)
    await new Promise(r => setTimeout(r, 6000))
    clearInterval(window.__siv)
    pl.keys['KeyW'] = false
    // сцена: есть ли меши рядом с вышкой (612,-14)?
    let meshesNear = 0
    g.scene.traverse(o => {
      const m = o
      if (m.isMesh && m.position) {
        if (Math.hypot(m.position.x - 612, m.position.z + 14) < 26) meshesNear++
      }
    })
    return { samples: window.__samples, meshesNear }
  })
  console.log('meshes near tower:', probe.meshesNear)
  console.log('walk samples (x, y, z):')
  for (const s of probe.samples) console.log('  ', s.join(', '))

  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(2) })
