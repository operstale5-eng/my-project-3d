// Полный аудит лестниц 2 этаж: ВСЕ twostory/townhouse на карте
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(4000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 120; i++) {
    const g = await page.evaluate(() => (window.__gameRef ? window.__gameRef.current : null))
    if (g) break
    await sleep(500)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 120; i++) {
    const st = await page.evaluate(() => window.__gameRef.current.player.state)
    if (st === 'ground') break
    await sleep(300)
  }

  const results = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    g.debugSkipRender = true
    pl.takeDamage = () => 0
    pl.zoneDamage = () => {}
    const out = []
    const wait = ms => new Promise(r => setTimeout(r, ms))
    for (const t of g.world.towns) {
      for (const b of t.buildings) {
        if (b.type !== 'twostory' && b.type !== 'townhouse') continue
        const baseY = 0
        // пол 1 этаж находим через loot spot (ground) внутри
        const inner = g.world.lootSpots.filter(s =>
          Math.abs(s.x - b.cx) < b.w / 2 && Math.abs(s.z - b.cz) < b.d / 2)
        const ground = inner.reduce((a, s) => (s.y < a.y ? s : a), { y: 1e9 })
        const baseFloor = ground.y - 0.4 // приблизительно база
        const floor2 = baseFloor + 3.325
        const stairX = b.cx - b.w / 2 + 0.7
        const stairZ = b.cz + b.d / 2 - 0.5
        const rec = { town: t.name, type: b.type, cx: +b.cx.toFixed(0), cz: +b.cz.toFixed(0), base: +baseFloor.toFixed(2), climb: null, walk2: null, descend: null }
        // 1) подъём: стоим у южного конца лестницы, идём на север
        pl.pos.set(stairX, baseFloor + 0.05, stairZ + 0.3)
        pl.setState('ground'); pl.grounded = true
        pl.vel.set(0, 0, 0); pl.keys = {}; pl.hp = 100
        pl.yaw = 0; pl.pitch = 0 // север
        pl.crouched = false; pl.prone = false
        pl.keys['KeyW'] = true
        let maxY = -1e9, fell = false
        for (let i = 0; i < 40; i++) {
          await wait(200)
          if (pl.pos.y > maxY) maxY = pl.pos.y
          if (pl.pos.y < baseFloor - 1) fell = true
        }
        pl.keys['KeyW'] = false
        rec.climb = { maxY: +maxY.toFixed(2), reached: maxY >= floor2 - 0.35, fell }
        // 2) прогулка по 2 этажу (4 направления)
        if (rec.climb.reached) {
          pl.pos.set(stairX + 1.2, floor2 + 0.15, b.cz - b.d / 4)
          pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
          const dirs = [[0, 3.5, 0], [Math.PI, 3.5, 0], [Math.PI / 2, 0, 3.5], [-Math.PI / 2, 0, 3.5]]
          let fell2 = false, minWalkY = 1e9
          for (const [yaw, dx, dz] of dirs) {
            pl.yaw = yaw
            pl.pos.set(stairX + 1.2, floor2 + 0.15, b.cz - b.d / 4)
            pl.grounded = true; pl.vel.set(0, 0, 0)
            pl.keys['KeyW'] = true
            for (let i = 0; i < 10; i++) {
              await wait(150)
              if (pl.pos.y < baseFloor + 1.5) { fell2 = true }
              if (pl.pos.y < minWalkY) minWalkY = pl.pos.y
            }
            pl.keys['KeyW'] = false
          }
          rec.walk2 = { fell: fell2, min: +minWalkY.toFixed(2) }
          // 3) спуск: назад к лестнице и вниз
          pl.pos.set(stairX, floor2 + 0.15, stairZ - 4.4)
          pl.setState('ground'); pl.grounded = true; pl.vel.set(0, 0, 0)
          pl.yaw = Math.PI // юг — вниз по лестнице
          pl.keys['KeyS'] = false
          pl.keys['KeyW'] = true
          let endY = null
          for (let i = 0; i < 30; i++) {
            await wait(200)
            endY = pl.pos.y
          }
          pl.keys['KeyW'] = false
          rec.descend = { endY: +endY.toFixed(2), ok: endY < baseFloor + 1.2 }
        }
        out.push(rec)
      }
    }
    g.debugSkipRender = false
    return out
  })

  console.log(`\n=== АУДИТ ЛЕСТНИЦ: ${results.length} зданий ===`)
  let bad = 0
  for (const r of results) {
    const ok = r.climb.reached && !r.climb.fell && (!r.walk2 || !r.walk2.fell) && (!r.descend || r.descend.ok)
    if (!ok) bad++
    console.log(`${ok ? 'OK ' : 'БАГ'} ${r.town} ${r.type} (${r.cx},${r.cz}) base=${r.base} climb=${JSON.stringify(r.climb)} walk2=${JSON.stringify(r.walk2)} desc=${JSON.stringify(r.descend)}`)
  }
  console.log(`\nИТОГ: ${results.length - bad}/${results.length} OK, проблем: ${bad}`)
  await browser.close()
}
main().catch(e => { console.error('АВАРИЯ:', e); process.exit(1) })
