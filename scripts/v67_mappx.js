// v67_mappx.js — численная проверка сети на миникарте: коралловые
// пиксели вдоль каждой из 5 трасс (пунктир = ~50% покрытие в полосе 3px)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const ZIP = [
  { name: 'СТРЕЛА', ax: -252.1, az: -283.7, bx: -152, bz: -188 },
  { name: 'ВЁСНА', ax: -255.2, az: -283.2, bx: -306, bz: -190 },
  { name: 'МАГИСТРАЛЬ', ax: 488.3, az: 421.4, bx: 384, bz: 42 },
  { name: 'ФАКЕЛ', ax: 498.4, az: -235.2, bx: 555, bz: -130 },
  { name: 'СЕВЕР', ax: 36.7, az: -548, bx: -185, bz: -575 },
]
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  const res = await page.evaluate((ZIP) => {
    const g = window.__gameRef.current
    const cv = g.world.minimapImage
    const w = cv.width, h = cv.height
    const ctx = cv.getContext('2d')
    const data = ctx.getImageData(0, 0, w, h).data
    // мир -> пиксели карты: берём bounds как в renderMinimap (читаем из
    // самого мира: границы острова ±650)
    const R = 800
    const toPx = (x, z) => [ (x + R) / (2 * R) * w, (z + R) / (2 * R) * h ]
    const out = []
    for (const z of ZIP) {
      let coral = 0
      const [ax, az] = toPx(z.ax, z.az), [bx, bz] = toPx(z.bx, z.bz)
      const plen = Math.hypot(bx - ax, bz - az)
      // абсолютный подсчёт коралловых пикселей в полосе ±2.5 px
      // (пунктир ~60% + вырезы подписей — метрика существования,
      // паттерн численного теста v52 «138 пикселей»)
      for (let i = 0; i <= Math.round(plen * 4); i++) {
        const t = i / (Math.round(plen * 4))
        const px = Math.round(ax + (bx - ax) * t), pz = Math.round(az + (bz - az) * t)
        for (let d = -2; d <= 2; d++) {
          const x = Math.max(0, Math.min(w - 1, px + d)), y = Math.max(0, Math.min(h - 1, pz + d))
          const k = (y * w + x) * 4
          const r = data[k], gg = data[k + 1], b = data[k + 2]
          if (r > 180 && gg > 80 && gg < 210 && b < 150 && r - b > 50) coral++
        }
      }
      const need = Math.max(28, Math.round(plen * 1.1))
      out.push({ name: z.name, coral, need, pct: Math.min(100, Math.round(coral / need * 100)) })
    }
    return { w, h, out }
  }, ZIP)
  console.log(`minimap ${res.w}x${res.h}`)
  let pass = 0
  for (const o of res.out) {
    const ok = o.coral >= o.need   // ≥1.1 coral-пикселя на px длины
    if (ok) pass++
    console.log(`${ok ? '✓' : '✗'} ${o.name}: ${o.coral} коралловых px (нужно ≥${o.need}, длина ${o.need / 1.1 | 0}px)`)
  }
  console.log(`=== v67_mappx: ${pass}/${res.out.length} ===`)
  await browser.close()
  if (pass < res.out.length) process.exit(1)
}
main().catch(e => { console.error(e); process.exit(2) })
