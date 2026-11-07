// ============================================================
// v46_signprobe.js — зонд щитов: y0 коллайдера против факти-
// ческой земли (телепорт игрока + settle). Также водокачка
// разъезда: лестница vs земля/рельсы.
// Запуск: node scripts/v46_signprobe.js
// ============================================================
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } })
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

  // 1) все щиты (cylinder r=0.14..0.15) + зонд земли рядом
  const out = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    const probe = async (x, z) => {
      pl.pos.set(x, 60, z); pl.vel.set(0, 0, 0)
      pl.state = 'ground'; pl.grounded = true
      pl.driving = false; pl.riding = false
      for (let i = 0; i < 40; i++) g.update()
      return +pl.pos.y.toFixed(2)
    }
    const signs = g.world.colliders.filter(c => c.kind === 'cylinder' && (c.r === 0.14 || c.r === 0.15))
    const res = []
    for (const s of signs) {
      const gy = await probe(s.cx, s.cz)
      res.push({ x: s.x0 ?? s.cx, cx: +s.cx.toFixed(1), cz: +s.cz.toFixed(1), y0: +s.y0.toFixed(2), y1: +s.y1.toFixed(2), r: s.r, groundY: gy, float: +(s.y0 - gy).toFixed(2) })
    }
    return res
  })
  console.log('--- TOWN SIGNS (float = y0 - groundY):')
  for (const s of out) console.log(JSON.stringify(s))
  const bad = out.filter(s => s.float > 0.35)
  console.log('floating signs: ' + bad.length)

  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
