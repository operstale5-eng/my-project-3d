// v42_props.js — живая проверка: фонари/бочки из world против
// дорожных коридоров (ROAD_AXES реплика) + поиск мешей на полотне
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
    const w = g.world
    // дорожные коридоры из window (ROAD_AXES недоступен напрямую —
    // та же формула по TOWNS_LAYOUT? Тоже нет... возьмём из бандла
    // через глоь: экспортируем через __terr-паттерн нельзя.
    // Вместо этого: min расстояние до ПРЯМЫХ центр-центр — реплики
    // ROAD_LINKS по именам городов из w.towns + специальные коридоры
    // (грунтовка/тропа) через мировые константы, зашитые ниже.
    const L = window.__roads
    const gap = (x, z) => {
      let best = Infinity
      for (const r of L) {
        const abx = r.bx - r.ax, abz = r.bz - r.az
        const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / (abx * abx + abz * abz)))
        best = Math.min(best, Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t)) - r.hw)
      }
      return best
    }
    const which = (x, z) => {
      let bi = -1, bd = Infinity
      L.forEach((r, i) => {
        const abx = r.bx - r.ax, abz = r.bz - r.az
        const t = Math.max(0, Math.min(1, ((x - r.ax) * abx + (z - r.az) * abz) / (abx * abx + abz * abz)))
        const d = Math.hypot(x - (r.ax + abx * t), z - (r.az + abz * t)) - r.hw
        if (d < bd) { bd = d; bi = i }
      })
      return bi
    }
    const out = { lamps: [], barrels: [] }
    for (const l of w.lampSpots) {
      const gp = gap(l.x, l.z)
      if (gp < 1.0) out.lamps.push({ x: +l.x.toFixed(1), z: +l.z.toFixed(1), gap: +gp.toFixed(1), axis: which(l.x, l.z) })
    }
    for (const b of w.barrelSpots) {
      const gp = gap(b.x, b.z)
      if (gp < 0.8) out.barrels.push({ x: +b.x.toFixed(1), z: +b.z.toFixed(1), gap: +gp.toFixed(1), axis: which(b.x, b.z) })
    }
    out.counts = { lamps: w.lampSpots.length, barrels: w.barrelSpots.length }
    return out
  })
  console.log(JSON.stringify(res, null, 1))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
