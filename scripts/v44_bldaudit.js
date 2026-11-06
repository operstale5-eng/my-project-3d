// ============================================================
// v44_bldaudit.js — числовой аудит посадки зданий:
// для каждого здания сравниваем рельеф по углам/рёбрам следа
// с базовой высотой (terrainHeight в центре). Если рельеф
// возвышается над базой > 0.9 м — стена «врастает» в склон.
// Запуск: node scripts/v44_bldaudit.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click()
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 250; i++) {
    if (await page.evaluate(() => window.__gameRef.current.player.state) === 'ground') break
    await sleep(300)
  }

  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terr = window.__terr
    const out = []
    for (const t of g.world.towns) {
      for (const b of t.buildings) {
        const baseY = terr(b.cx, b.cz)
        // сэмплы по периметру следа (AABB, rot=0 у всех вручную?)
        let maxT = -1e9, minT = 1e9
        for (let i = 0; i <= 8; i++) {
          for (let j = 0; j <= 8; j++) {
            const x = b.cx - b.w / 2 + b.w * i / 8
            const z = b.cz - b.d / 2 + b.d * j / 8
            const h = terr(x, z)
            if (h > maxT) maxT = h
            if (h < minT) minT = h
          }
        }
        const rise = maxT - baseY          // насколько рельеф НАД базой (стена в земле)
        const drop = baseY - minT          // провал под ногами (парит)
        if (rise > 0.9 || drop > 0.9) {
          out.push({
            town: t.name, type: b.type,
            cx: Math.round(b.cx), cz: Math.round(b.cz),
            w: b.w, d: b.d, rise: Math.round(rise * 100) / 100,
            drop: Math.round(drop * 100) / 100,
          })
        }
      }
    }
    return { bad: out, total: g.world.towns.reduce((a, t) => a + t.buildings.length, 0) }
  })
  console.log(`зданий всего: ${res.total}, с перекосом >0.9 м: ${res.bad.length}`)
  for (const b of res.bad) console.log(JSON.stringify(b))

  // --- контейнеры на базе: посадка (по коллайдерам) ---
  const cont = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terr = window.__terr
    const out = []
    for (const c of g.world.colliders) {
      if (c.kind !== 'box') continue
      const h = c.y1 - c.y0
      if (c.hx > 2.5 && c.hx < 3.5 && c.hz > 1 && c.hz < 2 && h > 2.4 && h < 2.9) {
        if (Math.abs(c.cx - 60) < 110 && Math.abs(c.cz + 140) < 110) {
          // рельеф по 4 углам (контейнер может быть повёрнут — берём AABB)
          let maxT = -1e9
          for (const [ox, oz] of [[c.hx, c.hz], [-c.hx, c.hz], [c.hx, -c.hz], [-c.hx, -c.hz]]) {
            maxT = Math.max(maxT, terr(c.cx + ox, c.cz + oz))
          }
          out.push({
            x: Math.round(c.cx), z: Math.round(c.cz), y0: Math.round(c.y0 * 100) / 100,
            rise: Math.round((maxT - c.y0) * 100) / 100,
          })
        }
      }
    }
    return out
  })
  console.log('--- контейнеры в квадрате базы (подъём рельефа над низом) ---')
  for (const c of cont) console.log(JSON.stringify(c))

  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
