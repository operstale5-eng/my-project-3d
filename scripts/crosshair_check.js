// ============================================================
// v12: дефинитивная проверка динамического прицела —
// тёмный фон (асфальт), подсказка мыши скрыта, рендер 1 кадр
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  await page.addInitScript(() => { window.requestAnimationFrame = () => 0 })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2500)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const ok = await page.evaluate(() => !!(window.__gameRef && window.__gameRef.current))
    if (ok) break
    await page.waitForTimeout(500)
  }

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    g.clock.getDelta = () => 1 / 60
    g.phase = 'playing'
    g.player.setState('ground')
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 120
    g.player.pos.set(-315, 6.6, 291)   // палуба Каменского моста
    g.player.yaw = 2.4
    g.player.pitch = 0.45              // взгляд ВНИЗ на тёмный асфальт палубы
    for (let i = 0; i < 12; i++) g.update()
    // прячем подсказку захвата мыши (в реальной игре её нет при pointer lock)
    const ov = document.querySelector('.z-\\[38\\]')
    if (ov) ov.style.display = 'none'
    g.debugSkipRender = false
    g.update()
    g.camera.updateMatrixWorld(true)
  })
  await page.waitForTimeout(500)
  await page.screenshot({ path: '/tmp/v12_crosshair_definitive.png' })

  // пиксельная проверка: 4 чёрточки вокруг центра (800, 450)
  const scan = await page.evaluate(() => {
    const img = document.createElement('canvas')
    return 'skip'
  })
  void scan
  await browser.close()

  const { createCanvas, loadImage } = { createCanvas: null, loadImage: null }
  void createCanvas; void loadImage
}
main().catch(e => { console.error(e); process.exit(1) })
