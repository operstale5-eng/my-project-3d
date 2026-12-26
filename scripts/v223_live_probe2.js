// v223 live-зонд ЧЕРЕЗ ИГРУ (паттерн v210): матч → прыжок →
// телепорт к ветропарку Т3 → замер ротора; затем к развалинам
// (по WRECK_SPAWNS/addCarWreck) → размеры и фолбэк-детект.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage']
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const logs = []
  page.on('console', m => logs.push(m.text()))
  page.on('pageerror', e => logs.push('PAGEERROR: ' + String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try {
    await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 20000 })
  } catch (e) {
    console.log('КНОПКА НЕ НАЙДЕНА:', logs.slice(-5).join(' / ').slice(0, 300))
    await browser.close(); process.exit(1)
  }
  for (let i = 0; i < 240; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break
    await sleep(400)
  }
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break
    await sleep(300)
  }
  console.log('фаза:', await page.evaluate(() => window.__gameRef?.current?.phase))

  // ============ 1. ТУРБИНА Т3 (x:42,z:-550): замер ротора ============
  const turbine = await page.evaluate(() => {
    const g = window.__gameRef.current
    const THREE = g.scene.constructor // нет; берём из geometry utils
    // телепорт к флагману
    g.player.pos.set(42, 25, -550)
    const out = { rotors: [] }
    g.scene.traverse(o => {
      if (o.name === 'Blades') {
        const wp = new (Object.getPrototypeOf(o.position).constructor)()
        o.getWorldPosition(wp)
        out.rotors.push({
          world: [wp.x, wp.y, wp.z].map(v => +v.toFixed(2)),
          local: [o.position.x, o.position.y, o.position.z].map(v => +v.toFixed(3)),
          parent: o.parent?.name || '(anon)',
        })
      }
    })
    // башни: ищем ветряки по группам с именем от windfarmhq (обход)
    out.turbineGroups = []
    g.scene.traverse(o => {
      if ((o.isGroup || o.isObject3D) && o.children?.length > 3) {
        let blades = 0, towerMeshes = 0
        o.traverse(c => { if (c.name === 'Blades') blades++; if (c.isMesh && c.material && !c.name) towerMeshes++ })
        if (blades > 0 && o.position && Math.abs(o.position.z + 550) < 30 && o.position.y > 5) {
          out.turbineGroups.push({
            pos: [o.position.x, o.position.y, o.position.z].map(v => +v.toFixed(2)),
            blades,
          })
        }
      }
    })
    return out
  })
  console.log('=== ТУРБИНЫ (роторы) ===')
  console.log(JSON.stringify(turbine, null, 1))

  // ============ 2. РАЗВАЛИНЫ: замер по сцене ============
  const wrecks = await page.evaluate(() => {
    const g = window.__gameRef.current
    const res = { groups: 0, glbParts: 0, fakeBoxes: 0, list: [] }
    g.scene.traverse(o => {
      if (o.name === 'wreck') {
        res.groups++
        let parts = 0, meshes = 0
        o.traverse(c => { if (c.isMesh) { meshes++; if (c.name === 'wreckPart') parts++ } })
        // размер через Box3 у THREE из сцены
        const bb = new o.constructorBox3 ? null : null
        res.list.push({
          pos: [o.position.x, o.position.y, o.position.z].map(v => +v.toFixed(1)),
          parts, meshes,
          scale: +o.scale.x.toFixed(2),
        })
        if (parts === 0) res.fakeBoxes++
        else res.glbParts += parts
      }
    })
    return res
  })
  console.log('=== РАЗВАЛИНЫ ===')
  console.log(JSON.stringify(wrecks, null, 1).slice(0, 2500))

  // размеры прототипов через logger: попросим игру (нет API) —
  // вместо этого Box3 по мешам wreckPart:
  const sizes = await page.evaluate(() => {
    const g = window.__gameRef.current
    // THREE доступен через конструктор любого меша
    let THREE = null
    g.scene.traverse(o => { if (!THREE && o.isMesh) THREE = o.geometry.constructor }
    )
    return 'skip'
  })
  console.log('=== ЛОГИ ===')
  logs.filter(l => l.includes('wrecks3d') || l.includes('windfarm')).slice(0, 10).forEach(l => console.log(' ', l.slice(0, 140)))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
