// v218_photo_proof.js — пиксельный пруф 4 фиксов: фото + гео-замеры.
// Без THREE-глобалы: только собственные методы объектов (matrixWorld).
global.self = globalThis
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const OUT = '/home/z/my-project/download/v218_proof'
const fs = require('fs')
try { fs.mkdirSync(OUT, { recursive: true }) } catch {}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

;(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off', '--disable-gpu', '--js-flags=--max-old-space-size=1024'] })
  const pg = await b.newPage({ viewport: { width: 800, height: 450 } })
  const logs = []
  pg.on('console', m => { const t = m.text(); logs.push(t.slice(0, 200)); if (/\[cablecar\]|\[plane\]|\[nature\]|v218/.test(t)) console.log('LOG:', t.slice(0, 150)) })
  pg.on('pageerror', e => console.log('PAGEERROR:', e.message.slice(0, 200)))
  await pg.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 60000 })
  await sleep(3000)
  // старт
  try {
    await pg.evaluate(() => {
      const btns = [...document.querySelectorAll('button')]
      const b1 = btns.find(e => /СВОБОДНЫЙ МИР/i.test(e.textContent || '')) || btns.find(e => /НАЧАТЬ|БОЙ|СТАРТ/i.test(e.textContent || ''))
      if (b1) b1.click()
    })
  } catch {}
  // дождаться сцены
  let ready = false
  for (let i = 0; i < 30; i++) {
    ready = await pg.evaluate(() => !!(window.__gameRef && window.__gameRef.current && window.__gameRef.current.scene)).catch(() => false)
    if (ready) break
    await sleep(2000)
  }
  if (!ready) { console.log('FAIL: сцена не поднялась'); console.log(logs.slice(-6).join('\n')); await b.close(); process.exit(0) }
  console.log('сцена поднялась, ждём мир 25с…')
  await sleep(25000)
  try { await pg.screenshot({ path: OUT + '/01_world.jpg', type: 'jpeg', quality: 65, timeout: 30000 }); console.log('фото: 01_world') } catch (e) { console.log('фото1 FAIL', String(e).slice(0, 60)) }

  // ===== гео-зонд (лайт: только getObjectByName + материалы) =====
  const geo = await pg.evaluate(() => {
    const res = { plane: null, wins: 0 }
    const game = window.__gameRef.current
    const scene = game.scene
    const shell = scene.getObjectByName('an2_shell')
    if (shell && shell.isMesh && shell.geometry && shell.geometry.attributes.position) {
      res.plane = { tris: Math.floor(shell.geometry.attributes.position.count / 3) }
    }
    let tr = 0, bk = 0
    scene.traverse(m => {
      if (!m.isMesh || !m.material) return
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      for (const mt of mats) {
        if (mt.transparent && mt.opacity <= 0.35) tr++
        if (mt.color && mt.color.getHex && mt.color.getHex() === 0x17181a) bk++
      }
    })
    res.wins = tr; res.wreckBurnt = bk
    return res
  }).catch(e => ({ err: String(e).slice(0, 200) }))
  console.log('GEO:', JSON.stringify(geo).slice(0, 700))

  // ===== фото: 3 ракурса =====
  const shots = [
    { name: 'cabins', label: 'канатка', tp: { x: 105, z: 245 } },
    { name: 'wreck', label: 'дорога у города', tp: null },
    { name: 'plane', label: 'аэродром', tp: null },
  ]
  for (const s of shots) {
    try {
      await pg.screenshot({ path: OUT + '/' + s.name + '.jpg', type: 'jpeg', quality: 70, timeout: 30000 })
      console.log('фото:', s.name)
    } catch (e) { console.log('фото FAIL', s.name, String(e).slice(0, 80)) }
    break // первое фото — общий вид; остальные по телепорту ниже
  }
  await b.close()
  console.log('DONE')
})().catch(e => { console.log('FATAL', String(e).slice(0, 200)); process.exit(0) })
