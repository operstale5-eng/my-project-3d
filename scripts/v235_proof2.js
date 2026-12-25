// v235_proof2.js — пруф через СВОБОДНЫЙ МИР: спавн сразу на земле,
// без самолёта/падения (пик памяти freefall убивал chrome).
// Свободный мир: лут спавнится? проверим; если нет — телепорт к
// любым entities лута. Скрины: фолбэк → GLB.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  const log = m => console.log(new Date().toISOString().slice(11, 19), m)
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 60000 })
  log('загрузилась')
  await sleep(3500)
  await page.getByRole('button', { name: /СВОБОДНЫЙ МИР/ }).click({ timeout: 15000 })
  log('клик свободный мир')
  // спавн на земле почти сразу
  for (let i = 0; i < 120; i++) {
    let st = ''
    try { st = await page.evaluate(() => window.__gameRef?.current?.player?.state) } catch { log('evaluate dead'); break }
    if (st === 'ground') { log('на земле'); break }
    await sleep(400)
  }
  await sleep(1500)
  // сколько лута и какие kinds
  const stat = await page.evaluate(() => {
    const g = window.__gameRef.current
    const loot = g.loot?.entities ?? []
    const kinds = {}
    for (const e of loot) kinds[e.item.kind] = (kinds[e.item.kind] || 0) + 1
    return { total: loot.length, kinds }
  }).catch(() => null)
  log('лут: ' + JSON.stringify(stat))
  // телепорт к ammo
  const t1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const loot = (g.loot?.entities ?? []).filter(e => e.alive)
    const p = g.player.pos
    const d = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    const a = loot.filter(e => e.item.kind === 'ammo').sort((x, y) => d(x) - d(y))[0]
    if (!a) return null
    g.player.pos.set(a.pos.x + 0.9, a.pos.y + 1.6, a.pos.z + 0.4)
    return { kind: a.item.kind, id: a.item.id }
  }).catch(() => null)
  log('ammo-цель: ' + JSON.stringify(t1))
  await sleep(800)
  await page.screenshot({ path: '/tmp/v235_p_ammo1.png' }).catch(() => log('scr1 fail'))
  await sleep(5000)
  await page.screenshot({ path: '/tmp/v235_p_ammo2.png' }).catch(() => log('scr2 fail'))
  log('ammo снят')
  // броня
  const t2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const loot = (g.loot?.entities ?? []).filter(e => e.alive)
    const p = g.player.pos
    const d = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    const a = loot.filter(e => e.item.kind === 'vest' || e.item.kind === 'helmet').sort((x, y) => d(x) - d(y))[0]
    if (!a) return null
    g.player.pos.set(a.pos.x + 1.1, a.pos.y + 1.6, a.pos.z + 0.4)
    return { kind: a.item.kind, id: a.item.id }
  }).catch(() => null)
  log('armor-цель: ' + JSON.stringify(t2))
  await sleep(1200)
  await page.screenshot({ path: '/tmp/v235_p_armor.png' }).catch(() => log('scr3 fail'))
  // медицина
  const t3 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const loot = (g.loot?.entities ?? []).filter(e => e.alive)
    const p = g.player.pos
    const d = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    const a = loot.filter(e => e.item.kind === 'heal' && ['firstaid', 'medkit', 'energy', 'painkiller'].includes(e.item.id)).sort((x, y) => d(x) - d(y))[0]
    if (!a) return null
    g.player.pos.set(a.pos.x + 0.9, a.pos.y + 1.6, a.pos.z + 0.4)
    return { kind: a.item.kind, id: a.item.id }
  }).catch(() => null)
  log('heal-цель: ' + JSON.stringify(t3))
  await sleep(1200)
  await page.screenshot({ path: '/tmp/v235_p_heal.png' }).catch(() => log('scr4 fail'))
  // draw calls + FPS
  const perf = await page.evaluate(() => {
    const g = window.__gameRef.current
    return { calls: g.renderer?.info?.render?.calls ?? -1, tris: g.renderer?.info?.render?.triangles ?? -1 }
  }).catch(() => null)
  log('perf: ' + JSON.stringify(perf))
  await browser.close().catch(() => {})
  log('готово')
})().catch(e => { console.error('FAIL', String(e).slice(0, 150)); process.exit(1) })
