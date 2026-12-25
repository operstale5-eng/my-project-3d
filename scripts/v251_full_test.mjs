// v251_full_test.mjs — полный тест v251: мир собирается, ошибки консоли,
// удалённые объекты отсутствуют, снегоход носом вперёд, time slicing
// фауны/ботов живой, канатка ходит. renderOff против OOM.
// Запуск: python3 -m http.server 8099 -d desktop-web + node scripts/v251_full_test.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
const errors = []
const warnings = []
page.on('pageerror', e => { errors.push(String(e).slice(0, 200)); console.log('[ERR]', String(e).slice(0, 160)) })
page.on('console', m => {
  const t = m.text()
  if (m.type() === 'error' && !/favicon/.test(t)) errors.push(t.slice(0, 200))
  if (m.type() === 'warning') warnings.push(t.slice(0, 160))
  if (/^\[/.test(t)) console.log('[pg]', t.slice(0, 130))
})
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=6&lite=3&mode=winter', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
await page.click('text=НАЧАТЬ МАТЧ')
let ready = false
for (let i = 0; i < 100 && !ready; i++) {
  await new Promise(r => setTimeout(r, 3000))
  ready = await page.evaluate(() => {
    const g = window.__game
    return !!(g && g.cable && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane'))
  }).catch(() => false)
}
console.log('=== мир готов:', ready)
await page.evaluate(() => { window.__game.renderOff = true })
await new Promise(r => setTimeout(r, 4000))

// 1) удалённые объекты: в сцене нет worldprop:industrial/farm_set/ski_gondola
const removed = await page.evaluate(() => {
  const g = window.__game
  const found = { industrial: 0, farm: 0, gondola: 0, deadbranch: 0, stump: 0, fallen: 0 }
  g.scene.traverse(o => {
    const n = o.name || ''
    if (n.includes('industrial_sf')) found.industrial++
    if (n.includes('farm_set_sf')) found.farm++
    if (n.includes('ski_gondola_sf')) found.gondola++
  })
  // пулы природы: dead_branch/stump/fallen
  const nat = window.__probe?.nat?.() ?? {}
  found.deadbranch = nat.protos ? (nat.protos['dead_branch'] ? 'ЕСТЬ_В_ПУЛЕ' : 0) : 'н/д'
  return found
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('=== УДАЛЁННЫЕ ОБЪЕКТЫ (все должны быть 0):', JSON.stringify(removed))

// 2) снегоход: направление носа. Спавн у канатки (105+12,245+6)
const snm = await page.evaluate(() => {
  const g = window.__game
  const vs = g.vehicles?.vehicles ?? g.vehicles?.list ?? []
  const list = Array.isArray(vs) ? vs : Object.values(vs)
  const snms = list.filter(v => v?.kind === 'snowmobile' || v?.def?.kind === 'snowmobile')
  if (!snms.length) return { n: 0 }
  const v = snms[0]
  // направление «вперёд» у машины: её yaw + нос. Проверяем позицию носа меша
  const mesh = v.mesh ?? v.group
  if (!mesh) return { n: snms.length, noMesh: true }
  const box = new (window.__THREE.Box3)().setFromObject(mesh)
  const c = box.getCenter(new (window.__THREE.Vector3)())
  // камера в игре смотрит по yaw; для теста: едем «вперёд» — gas
  return { n: snms.length, pos: [Math.round(v.pos?.x ?? c.x), Math.round(v.pos?.z ?? c.z)], yaw: +(v.yaw ?? 0).toFixed(2) }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('=== СНЕГОХОД:', JSON.stringify(snm))

// 3) тест езды: сесть на снегоход и газовать — проверяем смещение ВПЕРЁД (по yaw)
const drive = await page.evaluate(async () => {
  const g = window.__game
  const list = Array.isArray(g.vehicles.vehicles) ? g.vehicles.vehicles : Object.values(g.vehicles.vehicles ?? {})
  const v = list.find(x => x?.kind === 'snowmobile')
  if (!v) return { err: 'нет снегохода' }
  // телепорт игрока к снегоходу и посадка
  g.player.pos.set(v.pos.x, v.pos.y + 2, v.pos.z + 3)
  g.player.state = 'ground'
  let entered = false
  try { entered = g.vehicles.enter(v, g.player) } catch (e) {
    try { g.player.keys.f = true; g.vehicles.update(1 / 30, g.player, g.bots?.bots ?? []); g.player.keys.f = false; entered = v.occupied } catch (e2) { return { err: 'enter fail: ' + String(e2).slice(0, 80) } }
  }
  if (!entered && !v.occupied) return { err: 'не сел', occupied: v.occupied }
  const yaw = v.yaw ?? 0
  const fx = Math.sin(yaw), fz = Math.cos(yaw)   // «вперёд» машины
  const x0 = v.pos.x, z0 = v.pos.z
  // газ 1.5 с (dt 1/20); клавиши — КОДЫ (KeyW), как в player.keys
  g.player.keys.KeyW = true
  for (let i = 0; i < 30; i++) g.vehicles.update(1 / 20, g.player, g.bots?.bots ?? [])
  g.player.keys.KeyW = false
  const dx = v.pos.x - x0, dz = v.pos.z - z0
  const dot = dx * fx + dz * fz   // >0 = поехали НОСОМ вперёд
  return { yaw: +yaw.toFixed(2), moved: [Math.round(dx), Math.round(dz)], forwardDot: +dot.toFixed(2), noseFirst: dot > 0 }
}).catch(e => ({ err: String(e).slice(0, 200) }))
console.log('=== ЕЗДА СНЕГОХОДА (noseFirst должен быть true):', JSON.stringify(drive))

// 4) time slicing фауны: телепорт на угол карты — большинство далеко
const ts = await page.evaluate(() => {
  const g = window.__game
  const an = g.fauna?.animals ?? []
  g.player.pos.set(700, 30, 700)
  g.fauna.update(1 / 60, g.player.pos, true, true)
  const far = an.filter(a => Math.hypot(a.pos.x - 700, a.pos.z - 700) > 800).length
  const frozen = an.filter(a => !a.group.visible).length
  return { total: an.length, far800: far, invisibleAfterUpdate: frozen }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('=== TIME SLICING ФАУНЫ:', JSON.stringify(ts))

// 5) канатка жива: кабины движутся
const cable = await page.evaluate(() => {
  const g = window.__game
  const c = g.cable
  const d0 = c.cabins.map(x => +x.d.toFixed(1))
  for (let i = 0; i < 60; i++) c.update(1 / 60, g.player)
  const d1 = c.cabins.map(x => +x.d.toFixed(1))
  const moved = d0.some((v, i) => Math.abs(v - d1[i]) > 0.5)
  return { cabins: c.cabins.length, d0: d0.slice(0, 3), d1: d1.slice(0, 3), moved }
}).catch(e => ({ err: String(e).slice(0, 150) }))
console.log('=== КАНАТКА (moved=true):', JSON.stringify(cable))

// 6) статистика сцены: мешей/трисов после удалений (сравнение с v250: 11558/9.57 млн в lite=1)
const stats = await page.evaluate(() => {
  const g = window.__game
  let meshes = 0, tris = 0
  g.scene.traverse(m => {
    if (!m.isMesh && !m.isInstancedMesh) return
    meshes++
    const geo = m.geometry
    if (geo) tris += Math.round((geo.index ? geo.index.count : (geo.attributes?.position?.count ?? 0)) / 3) * (m.isInstancedMesh ? Math.max(1, m.count) : 1)
  })
  return { meshes, tris }
}).catch(e => ({ err: String(e).slice(0, 120) }))
console.log('=== СЦЕНА (lite=3):', JSON.stringify(stats))

fs.mkdirSync('/tmp/render', { recursive: true })
fs.writeFileSync('/tmp/render/v251_test.json', JSON.stringify({ errors, warnings: warnings.slice(0, 10), removed, snm, drive, ts, cable, stats }, null, 1))
console.log('\n=== ОШИБКИ СТРАНИЦЫ:', errors.length, errors.slice(0, 5))
console.log('=== DONE')
await browser.close()
