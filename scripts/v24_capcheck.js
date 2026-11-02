// v24: проверка «крышки» карьера в сцене + снимок стены в упор
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' })
    if (ok) break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }

  // ищем меши сцены около карьера: вершины крышки ~3400
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const found = []
    g.scene.traverse(o => {
      if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.position) {
        const cnt = o.geometry.attributes.position.count
        if (cnt > 2000 && cnt < 6000) found.push(cnt)
      }
    })
    return { found, children: g.scene.children.length }
  })
  console.log('меши 2000..6000 вершин (крышка ~3393):', JSON.stringify(info.found), 'children:', info.children)

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.player.takeDamage = () => 0
    g.player.zoneDamage = () => {}
    g.player.inv.slots[0] = { weaponId: 'p92', mag: 15, att: [] }
    g.player.inv.activeSlot = 0
    g.player.switchTimer = 0
  })

  // кадр: на кромке стены 2 (r=77), взгляд ВНИЗ вдоль стены на берег и озеро
  await page.evaluate(() => {
    const pl = window.__gameRef.current.player
    // phi = -1.2 (северо-восточное направление), r = 77 — верх стены 2
    const phi = -1.2, r = 77
    const px = -455 + Math.cos(phi) * r, pz = -75 + Math.sin(phi) * r
    pl.pos.set(px, 8.2, pz); pl.vel.set(0, 0, 0); pl.grounded = true
    // взгляд в центр котлована — через стену вниз
    const dx = -455 - px, dz = -75 - pz
    pl.yaw = Math.atan2(-dx, -dz)
    pl.pitch = -0.42
  })
  await sleep(1600)
  await page.screenshot({ path: '/home/z/my-project/download/v24_wall2_crest.jpg', type: 'jpeg', quality: 88 })
  console.log('снимок: v24_wall2_crest.jpg')

  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
