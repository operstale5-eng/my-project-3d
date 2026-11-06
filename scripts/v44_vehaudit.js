// ============================================================
// v44_vehaudit.js — посадка НЕПОДВИЖНОЙ техники: рельеф под
// 4 колёсами против Y корпуса. Если разброс > 1.2 м — машина
// стоит сквозь склон / колёса в воздухе.
// Запуск: node scripts/v44_vehaudit.js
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
  // дать машинам 3 секунды осесть физикой
  await sleep(3000)

  const res = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terr = window.__terr
    const out = []
    for (const v of g.vehicles.vehicles) {
      if (!v || v.destroyed) continue
      const p = v.pos
      const y = p.y
      // колёса: ±1.4 м вдоль и поперёк (грубо для всех видов)
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
      const wheels = []
      for (const [fx, fz] of [[1.4, 0.85], [1.4, -0.85], [-1.4, 0.85], [-1.4, -0.85]]) {
        const wx = p.x + fx * c + fz * s
        const wz = p.z - fx * s + fz * c
        wheels.push(terr(wx, wz))
      }
      const mn = Math.min(...wheels), mx = Math.max(...wheels)
      const below = Math.min(...wheels.filter(w => w > y - 3)) // ближайший к корпусу
      out.push({
        kind: v.kind, x: Math.round(p.x), z: Math.round(p.z),
        y: Math.round(y * 100) / 100,
        terrCenter: Math.round(terr(p.x, p.z) * 100) / 100,
        wheelSpread: Math.round((mx - mn) * 100) / 100,
        groundGap: Math.round((y - mn) * 100) / 100, // корпус над НИЖНЕЙ точкой колесных лунок
      })
    }
    return out
  })
  for (const v of res) console.log(JSON.stringify(v))
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
