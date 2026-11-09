// v60_perf_after.js — контрольный замер ПОСЛЕ оптимизаций:
//  A) пик ДЕСАНТА (вид с 300 м вниз — худший случай для ФПС игрока)
//  B) покой на земле (боты далеко, бой скрыт) — структурная база
//  C) структура сцены: чанки/меши/материалы
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  // ===== A. ДЕСАНТ: прыжок, свободное падение ~8 с, купол, вид вниз =====
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    const p = g.player
    p.pitch = -0.9 // смотрим ВНИЗ на карту
    g.debugSkipRender = false
  })
  // замер в свободном падении (высота ~280 м)
  await sleep(3500)
  const drop = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const r = g.renderer
    await new Promise(res => setTimeout(res, 300))
    r.info.autoReset = false; r.info.reset()
    let frames = 0
    await new Promise(res => { const t = () => { frames++; if (frames >= 8) res(); else requestAnimationFrame(t) }; requestAnimationFrame(t) })
    const out = { calls: Math.round(r.info.render.calls / frames), tris: Math.round(r.info.render.triangles / frames), lines: Math.round(r.info.render.lines / frames), h: Math.round(g.player.pos.y), state: g.player.state }
    r.info.autoReset = true
    return out
  })
  console.log('A ДЕСАНТ:', JSON.stringify(drop))

  // ===== B. покой на земле (структурная база, динамика скрыта) =====
  await page.evaluate(() => { const g = window.__gameRef.current; g.debugSkipRender = true; const p = g.player; p.state='ground'; p.chutePhase='none'; p.pos.set(140, window.__terr(140,473)+0.1, 473); p.pitch = 0; p.yaw = 0.29 })
  await sleep(50000)
  const calm = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    const r = g.renderer
    await new Promise(res => setTimeout(res, 800))
    r.info.autoReset = false; r.info.reset()
    let frames = 0
    await new Promise(res => { const t = () => { frames++; if (frames >= 10) res(); else requestAnimationFrame(t) }; requestAnimationFrame(t) })
    const out = { calls: Math.round(r.info.render.calls / frames), tris: Math.round(r.info.render.triangles / frames) }
    r.info.autoReset = true
    g.debugSkipRender = true
    return out
  })
  console.log('B ПОКОЙ:', JSON.stringify(calm))

  // ===== C. структура =====
  const c = await page.evaluate(() => {
    const g = window.__gameRef.current
    let meshes = 0, cast = 0
    const mats = new Set()
    g.scene.traverse(o => { if (o.isMesh) { meshes++; if (o.castShadow) cast++; mats.add(o.material.uuid) } })
    return { bakeChunks: g.world.staticMeshes.length, sceneMeshes: meshes, castShadow: cast, distinctMats: mats.size }
  })
  console.log('C СТРУКТУРА:', JSON.stringify(c))
  console.log('ошибки страницы:', errs.length, errs.slice(0, 3))
  require('fs').mkdirSync('download/v60', { recursive: true })
  require('fs').writeFileSync('download/v60/perf_after.json', JSON.stringify({ drop, calm, structure: c, errs: errs.length }, null, 1))
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
