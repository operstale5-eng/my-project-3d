// v74_roof_probe.js — прицельная проверка черепицы:
//  P1. чанк крыш 6b5b4a: есть ли геометрия скатов (нормали ny>0.6)
//      и жив ли onBeforeCompile/программа
//  P2. кадр СВЕРХУ (парение 15 м над деревней): скат = вся нижняя
//      половина кадра — черепица обязана читаться
const fs = require('fs')
const LOG = '/tmp/v74_roof.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }

  await page.evaluate(() => {
    const g = window.__gameRef.current
    g.jumpFromPlane()
    if (g.zone) { g.zone.timer = 1e9; g.zone.state = 'waiting' }
    // ПОГОДА ВЫКЛ: дождь-частицы вокруг камеры + приглушённый свет
    // + сжатый туман (пелена на кадрах) — зондам нужна чистая сцена
    const w = g.weather
    if (w) { w.active = false; w.foggy = false; if (w.mesh) w.mesh.visible = false }
    if (g.scene.fog) { g.scene.fog.near = 140; g.scene.fog.far = 620 }
    g.ambientLight.intensity = 1.05
    g.sunLight.intensity = 1.6
    const t = g.world.towns.find(t => t.name && t.name.includes('ЛУГОВОЕ'))
    const p = g.player
    p.pos.set(t.x, t.baseH + 0.15, t.z); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
    p.hp = 100; p.yaw = 0; p.pitch = -0.04
    g.update()
  })
  await sleep(2000)
  // спрятать оверлей захвата мыши
  await page.evaluate(() => {
    document.querySelectorAll('div').forEach(d => {
      if (d.childElementCount === 0 && d.innerText && d.innerText.includes('ЗАХВАТИТЬ')) {
        if (d.parentElement) d.parentElement.style.display = 'none'
      }
    })
  })

  // ---------- P1: состояние чанка крыш ----------
  const probe = await page.evaluate(() => {
    const g = window.__gameRef.current
    const out = []
    g.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.normal) return
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const m of mats) {
        if (m.color && m.color.getHexString() === '6b5b4a') {
          const nor = o.geometry.attributes.normal
          let ups = 0, walls = 0, tot = nor.count
          for (let i = 0; i < tot; i++) {
            const ny = nor.getY(i)
            if (ny > 0.6) ups++
            if (Math.abs(ny) < 0.3) walls++
          }
          out.push({
            verts: tot, ups, walls,
            obc: typeof m.onBeforeCompile === 'function',
            detail: !!m.__detail,
            cpck: (m.customProgramCacheKey ? m.customProgramCacheKey() : '-').slice(0, 34),
          })
        }
      }
    })
    return out
  })
  log('P1 чанки 6b5b4a: ' + JSON.stringify(probe))

  // ---------- P2: кадр СВЕРХУ ----------
  const t = await page.evaluate(() => {
    const g = window.__gameRef.current
    const t = g.world.towns.find(t => t.name && t.name.includes('ЛУГОВОЕ'))
    return { x: t.x, z: t.z, baseH: t.baseH }
  })
  // 2а: почти вертикально вниз (план крыш)
  await page.evaluate(({ t }) => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(t.x + 2, t.baseH + 17, t.z + 2); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
    p.hp = 100; p.yaw = 0; p.pitch = -0.85
    g.update()
  }, { t })
  await sleep(1500)
  await page.screenshot({ path: '/tmp/v74_roofTop.jpg', type: 'jpeg', quality: 88 })
  log('кадр: v74_roofTop.jpg')
  // 2б: наклонно с ЮВ (скаты под углом + коньки)
  await page.evaluate(({ t }) => {
    const g = window.__gameRef.current, p = g.player
    p.pos.set(t.x + 12, t.baseH + 12, t.z + 12); p.vel.set(0, 0, 0)
    p.state = 'ground'; p.grounded = true; p.chutePhase = 'none'
    p.hp = 100
    const dx = t.x - (t.x + 12), dz = t.z - (t.z + 12)
    p.yaw = Math.atan2(-dx, -dz)
    p.pitch = -0.5
    g.update()
  }, { t })
  await sleep(1500)
  await page.screenshot({ path: '/tmp/v74_roofOblique.jpg', type: 'jpeg', quality: 88 })
  log('кадр: v74_roofOblique.jpg')
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
