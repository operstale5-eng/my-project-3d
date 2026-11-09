// v60_pass_split.js — раскладка draw calls: главный проход vs ТЕНИ vs bloom
// (выключаем тени/composer с needsUpdate — честный A/B/C)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function measure(page, opts) {
  return await page.evaluate(async opts => {
    const g = window.__gameRef.current
    const p = g.player
    p.pos.set(opts.x, window.__terr(opts.x, opts.z) + 0.1, opts.z)
    p.yaw = opts.yaw; p.pitch = 0
    g.debugSkipRender = false
    const r = g.renderer
    // конфиг
    r.shadowMap.enabled = opts.shadow
    g.scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.needsUpdate = true } })
    const comp = g.composer
    if (!opts.bloom) g.composer = null
    else g.composer = comp
    await new Promise(res => setTimeout(res, 1200)) // перекомпиляция шейдеров
    r.info.autoReset = false
    r.info.reset()
    let frames = 0
    await new Promise(res => { const t = () => { frames++; if (frames >= 50) res(); else requestAnimationFrame(t) }; requestAnimationFrame(t) })
    const out = { calls: r.info.render.calls / frames, tris: r.info.render.triangles / frames, lines: r.info.render.lines / frames }
    r.info.autoReset = true
    // вернуть как было
    if (!opts.bloom) g.composer = comp
    g.debugSkipRender = true
    return out
  }, opts)
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(6000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(140, window.__terr(140, 473) + 0.1, 473)
  })
  await sleep(20000) // боты на земле
  const vp = { x: 140, z: 473, yaw: 0.29 }
  const full = await measure(page, { ...vp, shadow: true, bloom: true })
  const noBloom = await measure(page, { ...vp, shadow: true, bloom: false })
  const noShadow = await measure(page, { ...vp, shadow: false, bloom: false })
  console.log(JSON.stringify({
    full, noBloom, noShadow,
    shadowCost: { calls: +(full.calls - noBloom.calls).toFixed(0), tris: +(full.tris - noBloom.tris).toFixed(0) },
    bloomCost: { calls: +(noBloom.calls - noShadow.calls).toFixed(0) },
    mainCalls: +noShadow.calls.toFixed(0),
  }, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
