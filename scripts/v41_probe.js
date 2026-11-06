// v41: точечный зонд сцены — высоты террейна из меша (билинейно),
// клиренс проводов ЛЭП, профиль пляжа под пирсом, лодки
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function setup(page) {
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
}

async function main() {
  const browser = await chromium.launch({ headless: true })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)))
  await setup(page)
  await sleep(800)

  // ---- 1. провода ЛЭП: клиренс над террейном (по вершинам меша) ----
  const wire = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terrain = g.world.terrainMesh
    const tpos = terrain.geometry.attributes.position.array
    const n1 = Math.round(Math.sqrt(tpos.length / 3))   // вершин по стороне
    const step = 1600 / (n1 - 1)
    // эмпирика: вершина v = iy*n1+ix → (x=−800+ix*step, z=−800+iy*step)
    const hAt = (x, z) => {
      const fx = (x + 800) / step, fz = (z + 800) / step
      const ix = Math.max(0, Math.min(n1 - 2, Math.floor(fx)))
      const iz = Math.max(0, Math.min(n1 - 2, Math.floor(fz)))
      const tx = Math.min(1, fx - ix), tz = Math.min(1, fz - iz)
      const H = (r, c) => tpos[((iz + r) * n1 + (ix + c)) * 3 + 1]
      return (H(0, 0) * (1 - tx) + H(0, 1) * tx) * (1 - tz) + (H(1, 0) * (1 - tx) + H(1, 1) * tx) * tz
    }
    const out = { segs: 0, pts: 0, bad: [], minClear: 1e9, minAt: '', check: [hAt(0, 0).toFixed(2), hAt(210, 195).toFixed(2), hAt(220, 195).toFixed(2)] }
    g.scene.traverse(o => {
      if (!o.isLineSegments || !o.geometry?.attributes?.position) return
      const mat = o.material
      if (!mat || !mat.color) return
      const hex = mat.color.getHex() & 0xffffff
      if (hex !== 0x222222) return
      out.segs++
      const p = o.geometry.attributes.position.array
      for (let i = 1; i < p.length; i += 6) {   // конец каждого сегмента
        const x = p[i], y = p[i + 1], z = p[i + 2]
        const th = hAt(x, z)
        const clear = y - th
        out.pts++
        if (clear < out.minClear) { out.minClear = clear; out.minAt = `(${x.toFixed(0)},${z.toFixed(0)})` }
        if (clear < 0.25) out.bad.push(`(${x.toFixed(0)},${z.toFixed(0)})=${clear.toFixed(2)}`)
      }
    })
    return out
  })
  console.log(`ЛЭП-линий: ${wire.segs}, точек: ${wire.pts}; контроль высот (0,0)/(210,195)/(220,195) = ${wire.check}`)
  console.log(`мин. клиренс провода: ${wire.minClear.toFixed(2)} м у ${wire.minAt}`)
  console.log(wire.bad.length ? `✗ НИЖЕ 0.25 м: ${wire.bad.slice(0, 10).join('; ')}` : '✓ провод везде ≥0.25 м над террейном')

  // ---- 2. профиль пляжа под пирсом (z=195) по МЕШУ ----
  const beach = await page.evaluate(() => {
    const g = window.__gameRef.current
    const terrain = g.world.terrainMesh
    const tpos = terrain.geometry.attributes.position.array
    const n1 = Math.round(Math.sqrt(tpos.length / 3))
    const step = 1600 / (n1 - 1)
    const hAt = (x, z) => {
      const fx = (x + 800) / step, fz = (z + 800) / step
      const ix = Math.max(0, Math.min(n1 - 2, Math.floor(fx)))
      const iz = Math.max(0, Math.min(n1 - 2, Math.floor(fz)))
      const tx = Math.min(1, fx - ix), tz = Math.min(1, fz - iz)
      const H = (r, c) => tpos[((iz + r) * n1 + (ix + c)) * 3 + 1]
      return (H(0, 0) * (1 - tx) + H(0, 1) * tx) * (1 - tz) + (H(1, 0) * (1 - tx) + H(1, 1) * tx) * tz
    }
    const rows = []
    for (let x = 206; x <= 230; x += 2) rows.push(`${x}:${hAt(x, 195).toFixed(2)}`)
    return rows.join(' ')
  })
  console.log('профиль пляжа z=195 (меш):', beach)

  // ---- 3. лодки ----
  const boat = await page.evaluate(() => {
    const g = window.__gameRef.current
    const list = g.vehicles ? (g.vehicles.list ?? []) : []
    return list.filter(v => v.kind === 'boat').map(v => `(${v.pos.x.toFixed(0)},${v.pos.z.toFixed(0)}) y=${v.pos.y.toFixed(2)} hp=${v.hp}`)
  })
  console.log('лодки:', boat.join(' | '))

  console.log(`ошибок страницы: ${errors.length}`)
  for (const e of errors) console.log('  ' + e)
  await browser.close()
}
main().catch(e => { console.error('FAIL', e); process.exit(1) })
