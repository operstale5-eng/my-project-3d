// v67_probe2.js — разведка через живую страницу: где здания РУИН,
// что у финишей L2-L5 (коллайдеры рядом), трасса L3 над водой.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(18000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane(); window.__gameRef.current.debugSkipRender = true })
  await sleep(1500)

  // 1. здания РУИН (позиции из генератора)
  const ruins = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(t => t.kind === 'ruins')
    return t ? t.buildings.map(b => ({ cx: Math.round(b.cx), cz: Math.round(b.cz), w: b.w, d: b.d, h: b.h, type: b.type })) : null
  })
  console.log('РУИНЫ здания:', JSON.stringify(ruins))

  // 2. коллайдеры у кандидатов финишей (радиус 4 м)
  for (const [name, x, z, y] of [
    ['L2 (-306,-190)', -306, -190, 22],
    ['L3 (384,42)', 384, 42, 11.5],
    ['L4 (555,-130)', 555, -130, 12],
    ['L5a (-160,-553)', -160, -553, 8],
    ['L5b (-185,-560)', -185, -560, 12],
    ['L5c (-205,-548)', -205, -548, 12],
  ]) {
    const near = await page.evaluate(([x, z, y]) => {
      const g = window.__gameRef.current
      const out = []
      for (const c of g.world.colliders) {
        const cx = c.kind === 'cylinder' ? c.cx : c.cx
        const cz = c.kind === 'cylinder' ? c.cz : c.cz
        const dx = Math.max(0, Math.abs(x - cx) - (c.kind === 'box' ? c.hx || 0 : 0))
        const dz = Math.max(0, Math.abs(z - cz) - (c.kind === 'box' ? c.hz || 0 : 0))
        const d = Math.hypot(dx, dz) - (c.kind === 'cylinder' ? (c.r || 0) : 0)
        if (d < 4 && (y + 3 > (c.y0 ?? -99)) && (y - 1 < (c.y1 ?? 99))) {
          out.push(`${c.kind}@${cx.toFixed(0)},${cz.toFixed(0)} y${(c.y0 ?? 0).toFixed(1)}-${(c.y1 ?? 0).toFixed(1)} d=${d.toFixed(1)}`)
        }
      }
      return out.slice(0, 6)
    }, [x, z, y])
    console.log(`${name}: коллайдеры рядом: ${near.length ? near.join(' | ') : 'ЧИСТО'}`)
  }

  // 3. L3: где вода под трассой (t с шагом 0.05)
  const wet = await page.evaluate(() => {
    const A = { x: 488.3, y: 102.3, z: 421.4 }, B = { x: 384, y: 13.2, z: 42 }
    const out = []
    for (let i = 0; i <= 20; i++) {
      const t = i / 20
      const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t
      if (window.__isWater ? window.__isWater(x, z) : false) out.push(t.toFixed(2))
    }
    return out
  })
  console.log('L3 вода при t =', wet.join(', '), '— если пусто, __isWater нет; проверим иначе')

  // 3b. через terrainHeight < 0
  const wet2 = await page.evaluate(() => {
    const A = { x: 488.3, z: 421.4 }, B = { x: 384, z: 42 }
    const out = []
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t
      if (window.__terr(x, z) < 0.4) out.push(`t=${t.toFixed(2)}(${Math.round(x)},${Math.round(z)},h=${window.__terr(x, z).toFixed(1)})`)
    }
    return out
  })
  console.log('L3 рельеф<0.4:', wet2.join(' '))

  // 4. рельеф L5 вдоль трассы с шагом 10 м от t=0.8
  const l5 = await page.evaluate(() => {
    const A = { x: 36.7, z: -548 }, B = { x: -160, z: -553 }
    const out = []
    for (let i = 32; i <= 40; i++) {
      const t = i / 40
      const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t
      out.push(`t=${t.toFixed(2)}(${Math.round(x)},${Math.round(z)},h=${window.__terr(x, z).toFixed(1)})`)
    }
    return out.join(' ')
  })
  console.log('L5 хвост:', l5)

  // 5. вершина рельефа вдоль L3 (кудапы падать при прыжке)
  const l3max = await page.evaluate(() => {
    const A = { x: 488.3, z: 421.4 }, B = { x: 384, z: 42 }
    let mx = -99, at = ''
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t
      const h = window.__terr(x, z)
      if (h > mx) { mx = h; at = `(${Math.round(x)},${Math.round(z)})` }
    }
    return `max=${mx.toFixed(1)} @${at}`
  })
  console.log('L3 рельеф max:', l3max)

  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
