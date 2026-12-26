// v235_proof.js — живой пруф: матч → прыжок → телепорт к ближайшему
// ammo/heal/vest луту → 2 скрина: сразу (фолбэк v234) и после паузы
// (GLB-замена). Плюс draw calls до/после.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(3500)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
  for (let i = 0; i < 150; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 200; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break
    await sleep(300)
  }
  console.log('на земле')
  await sleep(2500)
  // телепорт к ammo-луту
  const t1 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const loot = g.loot?.entities?.filter(e => e.alive) ?? []
    const p = g.player.pos
    const dist = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    const ammo = loot.filter(e => e.item.kind === 'ammo').sort((a, b) => dist(a) - dist(b))[0]
    if (!ammo) return null
    g.player.pos.set(ammo.pos.x + 1.0, ammo.pos.y + 1.6, ammo.pos.z + 0.5)
    return { kind: ammo.item.kind, id: ammo.item.id }
  })
  console.log('цель 1 (ammo):', JSON.stringify(t1))
  await sleep(1200)
  await page.screenshot({ path: '/tmp/v235_ammo_fallback.png' })
  await sleep(6000)
  await page.screenshot({ path: '/tmp/v235_ammo_glb.png' })
  // телепорт к vest/helmet
  const t2 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const loot = g.loot?.entities?.filter(e => e.alive) ?? []
    const p = g.player.pos
    const dist = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    const armor = loot.filter(e => e.item.kind === 'vest' || e.item.kind === 'helmet').sort((a, b) => dist(a) - dist(b))[0]
    if (!armor) return null
    g.player.pos.set(armor.pos.x + 1.2, armor.pos.y + 1.6, armor.pos.z + 0.5)
    return { kind: armor.item.kind, id: armor.item.id }
  })
  console.log('цель 2 (броня):', JSON.stringify(t2))
  await sleep(2000)
  await page.screenshot({ path: '/tmp/v235_armor_glb.png' })
  // к heal
  const t3 = await page.evaluate(() => {
    const g = window.__gameRef.current
    const loot = g.loot?.entities?.filter(e => e.alive) ?? []
    const p = g.player.pos
    const dist = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
    const heal = loot.filter(e => e.item.kind === 'heal' && ['firstaid', 'medkit', 'painkiller', 'energy'].includes(e.item.id)).sort((a, b) => dist(a) - dist(b))[0]
    if (!heal) return null
    g.player.pos.set(heal.pos.x + 1.0, heal.pos.y + 1.6, heal.pos.z + 0.5)
    return { kind: heal.item.kind, id: heal.item.id }
  })
  console.log('цель 3 (медицина):', JSON.stringify(t3))
  await sleep(2500)
  await page.screenshot({ path: '/tmp/v235_heal_glb.png' })
  // draw calls
  const dc = await page.evaluate(() => {
    const r = window.__gameRef?.current?.renderer
    return r ? r.info.render.calls : -1
  })
  console.log('draw calls:', dc)
  await browser.close()
  console.log('скрины готовы')
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
