// Тест маяка «РУМБ»: подъём по лестнице на галерею + скриншоты
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  const errors = []
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 200; i++) {
    const ok = await page.evaluate(() => { const g = window.__gameRef ? window.__gameRef.current : null; return !!g && g.phase === 'plane' && !!g.plane })
    if (ok) break
    await sleep(300)
  }
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
    if (await page.evaluate(() => window.__gameRef.current.planeJumped)) break
    await sleep(400)
  }
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }

  // подъём: вход в крыло с юга, идём на север (марш 1), разворот, марш 2, галерея
  const climb = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    const tx = -768, tz = -135, by = 7.7
    // вход в крыло (юг), перед первой ступенью
    pl.pos.set(tx + 3.8, by + 0.05, tz + 4.0)
    pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = 0; pl.pitch = 0 // север — вверх по маршу 1
    pl.crouched = false; pl.prone = false
    pl.keys['KeyW'] = true
    const log = []
    let maxY = -1e9, fell = false
    for (let i = 0; i < 130; i++) {
      await new Promise(r => setTimeout(r, 200))
      if (pl.pos.y > maxY) maxY = pl.pos.y
      if (pl.pos.y < by - 1.2 && pl.pos.y > 1) fell = true
      log.push([+pl.pos.x.toFixed(1), +pl.pos.y.toFixed(2), +pl.pos.z.toFixed(1), pl.grounded ? 1 : 0])
    }
    // на развороте (север, +5.14) поворачиваем на юг — марш 2
    // (автопилот: yaw меняется по фазам)
    pl.keys['KeyW'] = false
    g.debugSkipRender = false
    return { log, maxY: +maxY.toFixed(2), fell, goal: +(by + 10.28).toFixed(2) }
  })
  console.log('=== ПОДЪЁМ (фаза 1: марш 1 на север) ===')
  console.log(`цель галерея y=${climb.goal}, макс y=${climb.maxY}, провал=${climb.fell}`)
  for (let i = 0; i < climb.log.length; i += 6) console.log(climb.log[i].join(' '))

  // фаза 2: после разворота — продолжаем подъём уже с управлением
  const climb2 = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const pl = g.player
    const tx = -768, tz = -135, by = 7.7
    // ставим на площадку разворота
    pl.pos.set(tx + 3.8, by + 5.2, tz - 3.85)
    pl.setState('ground'); pl.grounded = true
    pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
    pl.yaw = Math.PI; pl.pitch = 0 // юг — вверх по маршу 2
    pl.keys['KeyW'] = true
    const log = []
    let maxY = -1e9, fell = false
    for (let i = 0; i < 130; i++) {
      await new Promise(r => setTimeout(r, 200))
      if (pl.pos.y > maxY) maxY = pl.pos.y
      if (pl.pos.y < by - 1.2 && pl.pos.y > 1) fell = true
      log.push([+pl.pos.x.toFixed(1), +pl.pos.y.toFixed(2), +pl.pos.z.toFixed(1), pl.grounded ? 1 : 0])
    }
    pl.keys['KeyW'] = false
    g.debugSkipRender = false
    return { log, maxY: +maxY.toFixed(2), fell }
  })
  console.log('\n=== ПОДЪЁМ (фаза 2: марш 2 на юг → галерея) ===')
  console.log(`макс y=${climb2.maxY} (цель ${climb.goal}), провал=${climb2.fell}`)
  for (let i = 0; i < climb2.log.length; i += 6) console.log(climb2.log[i].join(' '))

  // скриншоты: вид на маяк с юго-востока, вид с галереи
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-740, 8.5, -100)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}
    pl.yaw = Math.atan2(-(-768 + 740), -(-135 + 100)) // смотреть на маяк
    pl.pitch = 0.1
  })
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v21_lighthouse_view.jpg', type: 'jpeg', quality: 85 })
  console.log('снимок: v21_lighthouse_view.jpg')
  // с галереи на запад (море+док)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.pos.set(-768, 18.2, -135)
    pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0); pl.keys = {}
    pl.yaw = -Math.PI / 2 // запад
    pl.pitch = -0.25
  })
  await sleep(1000)
  await page.screenshot({ path: '/home/z/my-project/download/v21_lighthouse_top.jpg', type: 'jpeg', quality: 85 })
  console.log('снимок: v21_lighthouse_top.jpg')
  console.log('ошибок страницы:', errors.length, errors.slice(0, 3))
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
