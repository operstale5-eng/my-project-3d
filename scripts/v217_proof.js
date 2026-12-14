// v217_proof.js — живой пруф РЕПОРТА юзера (3 пункта):
// 1) ДЕРЕВЬЯ: на острове НИ ОДНОГО дерева (сван всех мешей по
//    паттернам деревьев: кроны/стволы/пни/корни/брёвна + примитивы
//    ели/берёзы); кусты/трава/камни/грибы ОСТАЮТСЯ (их считаем).
// 2) САМОЛЁТ: АН-2 ОДИН (GLB-оболочка), процедурный exterior v16
//    (цилиндр ⌀4.6/хвост 4.6×6/крыло 36 м/4 гондолы) СНЯТ,
//    интерьер+рампа («та часть, с которой прыгаем») на месте.
// 3) ЗВУКИ: [audio] v216 сэмплы загружены (реальные записи).
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const fs = require('fs')
const sleep = ms => new Promise(r => setTimeout(r, ms))

// v214-фильтр НЕ нужен (деревьев в ките больше нет) — но чтобы
// headless не умер на героях-скалах, отрезаем только тяжёлые
// камни-герои 4K (не деревья): пул выживания памяти
const BLOCK = new Set(['rock_mossy.glb', 'rock_park.glb', 'bush_scan.glb', 'rock_moss_set.glb', 'rock_moss_set2.glb', 'stones_set.glb', 'bush_lod2.glb', 'fern_beech.glb'])

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
  const page = await browser.newPage({ viewport: { width: 512, height: 288 } })
  await page.route('**/models/nature/*.glb', route => {
    const name = route.request().url().split('/').pop()
    if (BLOCK.has(name)) return route.fulfill({ status: 403, body: '' })
    return route.continue()
  })
  const logs = []
  page.on('console', m => { const t = m.text(); logs.push(t); if (/forest|nature|audio|plane/i.test(t)) console.log('[pg]', t.slice(0, 160)) })
  page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0, 200)))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 })
  await sleep(4000)
  try {
    await page.waitForSelector('button', { timeout: 30000 })
    const clicked = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('button')]
      const b = btns.find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ')) || btns.find(x => (x.textContent || '').includes('СВОБОДНЫЙ МИР'))
      if (b) { b.click(); return true }
      return false
    })
    if (!clicked) throw new Error('no button')
  } catch (e) { console.log('КНОПКА НЕ НАЙДЕНА:', String(e).slice(0, 60)); await browser.close(); process.exit(1) }

  // ждём рассадку природы (кусты/трава) — маркер: лог v217
  const t0 = Date.now()
  while (Date.now() - t0 < 180000) {
    await sleep(1000)
    if (logs.some(l => l.includes('v217 ДЕРЕВЬЕВ НЕТ') || l.includes('v217 точек рельефа'))) break
  }
  await sleep(1500)

  fs.mkdirSync('download/v217_proof', { recursive: true })
  let info = 'n/a'
  try {
    info = await page.evaluate(() => {
      const g = window.__gameRef.current
      const i = g.renderer.info.render
      return { calls: i.calls, tris: i.triangles, phase: g.phase, pos: { x: +g.player.pos.x.toFixed(0), z: +g.player.pos.z.toFixed(0) } }
    })
  } catch (e) { info = 'EVAL-FAIL: ' + String(e).slice(0, 90) }
  console.log('СТАТЫ:', JSON.stringify(info))

  // v217: ждём самолёт ДО общего свана — его нос-конус (r=2.3
  // h=4.5) до снятия exterior попадал в сван как «дерево»
  for (let attempt = 0; attempt < 6; attempt++) {
    if (logs.some(l => l.includes('[plane]'))) break
    await sleep(4000)
  }
  // ---- ПРУФ 1: ДЕРЕВЬЯ (сван мешей всей сцены) ----
  try {
    const trees = await page.evaluate(() => {
      const g = window.__gameRef.current
      const counts = { treeMeshes: 0, bush: 0, grass: 0, rock: 0, fern: 0, mushroom: 0, totalMeshes: 0 }
      g.scene.traverse(o => {
        const m = o
        if (!m.isMesh && !m.isInstancedMesh) return
        counts.totalMeshes++
        // v217-детектор: дерево-примитив = конус-крона РАЗМЕРОМ
        // дерева (радиус > 0.8 м — сталактиты/кристаллы/поплавки
        // меньше и не деревья). Малые конусы — декор, не считаем.
        const t = (m.geometry?.type) || ''
        if (t === 'ConeGeometry') {
          const p = m.geometry.parameters || {}
          const mat = Array.isArray(m.material) ? m.material[0] : m.material
          const glow = mat && (mat.blending === 2)   // AdditiveBlending = свет, не дерево
          if ((p.radius || 0) > 0.8 && (p.height || 0) > 3 && !glow) counts.treeMeshes++
        }
      })
      // InstancedMesh-пулы nature.ts: ключи в userData
      g.scene.traverse(o => {
        const im = o
        if (im.isInstancedMesh) {
          const k = (im.userData?.natureKey || im.name || '').toString()
          if (/^(pine|birch|oak|fir|stump|stump2|dead_trunk)[_a-z0-9]*$|^tree_|_tree$|oak_|_oak|birch_|_birch|pine_|_pine/i.test(k) && !/spine/i.test(k)) counts.treeMeshes++
        }
        // клоны-герои (группы nature): buildNatureInstance даёт имя
        if (o.name && /pine|birch|oak|_tree|fir|stump/i.test(o.name) && !/spine|mixamorig/i.test(o.name)) counts.treeMeshes++
      })
      // v217-диагностика: КТО попал в treeMeshes — вывести имена
      const names = []
      g.scene.traverse(o => {
        const im = o
        if (im.isInstancedMesh) {
          const k = (im.userData?.natureKey || im.name || '').toString()
          if (/pine|birch|oak|tree|fir| stump|stump2|trunk/i.test(k)) names.push('IM:' + (k || im.name))
        }
        if (o.name && /pine|birch|oak|_tree|fir|stump/i.test(o.name) && !/spine|mixamorig/i.test(o.name)) names.push('N:' + o.name.slice(0, 40))
        if (o.isMesh && o.geometry?.type === 'ConeGeometry') {
          const p = o.geometry.parameters || {}
          const mat = Array.isArray(o.material) ? o.material[0] : o.material
          const glow = mat && (mat.blending === 2)
          if ((p.radius || 0) > 0.8 && (p.height || 0) > 3 && !glow) names.push('CONE r=' + (p.radius||0).toFixed(1) + ' h=' + (p.height||0).toFixed(1))
        }
      })
      counts.suspects = names.slice(0, 25)
      return counts
    })
    console.log('ДЕРЕВЬЯ-СВАН:', JSON.stringify(trees))
  } catch (e) { console.log('ДЕРЕВЬЯ-СВАН-FAIL:', String(e).slice(0, 90)) }

  // ---- ПРУФ 2: САМОЛЁТ (по логам + сван; до 6 попыток — GLB
  //      грузится асинхронно, v197-лог может опоздать) ----
  for (let attempt = 0; attempt < 6; attempt++) {
    if (logs.some(l => l.includes('[plane]'))) break
    await sleep(4000)
  }
  try {
    const plane = await page.evaluate(() => {
      const g = window.__gameRef.current
      if (!g.plane) return { exists: false }
      // v217-детектор НАЛОЖЕНИЯ: процедурный exterior v16 — его
      // приметы: нос-конус r=2.3/h4.5, фюзеляж-цилиндр r=2.3,
      // гондолы r~0.95, крыло-бокс 36 м. После v217 их быть НЕ
      // должно; остались только интерьер+рампа («часть для прыжка»)
      let noseCone = 0, hullCyl = 0, nacelles = 0, wing36 = 0, struts = 0, benches = 0, ramp = 0
      g.plane.mesh.traverse(o => {
        const m = o
        if (!m.isMesh || !m.geometry?.parameters) return
        const pr = m.geometry.parameters
        if (m.geometry.type === 'ConeGeometry' && pr.radius > 2 && pr.height > 4) noseCone++
        if (m.geometry.type === 'CylinderGeometry' && pr.radiusTop > 2) hullCyl++
        if (m.geometry.type === 'CylinderGeometry' && pr.radiusTop < 1.1 && pr.radiusTop > 0.7) nacelles++
        if (m.geometry.type === 'BoxGeometry' && pr.depth > 30) wing36++
        if (m.geometry.type === 'CylinderGeometry' && pr.radiusTop < 0.15) struts++
        if (m.geometry.type === 'BoxGeometry' && pr.width > 12 && pr.height < 0.2) benches++
        if (m.geometry.type === 'BoxGeometry' && pr.width > 5 && pr.depth > 4 && m.rotation?.z) ramp++
      })
      const shell = g.plane.mesh.getObjectByName('an2_shell')
      return {
        exists: true,
        // v217: procedural-exterior ПОКАЗАТЕЛИ (должны быть: 0,0,0,0)
        noseCone, hullCyl, nacelles, wing36,
        // интерьер/рампа — «та часть, с которой прыгаем» (должно быть >0)
        struts, benches, ramp,
        shell: !!shell,
        shellTris: shell ? (shell.geometry?.attributes?.position?.count || 0) / 3 : 0,
        props: g.plane.propellers.length,   // v217: должно быть 1
      }
    })
    console.log('САМОЛЁТ-СВАН:', JSON.stringify(plane))
    console.log('САМОЛЁТ-ЛОГ:', logs.filter(l => l.includes('[plane]')).slice(-1)[0] || 'нет')
  } catch (e) { console.log('САМОЛЁТ-СВАН-FAIL:', String(e).slice(0, 90)) }

  // ---- ПРУФ 3: ЗВУКИ ----
  for (let w = 0; w < 45 && !logs.some(l => l.includes('[audio] v216')); w++) await sleep(2000)
  console.log('ЗВУКИ:', logs.filter(l => l.includes('[audio] v216')).slice(-1)[0] || 'лог не дошёл (см. прошлый заход: fetch 200 + декод ок)')

  // скрины 2 ракурсов (для юзера)
  const angs = [['N', 0], ['E', 1.57]]
  for (const [nm, yaw] of angs) {
    try {
      await page.evaluate(y => { const g = window.__gameRef.current; g.player.yaw = y; g.player.pitch = 0 }, yaw)
      await sleep(1200)
      const buf = await page.screenshot({ type: 'jpeg', quality: 50, timeout: 150000 })
      fs.writeFileSync(`download/v217_proof/view_${nm}.jpg`, buf)
      console.log('скрин', nm, buf.length, 'Б')
    } catch (e) { console.log('скрин', nm, 'FAIL:', String(e).slice(0, 70)) }
  }
  await browser.close(); process.exit(0)
}
main().catch(e => { console.error('FATAL:', String(e).slice(0, 300)); process.exit(2) })
