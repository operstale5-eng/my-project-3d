// v73_rollback_probe.js — верификация отката pre-realism (v71 cfafc9c):
//  A. САЛОН: кадры персонажей в самолёте (2 борта)
//  B. МАТЕРИАЛЫ: Lambert вернулся, Standard нет
//  C. РАЗРЕШЕНИЕ: renderScale=1, буфер = viewport
//  D. FPS: салон + земля по 5 с
const fs = require('fs')
const LOG = '/tmp/v73_probe.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.getByRole('button', { name: '▶ НАЧАТЬ МАТЧ' }).click({ timeout: 90000 })
  for (let i = 0; i < 300; i++) { if (await page.evaluate(() => window.__gameRef?.current?.phase) === 'plane') break; await sleep(300) }
  log('phase=' + await page.evaluate(() => window.__gameRef?.current?.phase))
  await sleep(3000)

  // B+C: цензус материалов + рендерер
  const info = await page.evaluate(() => {
    const g = window.__gameRef.current
    const seen = new Set(); const counts = {}
    g.scene.traverse(o => {
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : [])
      for (const m of mats) { if (seen.has(m.uuid)) continue; seen.add(m.uuid); counts[m.type] = (counts[m.type] || 0) + 1 }
    })
    const r = g.renderer
    return {
      counts, renderScale: g.renderScale, basePixelRatio: g.basePixelRatio,
      pr: r.getPixelRatio(), buf: r.domElement.width + 'x' + r.domElement.height,
      calls: r.info.render.calls, tris: r.info.render.triangles
    }
  })
  log('materials: ' + JSON.stringify(info.counts))
  log(`renderScale=${info.renderScale} basePR=${info.basePixelRatio} pr=${info.pr} buf=${info.buf} calls=${info.calls} tris=${info.triangles}`)

  // A: кадры салона — лавки с бортами по обе стороны
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.yaw = Math.PI / 2; g.player.pitch = -0.12; g.update() })
  await sleep(700)
  await page.screenshot({ path: '/tmp/v73_plane_a.jpg', type: 'jpeg', quality: 85 })
  await page.evaluate(() => { const g = window.__gameRef.current; g.player.yaw = -Math.PI / 2; g.player.pitch = -0.12; g.update() })
  await sleep(700)
  await page.screenshot({ path: '/tmp/v73_plane_b.jpg', type: 'jpeg', quality: 85 })
  log('кадры салона: /tmp/v73_plane_a.jpg, /tmp/v73_plane_b.jpg')

  // D: прыжок → телепорт на землю (как v71_live), FPS мира 5 с
  await page.evaluate(() => {
    const g = window.__gameRef.current, p = g.player
    g.jumpFromPlane()
    p.pos.set(-614, 8, -110); p.state = 'ground'; p.grounded = true
    p.vel.set(0, 0, 0); p.chutePhase = 'none'; p.yaw = 0; p.pitch = -0.1
  })
  await sleep(2500)
  const fpsGround = await page.evaluate(() => new Promise(res => {
    let n = 0; const t0 = performance.now()
    const tick = () => { n++; if (performance.now() - t0 < 5000) requestAnimationFrame(tick); else res(n / 5) }
    requestAnimationFrame(tick)
  }))
  const s2 = await page.evaluate(() => ({ rs: window.__gameRef.current.renderScale, pr: window.__gameRef.current.renderer.getPixelRatio(), buf: window.__gameRef.current.renderer.domElement.width + 'x' + window.__gameRef.current.renderer.domElement.height }))
  log(`FPS земля: ${fpsGround.toFixed(1)} (renderScale=${s2.rs}, pr=${s2.pr}, buf=${s2.buf})`)
  log('pageerrors: ' + (errors.length ? JSON.stringify(errors.slice(0, 5)) : 'нет'))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
