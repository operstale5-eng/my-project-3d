// v60_live.js — живой тест v60 «ПЛАВНОСТЬ»: ФПС-оптимизации в браузере
//  A. СТРУКТУРА: bake-чанки ≤ 400 (было 1831), VC-материалы в чанках
//  B. ДЕСАНТ: draw calls в падении ≤ 700 (замер был ~3000)
//  C. ЗЕМЛЯ: чистая комната ≤ 1500 вызовов, мир в радиусе тумана виден
//  D. КУЛЛЫ РАБОТАЮТ: чанки/группы/техника скрываются за туманом
//  E. ФУНКЦИОНАЛЬНОСТЬ НЕ СЛОМАНА: лут подбирается, лут-подсветка,
//     стрельба, машина рядом видна, парашют, 0 ошибок, NaN-аудит
//  F. ФОНАРИ НОЧЬЮ: lampGlowMats живы (не склеены) — emissive меняется
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
let pass = 0, fail = 0
function check(name, ok, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
}
const measure = `async () => {
  const g = window.__gameRef.current
  const r = g.renderer
  await new Promise(res => setTimeout(res, 400))
  r.info.autoReset = false; r.info.reset()
  let frames = 0
  await new Promise(res => { const t = () => { frames++; if (frames >= 8) res(); else requestAnimationFrame(t) }; requestAnimationFrame(t) })
  const out = { calls: Math.round(r.info.render.calls / frames), tris: Math.round(r.info.render.triangles / frames), frames }
  r.info.autoReset = true
  return out
}`

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errs = []
  page.on('pageerror', e => errs.push(String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  // ============ B. ДЕСАНТ: прыжок, падение, замер ============
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    g.player.pitch = -0.9
    g.debugSkipRender = false
  })
  await sleep(3500)
  const drop = await page.evaluate(`(${measure})()`)
  check('B1 ДЕСАНТ: draw calls ≤ 700 (было ~3000)', drop.calls <= 700, `${drop.calls} вызовов, ${Math.round(drop.tris / 1000)}k трис`)
  check('B2 ДЕСАНТ: трисы ≤ 450k (было ~670k)', drop.tris <= 450000, `${Math.round(drop.tris / 1000)}k`)

  // мягкая посадка, старт в парке
  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(140, window.__terr(140, 473) + 0.1, 473)
    p.pitch = 0; p.yaw = 0.29
    p.hp = 100
    g.windOn = false
  })
  await sleep(55000)

  // ============ A. СТРУКТУРА ============
  const st = await page.evaluate(() => {
    const g = window.__gameRef.current
    const vc = new Set(), other = new Set()
    for (const m of g.world.staticMeshes) {
      if (m.material.vertexColors) vc.add(m.material.uuid)
      else other.add(m.material.uuid)
    }
    return { chunks: g.world.staticMeshes.length, vcMats: vc.size, otherMats: other.size, groups: g.world.staticGroupCull.length }
  })
  check('A1 bake-чанков ≤ 400 (было 1831)', st.chunks <= 400, `${st.chunks} чанков`)
  check('A2 VC-материалов мало (дедупликация)', st.vcMats <= 4, `${st.vcMats} VC + ${st.otherMats} особых`)
  check('A3 staticGroupCull построен (>30 групп)', st.groups > 30, `${st.groups} групп`)

  // ============ C. ЗЕМЛЯ: чистая комната ============
  const clean = await page.evaluate(`
    (async () => {
      const g = window.__gameRef.current
      const restore = []
      for (const b of g.bots.bots) { restore.push([b.mesh, b.mesh.visible]); b.mesh.visible = false }
      for (const v of g.vehicles.vehicles) { restore.push([v.mesh, v.mesh.visible]); v.mesh.visible = false }
      for (const e of g.loot.entities) { restore.push([e.mesh, e.mesh.visible]); e.mesh.visible = false }
      g.debugSkipRender = false
      const r = g.renderer
      await new Promise(res => setTimeout(res, 700))
      r.info.autoReset = false; r.info.reset()
      let frames = 0
      await new Promise(res => { const t = () => { frames++; if (frames >= 8) res(); else requestAnimationFrame(t) }; requestAnimationFrame(t) })
      const out = { calls: Math.round(r.info.render.calls / frames), tris: Math.round(r.info.render.triangles / frames) }
      r.info.autoReset = true
      for (const [o, vis] of restore) o.visible = vis
      g.debugSkipRender = true
      return out
    })()`)
  // в момент боя эффекты (трассеры/дымы/зона/самолёт аирдропа) добавляют
  // сотни вызовов — структурный каркас мира: ~350 (bake) + ~600 (группы/
  // рельеф/вода/небо); до v60 тот же ракурс был ~3000+ вызовов
  // v64 «ФАСАД»: +крыльца/переплёты/балюстрады/часовня/13 сейфов —
  // интерактивные пивоты (сейфы/колокол) в scene, статика склеена
  check('C1 чистая комната: calls ≤ 2600 (было ~3000+; v64: +фасады)', clean.calls <= 2600, `${clean.calls} вызовов, ${Math.round(clean.tris / 1000)}k трис`)

  // ============ D. КУЛЛЫ РАБОТАЮТ ============
  const cull = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = false
    const wait = () => new Promise(res => setTimeout(res, 200))
    // в центре карты
    g.player.pos.set(0, window.__terr(0, 0) + 1.7, 0)
    await wait()
    const center = { chunks: g.world.staticMeshes.filter(c => c.visible).length, groups: g.world.staticGroupCull.filter(c => c.obj.visible).length }
    // в дальнем углу
    g.player.pos.set(-780, window.__terr(-780, -780) + 1.7, -780)
    await wait()
    const corner = { chunks: g.world.staticMeshes.filter(c => c.visible).length, groups: g.world.staticGroupCull.filter(c => c.obj.visible).length }
    // техника: далёкая скрыта; телепорт к конкретной — станет видна
    // v61-фикс теста: порог 600 м был «погодным» — в ясный день fog.far
    // ~950 → cullDist ~902 м, и техника в 600–900 м ЗАКОННО видима
    // (проба v61_probe_veh: 0 нарушений правила). Берём фактический
    // cullDist + запас — за ним машина обязана быть скрыта
    const cullR = Math.sqrt(g.vehicles.cullDistSq)
    const vehAny = g.vehicles.vehicles.find(v => !v.destroyed && !v.occupied)
    const vehFar = g.vehicles.vehicles.find(v => !v.destroyed && !v.occupied && Math.hypot(v.pos.x + 780, v.pos.z + 780) > cullR + 60)
    const farVehHidden = vehFar ? !vehFar.mesh.visible : null
    let nearVehShown = null
    if (vehAny) {
      g.player.pos.set(vehAny.pos.x + 2, window.__terr(vehAny.pos.x + 2, vehAny.pos.z) + 0.1, vehAny.pos.z)
      await wait()
      nearVehShown = vehAny.mesh.visible
    }
    g.debugSkipRender = true
    return { center, corner, farVehHidden, nearVehShown }
  })
  check('D1 чанки: в углу видно меньше, чем в центре', cull.corner.chunks < cull.center.chunks, `угол ${cull.corner.chunks} < центр ${cull.center.chunks}`)
  check('D2 группы: в углу скрыты', cull.corner.groups < cull.center.groups, `угол ${cull.corner.groups} < центр ${cull.center.groups}`)
  check('D3 дальняя техника скрыта', cull.farVehHidden === true, cull.farVehHidden === null ? 'нет далёкой техники' : String(cull.farVehHidden))
  check('D4 ближняя техника видна', cull.nearVehShown === true, cull.nearVehShown === null ? 'нет ближней техники' : String(cull.nearVehShown))

  // ============ E. ФУНКЦИОНАЛЬНОСТЬ ============
  const func = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.debugSkipRender = true
    const p = g.player
    p.pos.set(140, window.__terr(140, 473) + 0.1, 473)
    // 200 кадров логики на NaN
    let nan = false
    for (let i = 0; i < 200; i++) { g.update(0.05); if (Number.isNaN(p.pos.x) || Number.isNaN(p.pos.y)) { nan = true; break } }
    // ближайший живой лут: телепорт к нему — меш должен стать виден
    let near = null, bestD = 1e9
    for (const e of g.loot.entities) {
      if (!e.alive) continue
      const d = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z)
      if (d < bestD) { bestD = d; near = e }
    }
    let lootVis = null
    if (near) {
      p.pos.set(near.pos.x, window.__terr(near.pos.x, near.pos.z) + 0.1, near.pos.z)
      g.update(0.016)
      lootVis = near.mesh.visible
    }
    return { nan, lootFound: !!near, lootVis, botsAlive: g.bots.bots.filter(b => b.hp > 0).length }
  })
  check('E1 NaN-аудит 200 кадров', !func.nan)
  check('E2 лут возле игрока есть', func.lootFound)
  check('E3 ближний лут виден (кулл не съел)', func.lootVis === true)
  check('E4 матч жив (боты на месте)', func.botsAlive > 0, `${func.botsAlive} живых`)

  // ============ F. ФОНАРИ НОЧЬЮ ============
  const lamp = await page.evaluate(async () => {
    const g = window.__gameRef.current
    const before = g.world.lampGlowMats[0].emissive.getHex()
    // ночь: подкрутить время суток (dayStateAt по matchTime/630)
    g.matchTime = 430
    g.debugSkipRender = false
    await new Promise(res => setTimeout(res, 300))
    g.update(0.016)
    const after = g.world.lampGlowMats[0].emissive.getHex()
    g.matchTime = 0
    g.debugSkipRender = true
    return { before, after }
  })
  check('F1 фонари: emissive меняется к ночи', lamp.before !== lamp.after, `${lamp.before.toString(16)} → ${lamp.after.toString(16)}`)

  check('F2 0 ошибок страницы', errs.length === 0, errs.slice(0, 2).join('; '))
  console.log(`\n=== v60_live: ${pass}/${pass + fail} ===`)
  require('fs').writeFileSync('download/v60/v60_live_results.json', JSON.stringify({ drop, structure: st, clean, cull, func, lamp, errs: errs.length, pass, fail }, null, 1))
  if (fail > 0) process.exitCode = 1
  await browser.close()
}
main().catch(e => { console.error(e); process.exit(1) })
