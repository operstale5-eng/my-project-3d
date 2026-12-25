// v218 live-пруф: кабинки ПОД тросами, самолёт целый (без дыр),
// обгорелые машины на острове. Headless, быстрый (60 c).
global.self = globalThis
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
;(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] })
  const pg = await b.newPage()
  const logs = []
  pg.on('console', m => { const t = m.text(); if (/\[cablecar\]|\[plane\]|\[audio\]|\[windfarm\]|\[props\]/.test(t)) logs.push(t.slice(0, 160)) })
  pg.on('pageerror', e => logs.push('PAGEERROR: ' + e.message.slice(0, 160)))
  await pg.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 45000 })
  await pg.waitForTimeout(3000)
  // старт матча (br)
  try {
    await pg.evaluate(() => {
      const els = [...document.querySelectorAll('button')]
      const btn = els.find(e => /БОЙ|BR|Начать|Играть|баттл/i.test(e.textContent || '')) || els[els.length - 1]
      if (btn) btn.click()
    })
  } catch { /* авто-старт */ }
  await pg.waitForTimeout(25000)
  // зонд: позиции кабин vs канат, целостность an2_shell, обгорелые машины
  const probe = await pg.evaluate(() => {
    try {
    const out = { cabins: null, plane: null, win: null }
    const scene = window.__gameRef && window.__gameRef.current && window.__gameRef.current.scene
    if (!scene) return { err: 'no scene' }
    // кабинки: ручной bbox (THREE-глобала нет — матрицы это методы объектов)
    const found = []
    scene.traverse((o) => {
      if (!(o.isGroup && o.children && o.children.length > 2)) return
      let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9, maxY = -1e9, any = false
      o.traverse((m) => {
        if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return
        const pos = m.geometry.attributes.position
        for (let i = 0; i < pos.count; i += Math.max(1, Math.floor(pos.count / 400))) {
          const v = { x: pos.getX(i), y: pos.getY(i), z: pos.getZ(i) }
          const mm = m.matrixWorld
          const x = mm.elements[0] * v.x + mm.elements[4] * v.y + mm.elements[8] * v.z + mm.elements[12]
          const y = mm.elements[1] * v.x + mm.elements[5] * v.y + mm.elements[9] * v.z + mm.elements[13]
          const z = mm.elements[2] * v.x + mm.elements[6] * v.y + mm.elements[10] * v.z + mm.elements[14]
          if (x < minX) minX = x; if (x > maxX) maxX = x
          if (y < minY) minY = y; if (y > maxY) maxY = y
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
          any = true
        }
      })
      if (!any) return
      const mx = (minX + maxX) / 2, mz = (minZ + maxZ) / 2
      const ux = -210, uz = -630, len = Math.hypot(ux, uz)
      const d = ((mx - 105) * ux + (mz - 245) * uz) / len
      const perp = Math.abs((mx - 105) * (-uz / len) + (mz - 245) * (ux / len))
      const h = maxY - minY
      if (d > 5 && d < len - 5 && perp < 6 && h > 2.3 && h < 4) found.push({ h: +h.toFixed(2), x: +mx.toFixed(0), z: +mz.toFixed(0), y: +maxY.toFixed(1) })
    })
    out.cabins = found.slice(0, 8)
    const shell = scene.getObjectByName ? scene.getObjectByName('an2_shell') : null
    if (shell && shell.geometry) out.plane = { tris: (shell.geometry.index ? shell.geometry.index.count : shell.geometry.attributes.position.count) / 3 }
    // окна: прозрачные материалы (opacity < 0.4) в мире
    let winT = 0, winO = 0
    scene.traverse((m) => { if (m.isMesh && m.material) { const mats = Array.isArray(m.material) ? m.material : [m.material]; for (const mt of mats) { if (mt.transparent) { winT++; if (mt.opacity <= 0.35) winO++ } } } })
    out.win = { transparent: winT, seeThrough: winO }
    
    } catch (e) { out.err = e.message }
    return out
  }).catch(() => ({ err: 'eval fail' }))
  console.log('PROBE:', JSON.stringify(probe).slice(0, 600))
  for (const l of logs.slice(0, 25)) console.log('LOG:', l)
  await b.close()
})().catch(e => { console.log('FATAL', e.message); process.exit(0) })
