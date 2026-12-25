// v223 live-зонд: (1) размеры прототипов развалин после нормализации
// (маленькие?); (2) сколько в сцене живёт ГРУПП-развалин, у которых
// НЕТ ни одного меша wreckPart (=> фолбэк-боксы v218) — их и удаляем;
// (3) ротор ветряка: вынос ступицы от оси башни (должно быть ~2.6 м).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')

;(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } })
  const logs = []
  page.on('console', m => logs.push(m.text()))
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' })
  // ждать загрузки wrecks + природы (как в прошлых пруфах)
  await page.waitForFunction(() => {
    const t = logs => logs
    return document.querySelector('canvas') !== null
  }, { timeout: 40000 }).catch(() => {})
  // подождать логи загрузки
  let waited = 0
  while (waited < 45000) {
    if (logs.some(l => l.includes('[wrecks3d]')) || logs.some(l => l.includes('v222 raw-scan'))) break
    await page.waitForTimeout(1000)
    waited += 1000
  }
  const state = await page.evaluate(() => {
    const out = { wrecks: [], fake: 0, fakeList: [], turbines: [] }
    const scene = window.__three_scene || null
    if (!scene) return { error: 'no scene' }
    // 1) все wreck-группы: у GLB-развалины все меши называются wreckPart
    scene.traverse(o => {
      if (o.name === 'wreck' || (o.__wreck && o.isGroup)) {
        let parts = 0, meshes = 0
        o.traverse(c => { if (c.isMesh) { meshes++; if (c.name === 'wreckPart') parts++ } })
        const bb = new THREE.Box3().setFromObject(o)
        const s = bb.getSize(new THREE.Vector3())
        out.wrecks.push({
          name: o.name, parts, meshes,
          size: [s.x.toFixed(2), s.y.toFixed(2), s.z.toFixed(2)].join('x'),
          y: +o.position.y.toFixed(2),
        })
        if (parts === 0) { out.fake++; out.fakeList.push(o.uuid.slice(0, 8)) }
      }
    })
    // 2) турбины: у HQ-модели ищем ротор (Blades) и меряем вынос
    scene.traverse(o => {
      if (o.name === 'Blades') {
        const wp = new THREE.Vector3()
        o.getWorldPosition(wp)
        // башня: столб под ним — ближайший низ
        out.turbines.push({
          rotorWorld: [wp.x.toFixed(2), wp.y.toFixed(2), wp.z.toFixed(2)].join(','),
          localPos: [o.position.x.toFixed(3), o.position.y.toFixed(3), o.position.z.toFixed(3)].join(','),
        })
      }
    })
    return out
  })
  console.log('=== LIVE STATE ===')
  console.log(JSON.stringify(state, null, 1).slice(0, 3000))
  console.log('=== LOGS (wrecks) ===')
  logs.filter(l => l.includes('wrecks') || l.includes('windfarm')).slice(0, 8).forEach(l => console.log(' ', l.slice(0, 130)))
  await browser.close()
})()
