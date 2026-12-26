// v211_live_hunt.js — живой матч: телепорт в лес, скрин «как у юзера»
// + дамп ВСЕХ растительных InstancedMesh-пулов (имя × count) и
// ближайших к игроку пулов (кто в кадре).
// Цель: увидеть «бумажные» деревья и понять, какой ключ кита их даёт.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const TARGETS = (process.argv[2] || '620,1420').split(';').map(s => { const [x, z] = s.split(',').map(Number); return { x, z } })

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage'] })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const logs = []
  page.on('console', m => logs.push(m.text()))
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try { await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 }) }
  catch (e) { console.log('КНОПКА НЕ НАЙДЕНА:', logs.slice(-5).join(' / ').slice(0, 300)); await browser.close(); process.exit(1) }
  for (let i = 0; i < 240; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(400) }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break; await sleep(300) }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase))

  let planted = 0
  for (let i = 0; i < 60; i++) {
    planted = await page.evaluate(() => {
      let n = 0
      if (!window.__gameRef?.current?.scene) return 0
      window.__gameRef.current.scene.traverse(o => { if (o.isInstancedMesh) n++ })
      return n
    })
    if (planted > 0) break
    await sleep(2000)
  }
  console.log('InstancedMesh-пулов:', planted)

  for (const t of TARGETS) {
    await page.evaluate(({ x, z }) => {
      const g = window.__gameRef.current
      g.player.pos.set(x, 250, z)
      g.player.vel.set(0, 0, 0)
      g.yaw = Math.PI * 0.75; g.pitch = -0.08
      if (g.setCameraMode) g.setCameraMode('fp')
    }, t)
    await sleep(5000)
    // падение+приземление: дождаться ground
    for (let i = 0; i < 100; i++) { if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break; await sleep(300) }
    // камера на уровне глаз: игрок уже стоит
    await sleep(1500)
    const label = `x${t.x}_z${t.z}`.replace(/-/g, 'm')
    await page.screenshot({ path: `/home/z/my-project/download/v211_hunt_${label}.png` })
    // дамп пулов: имя × count, сортировка по близости к игроку
    const pools = await page.evaluate(({ x, z }) => {
      const g = window.__gameRef.current
      const out = []
      g.scene.traverse(o => {
        if (!o.isInstancedMesh) return
        // центр пула: усредняем матрицы инстансов (первые 64)
        const m = new THREE.Matrix4()
        let px = 0, pz = 0, n = 0
        const cnt = Math.min(o.count, 64)
        for (let i = 0; i < cnt; i++) { o.getMatrixAt(i, m); const p = new THREE.Vector3().setFromMatrixPosition(m); px += p.x; pz += p.z; n++ }
        if (n) { px /= n; pz /= n }
        const dist = Math.hypot(px - x, pz - z)
        out.push({ name: o.name, count: o.count, dist: Math.round(dist) })
      })
      return out.sort((a, b) => a.dist - b.dist).slice(0, 25)
    }, t)
    console.log(`=== ПУЛЫ возле ${t.x},${t.z} (по дистанции): ===`)
    pools.forEach(p => console.log(`  ${p.name} x${p.count} (центр ~${p.dist}м)`))
    console.log('скрин: download/v211_hunt_' + label + '.png')
  }

  const perf = await page.evaluate(() => ({ __perf: window.__perf || null, phase: window.__gameRef?.current?.phase }))
  console.log('ПЕРФ:', JSON.stringify(perf))
  const bad = logs.filter(l => /error|fail/i.test(l) && /nature|birch|forest|atlas/i.test(l))
  console.log('ОШИБКИ ПРИРОДЫ:', bad.length ? bad.slice(0, 6) : 'чисто')
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
