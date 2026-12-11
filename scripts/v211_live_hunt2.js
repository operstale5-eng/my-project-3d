// v211_live_hunt2.js — «СВОБОДНЫЙ МИР» (без ботов/зоны): телепорт в лес,
// скрин «как у юзера», дамп растительных пулов по дистанции до игрока.
// Меньше нагрузки, чем полный матч → headless-SwiftShader выживает.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const TARGETS = (process.argv[2] || '620,1420').split(';').map(s => { const [x, z] = s.split(',').map(Number); return { x, z } })

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2048'] })
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  const logs = []
  page.on('console', m => logs.push(m.text()))
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 300)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try { await page.getByRole('button', { name: '▲ СВОБОДНЫЙ МИР' }).click({ timeout: 20000 }) }
  catch (e) { console.log('КНОПКА НЕ НАЙДЕНА:', logs.slice(-5).join(' / ').slice(0, 300)); await browser.close(); process.exit(1) }
  // ждём сцену/ground
  for (let i = 0; i < 200; i++) { if (await page.evaluate(() => window.__gameRef?.current?.player?.state === 'ground').catch(() => false)) break; await sleep(500) }
  const ph = await page.evaluate(() => window.__gameRef?.current?.phase).catch(() => null)
  console.log('фаза:', ph, '| игрок:', await page.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null))

  let pools0 = 0
  for (let i = 0; i < 45; i++) {
    pools0 = await page.evaluate(() => { let n = 0; window.__gameRef?.current?.scene?.traverse(o => { if (o.isInstancedMesh) n++ }); return n }).catch(() => -1)
    if (pools0 > 0) break
    await sleep(2000)
  }
  console.log('InstancedMesh-пулов:', pools0)

  for (const t of TARGETS) {
    await page.evaluate(({ x, z }) => {
      const g = window.__gameRef.current
      g.player.pos.set(x, 120, z)
      g.player.vel.set(0, -2, 0)
      g.yaw = Math.PI * 0.75; g.pitch = -0.08
      if (g.setCameraMode) g.setCameraMode('fp')
    }, t).catch(e => { throw new Error('tp: ' + e) })
    for (let i = 0; i < 120; i++) { if (await page.evaluate(() => window.__gameRef?.current?.player?.state === 'ground').catch(() => false)) break; await sleep(300) }
    await sleep(3500)
    const label = `x${t.x}_z${t.z}`.replace(/-/g, 'm')
    await page.screenshot({ path: `/home/z/my-project/download/v211_hunt_${label}.png` })
    const pools = await page.evaluate(({ x, z }) => {
      const out = []
      window.__gameRef.current.scene.traverse(o => {
        if (!o.isInstancedMesh) return
        const m = new THREE.Matrix4()
        let px = 0, pz = 0, n = 0
        const cnt = Math.min(o.count, 48)
        for (let i = 0; i < cnt; i++) { o.getMatrixAt(i, m); const p = new THREE.Vector3().setFromMatrixPosition(m); px += p.x; pz += p.z; n++ }
        if (n) { px /= n; pz /= n }
        out.push({ name: o.name, count: o.count, dist: Math.round(Math.hypot(px - x, pz - z)) })
      })
      return out.sort((a, b) => a.dist - b.dist).slice(0, 22)
    }, t)
    console.log(`=== ПУЛЫ возле ${t.x},${t.z}: ===`)
    pools.forEach(p => console.log(`  ${p.name} x${p.count} (~${p.dist}м)`))
  }
  console.log('ПЕРФ:', JSON.stringify(await page.evaluate(() => window.__perf || null).catch(() => null)))
  const bad = logs.filter(l => /error|fail/i.test(l) && /nature|birch|atlas|forest/i.test(l))
  console.log('ОШИБКИ ПРИРОДЫ:', bad.length ? bad.slice(0, 6) : 'чисто')
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
