// v235_verify.js — проверка v235.1 ПРЯМО В ИГРЕ (статический бандл desktop-web):
//   node scripts/v235_verify.js audit          — подсчёт lootglb_* / lootfb по видам,
//                                                уникальность узлов, размеры GLB в мире
//   node scripts/v235_verify.js shots <a|b>    — крупные скрины предметов (камера вниз)
// Скрины → download/v235_пруф_<имя>.jpg (CDP, чтобы не зависеть от canvas).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const OUT = '/home/z/my-project/download/'
const log = m => console.log(new Date().toISOString().slice(11, 19), m)

// тот же маппинг, что в src/lib/game/lootglb.ts (lootGlbKey)
function keyOf(kind, id) {
  if (kind === 'ammo') return { '9mm': 'ammo_9mm', '45acp': 'ammo_45', '12g': 'ammo_old' }[id]
    ?? (['bolt', 'flare', 'rocket'].includes(id) ? null : 'ammo_rifle')
  if (kind === 'heal') return { firstaid: 'firstaid', medkit: 'medkit', painkiller: 'pills', energy: 'energy' }[id] ?? null
  if (kind === 'vest') return 'vest'
  if (kind === 'helmet') return 'helmet'
  if (kind === 'grenade') return 'grenade'
  return null
}

