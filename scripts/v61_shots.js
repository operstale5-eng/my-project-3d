// v61_shots.js: скриншоты фичи v61 для README.
// ВАЖНО (выяснено отладкой): в headless swiftshader рендер ~3 fps,
// а dt игры клампится до 0.05 — при включённом рендере игровое время
// течёт ~6× медленнее реального. Потому: ожидания — на логике
// (debugSkipRender=true, ~60 fps), рендер включается ТОЛЬКО на миг
// снимка. Наведение — по базису камеры игры (YXZ: yaw=atan2(-dx,-dz))
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(9000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 60000 })
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  await page.evaluate(() => { const g = window.__gameRef.current; g.jumpFromPlane(); g.player.pitch = -0.9 })
  await sleep(3500)
  await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.state = 'ground'; p.chutePhase = 'none'
    p.pos.set(139, window.__terr(139, 522) + 0.1, 522)
    p.hp = 100
    g.debugSkipRender = true // логика на полной скорости
    p.inv.slots[0] = { weaponId: 'flare', mag: 1, att: [] }
    p.inv.ammo.flare = 3
    p.switchSlot(0)
    p.pitch = 0.42
    p.yaw = 0.2
  })
  await sleep(900)
  // убираем центральный оверлей «КЛИКНИТЕ...» (в headless lock невозможен):
  // фейкуем pointerLockElement + событие — React прячет подсказку
  await page.evaluate(() => {
    const c = document.querySelector('canvas')
    Object.defineProperty(document, 'pointerLockElement', { get: () => c, configurable: true })
    document.dispatchEvent(new Event('pointerlockchange'))
  })
  // 1. ЗВЕЗДА: рендер включаем ДО выстрела (первый кадр swiftshader
  // идёт 300-600 мс — иначе снимаем СТАРЫЙ буфер) — в кадр попадают
  // дульная вспышка, звезда по линии прицела и пунктир шлейфа
  const fired = await page.evaluate(() => {
    const g = window.__gameRef.current
    const p = g.player
    p.pitch = 0.42; p.yaw = 0.2
    g.debugSkipRender = false
    // ночь: звезда с её PointLight на тёмном небе — это её час
    // (днём крошечная точка терялась в ярком небе)
    g.matchTime = 630
    p.tryFire()
    return g.flares.length
  })
  console.log('FIRE: flares =', fired)
  await sleep(2600) // ~0.4 c игрового времени: звезда в ~27 м над линией прицела
  const st = await page.evaluate(() => {
    const g = window.__gameRef.current
    const f = g.flares[0]
    return f ? { d: Math.round(g.player.pos.distanceTo(f.mesh.position)), y: Math.round(f.mesh.position.y) } : null
  })
  console.log('STAR:', JSON.stringify(st))
  await page.screenshot({ path: 'download/v61/v61_star.jpg', quality: 72, type: 'jpeg' })
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  // 2. МАЯК: ждать падения (игровое ~8 c) и встать в 9 м
  let beacon = null
  for (let i = 0; i < 60; i++) { await sleep(500); beacon = await page.evaluate(() => { const f = window.__gameRef.current.flares[0]; return f ? { burnT: +f.burnT.toFixed(1) } : null }); if (beacon && beacon.burnT >= 0) break }
  console.log('BEACON:', JSON.stringify(beacon))
  const baim = await page.evaluate(() => {
    const g = window.__gameRef.current
    const f = g.flares[0]
    if (!f) return null
    // в上方-сбоку: маяк часто отскакивает от крыш/стен и лежит за
    // постройками — с верхнего ракурса ничего не перекрывает обзор
    const px = f.mesh.position.x + 6, pz = f.mesh.position.z + 6
    g.player.pos.set(px, window.__terr(px, pz) + 7.5, pz)
    const eye = g.player.pos.clone(); eye.y += 1.6
    const d = f.mesh.position.clone().sub(eye); const len = Math.max(0.001, d.length())
    g.player.yaw = Math.atan2(-d.x, -d.z)
    g.player.pitch = Math.asin(Math.max(-1, Math.min(1, d.y / len)))
    g.debugSkipRender = false
    return { d: Math.round(len), burnT: +f.burnT.toFixed(1) }
  })
  console.log('BEACON AIM:', JSON.stringify(baim))
  await sleep(1500)
  await page.screenshot({ path: 'download/v61/v61_beacon.jpg', quality: 72, type: 'jpeg' })
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  // 3. ЯЩИК №2: борт (~11 c) + спуск (~23 c) игрового времени
  let box = null
  for (let i = 0; i < 120; i++) { await sleep(700); box = await page.evaluate(() => { const b = window.__gameRef.current.airdrop2box; return b ? { landed: b.landed, y: Math.round(b.pos.y) } : null }); if (box && box.landed) break }
  console.log('BOX:', JSON.stringify(box))
  const caim = await page.evaluate(() => {
    const g = window.__gameRef.current
    const b = g.airdrop2box
    if (!b) return null
    g.player.hp = 100
    const px = b.pos.x - 13, pz = b.pos.z
    g.player.pos.set(px, window.__terr(px, pz) + 0.1, pz)
    const eye = g.player.pos.clone(); eye.y += 1.6
    const d = b.pos.clone().sub(eye); const len = Math.max(0.001, d.length())
    g.player.yaw = Math.atan2(-d.x, -d.z)
    g.player.pitch = Math.asin(Math.max(-1, Math.min(1, d.y / len)))
    g.debugSkipRender = false
    return { d: Math.round(len), pitch: +g.player.pitch.toFixed(2) }
  })
  console.log('BOX AIM:', JSON.stringify(caim))
  await sleep(1800)
  await page.screenshot({ path: 'download/v61/v61_crate.jpg', quality: 72, type: 'jpeg' })
  await page.evaluate(() => { window.__gameRef.current.debugSkipRender = true })
  await browser.close()
}
main().catch(e => { console.error('CRASH:', e); process.exit(2) })
