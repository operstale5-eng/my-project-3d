// v234_proof.js — пруф новых моделей лута: стартуем матч, прыгаем,
// TELEPORT к ближайшему луту (не ждём ходьбы), снимаем предметы
// крупно. Сравнение с экранами юзера (красный куб «патроны»,
// белый куб «бинт»).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(5000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break
    await sleep(300)
  }
  console.log('на земле, ждём спавн лута…')
  await sleep(6000)
  // телепорт к первому попавшемуся ammo/heal луту и взгляд на него
  const result = await page.evaluate(() => {
    const g = window.__gameRef?.current
    if (!g) return { error: 'нет gameRef' }
    // ищем лут-сущности через сцену: узлы с name item3d_* / группы лута
    // проще: телепорт к ближайшей позиции лута из loot-менеджера
    const loot = g.loot?.entities?.filter(e => e.alive) ?? []
    const kinds = {}
    for (const e of loot) kinds[e.item.kind] = (kinds[e.item.kind] || 0) + 1
    // ближайшие ammo и heal
    const p = g.player.pos
    const near = kind => loot.filter(e => e.item.kind === kind)
      .sort((a, b) => (a.pos.distanceTo?.(p) ?? 0) - (b.pos.distanceTo?.(p) ?? 0))[0]
    const target = near('ammo') ?? near('heal') ?? loot[0]
    if (!target) return { error: 'лут не найден', total: loot.length }
    // телепорт в 1.2 м от предмета
    const dx = 1.2, dz = 0.4
    g.player.pos.set(target.pos.x + dx, target.pos.y + 1.7, target.pos.z + dz)
    return { kinds, total: loot.length, target: { kind: target.item.kind, id: target.item.id, x: target.pos.x, y: target.pos.y, z: target.pos.z } }
  })
  console.log('лут:', JSON.stringify(result).slice(0, 400))
  await sleep(2500) // кадр перерисуется
  await page.mouse.move(480, 270)
  await page.screenshot({ path: '/tmp/v234_loot1.png' })
  // второй скрин: heal (бинт/аптечка)
  const r2 = await page.evaluate(() => {
    const g = window.__gameRef?.current
    const loot = g.loot?.entities?.filter(e => e.alive && e.item.kind === 'heal') ?? []
    const p = g.player.pos
    const target = loot.sort((a, b) => (a.pos.distanceTo?.(p) ?? 0) - (b.pos.distanceTo?.(p) ?? 0))[0]
    if (!target) return null
    g.player.pos.set(target.pos.x + 1.1, target.pos.y + 1.7, target.pos.z + 0.3)
    return { kind: target.item.kind, id: target.item.id }
  })
  console.log('heal-цель:', JSON.stringify(r2))
  await sleep(2500)
  await page.screenshot({ path: '/tmp/v234_loot2.png' })
  // третий: жилет/шлем
  const r3 = await page.evaluate(() => {
    const g = window.__gameRef?.current
    const loot = g.loot?.entities?.filter(e => e.alive && (e.item.kind === 'vest' || e.item.kind === 'helmet')) ?? []
    const p = g.player.pos
    const target = loot.sort((a, b) => (a.pos.distanceTo?.(p) ?? 0) - (b.pos.distanceTo?.(p) ?? 0))[0]
    if (!target) return null
    g.player.pos.set(target.pos.x + 1.1, target.pos.y + 1.7, target.pos.z + 0.3)
    return { kind: target.item.kind, id: target.item.id }
  })
  console.log('armor-цель:', JSON.stringify(r3))
  await sleep(2500)
  await page.screenshot({ path: '/tmp/v234_loot3.png' })
  await browser.close()
  console.log('скрины: /tmp/v234_loot1.png /tmp/v234_loot2.png /tmp/v234_loot3.png')
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