;(async () => {
  const mode = process.argv[2] || 'audit'
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--memory-pressure-off'] })
  // VP=640x360 (переменная окружения) — меньше вьюпорт → меньше память
  // программного рендера, страница живёт дольше
  const [vw, vh] = (process.env.VP || '960x540').split('x').map(Number)
  const page = await browser.newPage({ viewport: { width: vw, height: vh } })
  await page.goto('http://localhost:8090', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(3000)
  // клик через DOM: на маленьком вьюпорте кнопка может быть вне экрана
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(el => /СВОБОДНЫЙ МИР/.test(el.textContent || ''))
    if (!b) throw new Error('нет кнопки СВОБОДНЫЙ МИР')
    b.click()
  })
  for (let i = 0; i < 100; i++) {
    try { if (await page.evaluate(() => window.__gameRef?.current?.player?.state) === 'ground') break } catch { break }
    await sleep(400)
  }
  log('на земле')

  if (mode === 'audit') {
    // ждём, пока все предметы с GLB-ключом получат GLB (не дольше 45 с)
    let a
    // страница под swiftshader может умереть от нехватки памяти — не виснем
    try {
    for (let i = 0; i < 40; i++) {
      a = await Promise.race([page.evaluate(({ src }) => {
        const keyOf = new Function('kind', 'id', 'return (' + src + ')(kind, id)')
        const g = window.__gameRef.current
        const ents = (g.loot?.entities ?? []).filter(e => e.alive)
        const stat = {}, seen = new Map(), sizes = {}
        let shared = 0, holders = 0
        for (const e of ents) {
          const key = keyOf(e.item.kind, e.item.id)
          if (!key) continue
          holders++
          if (seen.has(e.mesh)) shared++
          seen.set(e.mesh, 1)
          const kids = e.mesh.children
          for (const c of kids) { if (seen.has(c)) shared++; seen.set(c, 1) }
          const glb = kids.find(c => (c.name || '').startsWith('lootglb_'))
          const fb = kids.find(c => (c.name || '').startsWith('lootfb'))
          const k = `${e.item.kind}:${e.item.id}→${key}`
          const s = stat[k] || (stat[k] = { glb: 0, fb: 0, none: 0, nomesh: 0 })
          if (glb) {
            s.glb++
            if (!sizes[key]) {
              // мировой bbox GLB-ребёнка по bbox геометрий мешей
              let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
              glb.updateMatrixWorld(true)
              glb.traverse(o => {
                if (!o.isMesh || !o.geometry) return
                if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
                const b = o.geometry.boundingBox
                if (!b) return
                for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
                  const v = b.min.clone().set(x, y, z).applyMatrix4(o.matrixWorld)
                  mn = [Math.min(mn[0], v.x), Math.min(mn[1], v.y), Math.min(mn[2], v.z)]
                  mx = [Math.max(mx[0], v.x), Math.max(mx[1], v.y), Math.max(mx[2], v.z)]
                }
              })
              sizes[key] = { size: mx.map((v, i) => +(v - mn[i]).toFixed(3)), low: +(mn[1] - e.mesh.position.y).toFixed(3) }
            }
          } else if (fb) s.fb++
          else s.none++
        }
        const other = {}
        for (const e of ents) if (!keyOf(e.item.kind, e.item.id)) other[e.item.kind] = (other[e.item.kind] || 0) + 1
        return { total: ents.length, holders, shared, stat, sizes, other }
      }, { src: keyOf.toString() }), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), +(process.env.EVT || 120000)))])
      const pending = Object.values(a.stat).reduce((s, v) => s + v.fb + v.none, 0)
      if (i % 3 === 0 || !pending) log('ожидают GLB: ' + pending)
      if (!pending) break
      await sleep(1000)
    }
    } catch (e) { log('страница недоступна: ' + String(e).slice(0, 90)) }
    if (!a) { await browser.close().catch(() => {}); return }
    fs.writeFileSync(OUT + 'v235_пруф_аудит.json', JSON.stringify(a, null, 1))
    log(`сущностей лута: ${a.total}, с GLB-ключом: ${a.holders}, общих узлов: ${a.shared}`)
    for (const [k, v] of Object.entries(a.stat)) log(`  ${k.padEnd(26)} GLB:${v.glb} фолбэк:${v.fb} без модели:${v.none}`)
    log('  размеры GLB (м) / низ над опорой: ' + JSON.stringify(a.sizes))
    log('  прочие виды (без GLB-ключа): ' + JSON.stringify(a.other))
    await browser.close().catch(() => {})
    return
  }

  // ---------- скрины ----------
  await page.evaluate(() => {
    document.querySelectorAll('[class*="overlay"], [class*="capture"], [class*="hint"]').forEach(el => { el.style.display = 'none' })
    document.querySelectorAll('div,section').forEach(el => {
      if (el.childElementCount === 0 && /ЗАХВАТ|КЛИКНИТЕ|захват мыши/i.test(el.textContent || '')) el.style.display = 'none'
    })
  }).catch(() => {})
  // ждём первый GLB в мире (не дольше 40 с); страница под swiftshader может
  // умереть от нехватки памяти — каждый опрос с таймаутом, не виснем
  let ready = false
  for (let i = 0; i < 80 && !ready; i++) {
    const n = await Promise.race([
      page.evaluate(() => (window.__gameRef.current.loot?.entities ?? [])
        .filter(e => e.alive && e.mesh.children.some(c => (c.name || '').startsWith('lootglb_'))).length),
      sleep(8000).then(() => -1),
    ]).catch(() => -1)
    if (i % 4 === 0) log('GLB-предметов в мире: ' + n)
    if (n < 0) break
    if (n > 0) ready = true
    else await sleep(500)
  }
  log(ready ? 'GLB в мире — снимаем' : 'GLB не дождались, снимаю что есть')
  const cdp = await page.context().newCDPSession(page)
  const plans = {
    a: [['ammo', ['9mm'], 'патроны_9мм'], ['ammo', ['556', '545', '762'], 'патроны_винтовочные'],
        ['heal', ['firstaid'], 'аптечка'], ['heal', ['medkit'], 'медпакет']],
    b: [['heal', ['energy'], 'энергетик'], ['vest', null, 'жилет'], ['helmet', null, 'шлем'], ['grenade', null, 'граната']],
  }
  const group = process.argv[3] || 'a'
  const skip = +(process.argv[4] || 0)   // пропустить N ближайших (если предмет за стеной)
  for (const [kind, ids, name] of plans[group]) {
    const r = await page.evaluate(({ kind, ids, skip }) => {
      const g = window.__gameRef.current
      const loot = (g.loot?.entities ?? []).filter(e => e.alive)
      const p = g.player.pos
      const d = e => (e.pos.x - p.x) ** 2 + (e.pos.z - p.z) ** 2
      // только предметы, у которых уже GLB
      const t = loot.filter(e => e.item.kind === kind && (!ids || ids.includes(e.item.id))
        && e.mesh.children.some(c => (c.name || '').startsWith('lootglb_'))).sort((x, y) => d(x) - d(y))[skip]
      if (!t) return null
      const dist = 1.15, ang = 0.9
      g.player.pos.set(t.pos.x + Math.sin(ang) * dist, t.pos.y - 0.18, t.pos.z + Math.cos(ang) * dist)
      const dx = t.pos.x - g.player.pos.x, dz = t.pos.z - g.player.pos.z
      g.player.yaw = Math.atan2(-dx, -dz)
      g.player.pitch = -Math.atan2(1.45, Math.hypot(dx, dz))
      return { kind: t.item.kind, id: t.item.id, kids: t.mesh.children.map(c => c.name) }
    }, { kind, ids, skip }).catch(e => 'ERR ' + String(e).slice(0, 80))
    await sleep(1800)
    try {
      const s = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 78 })
      fs.writeFileSync(`${OUT}v235_пруф_${name}.jpg`, Buffer.from(s.data, 'base64'))
    } catch { }
    log(`${name}: ${JSON.stringify(r)}`)
  }
  await browser.close().catch(() => {})
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) })
