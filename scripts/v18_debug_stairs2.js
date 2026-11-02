// Диагностика: что за объект на высоте 25 у лестницы КАМЕНКА
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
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
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  const SX = -465.86, SZ = 512.98
  // 1) «лестница» роняем с разных высот — где останавливаемся?
  for (const y0 of [30, 24, 20, 16, 12, 10]) {
    const r = await page.evaluate(([x, z, y]) => {
      const g = window.__gameRef.current
      const pl = g.player
      pl.pos.set(x, y, z); pl.setState('ground'); pl.grounded = true
      pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
      return new Promise(res => setTimeout(() => res(pl.pos.y.toFixed(2)), 900))
    }, [SX, SZ, y0])
    console.log(`падение с ${y0} → y=${r}`)
  }

  // 2) проверить пол в точке: телепорт на 8.0 (как в v17-аудите) и шаг на север
  const walk = await page.evaluate(([x, z]) => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(x, 8.0, z); pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.PI; pl.pitch = 0
    pl.keys['KeyW'] = true
    return new Promise(res => {
      const samples = []
      const iv = setInterval(() => samples.push([pl.pos.x.toFixed(1), pl.pos.y.toFixed(2), pl.pos.z.toFixed(1)]), 700)
      setTimeout(() => {
        clearInterval(iv); pl.keys['KeyW'] = false
        res(samples)
      }, 8000)
    })
  }, [SX, SZ])
  for (const s of walk) console.log('walk@8:', s.join(' | '))

  await browser.close()
}

main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
