// v250_audit_scene.mjs — аудит сцены: что рисуется/крутится вне зоны
// видимости. Рендер отключаем флагом renderOff (v156 ТИМЛАПС), сцена
// живёт, обходим дерево вручную + ручной фрустум (без GPU).
// Запуск: python3 -m http.server 8099 -d desktop-web + этот скрипт.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
const page = await browser.newPage({ viewport: { width: 640, height: 400 } })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 160)))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&lite=1', { waitUntil: 'domcontentloaded', timeout: 60000 })
await page.waitForSelector('text=НАЧАТЬ МАТЧ', { timeout: 40000 })
await page.click('text=НАЧАТЬ МАТЧ')
let ready = false
for (let i = 0; i < 100 && !ready; i++) {
  await new Promise(r => setTimeout(r, 3000))
  ready = await page.evaluate(() => {
    const g = window.__game
    return !!(g && g.cable && g.player && g.renderer && (g.phase === 'playing' || g.phase === 'plane'))
  }).catch(() => false)
}
console.log('мир готов:', ready)
// РЕНДЕР ВЫКЛ: игра живёт (логика/анимации), GPU не рисует
await page.evaluate(() => { window.__game.renderOff = true })
await new Promise(r => setTimeout(r, 2000))

// аудит в двух точках: Луговое (-180,-160) и Обсерватория (-150,-420)
for (const spot of [{ name: 'ЛУГОВОЕ', x: -180, z: -160 }, { name: 'ЗЕНИТ', x: -150, z: -420 }]) {
  const rep = await page.evaluate(async (spot) => {
    const g = window.__game
    const T = window.__THREE
    g.player.pos.set(spot.x, 40, spot.z)
    g.player.vel.set(0, 0, 0)
    g.camera.position.set(spot.x, 42, spot.z + 2)
    g.camera.lookAt(spot.x - 200, 20, spot.z - 200)
    g.camera.updateMatrixWorld(true)
    g.camera.updateProjectionMatrix()
    g.scene.updateMatrixWorld(true)
    // ручной фрустум из камеры
    const frustum = new T.Frustum()
    frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse))
    // статистика
    const classes = {}
    const stats = { meshes: 0, tris: 0, nocull: 0, invisible: 0, inView: 0, outView: 0, trisInView: 0 }
    const sphere = new T.Sphere()
    g.scene.traverse(m => {
      if (!m.isMesh && !m.isInstancedMesh && !m.isPoints && !m.isLine) return
      stats.meshes++
      let tris = 0
      const geo = m.geometry
      if (geo) {
        const cnt = geo.index ? geo.index.count : (geo.attributes?.position?.count ?? 0)
        tris = Math.round(cnt / 3) * (m.isInstancedMesh ? Math.max(1, m.count) : 1)
      }
      stats.tris += tris
      if (m.visible === false) { stats.invisible++; return }
      // корневой владелец
      let r = m, depth = 0
      while (r.parent && r.parent !== g.scene && depth < 10) { r = r.parent; depth++ }
      const key = (r.name || 'root') + (m.userData?.tag ? '/' + m.userData.tag : '')
      const k = key.slice(0, 40)
      if (!classes[k]) classes[k] = { n: 0, tris: 0, nocull: 0, inView: 0, outView: 0 }
      classes[k].n++
      classes[k].tris += tris
      if (m.frustumCulled === false) { stats.nocull++; classes[k].nocull++ }
      // видимость вручную
      let visible = true
      if (m.frustumCulled !== false) {
        const bs = m.boundingSphere ?? geo?.boundingSphere
        if (m.isInstancedMesh && m.boundingSphere) sphere.copy(m.boundingSphere).applyMatrix4(m.matrixWorld)
        else if (geo?.boundingSphere) sphere.copy(geo.boundingSphere).applyMatrix4(m.matrixWorld)
        else visible = true
        if (geo?.boundingSphere || m.boundingSphere) visible = frustum.intersectsSphere(sphere)
      }
      if (visible) { stats.inView++; stats.trisInView += tris; classes[k].inView++ }
      else { stats.outView++; classes[k].outView++ }
    })
    // фоновые системы: сколько микшеров/ботов/фауны живёт
    const live = {
      mixers: g.sfMixers?.length ?? 0,
      bots: g.bots?.bots?.length ?? 0,
      fauna: g.fauna?.animals?.length ?? 0,
      cabins: g.cable?.cabins?.length ?? 0,
      drawCalls: g.renderer.info.render.calls,
    }
    // КОНТРОЛЬНЫЙ КАДР: включаем рендер на 1 проход — честные draw calls
    try {
      g.renderOff = false
      g.renderer.info.autoReset = true
      g.renderer.render(g.scene, g.camera)
      g.renderOff = true
      live.callsReal = g.renderer.info.render.calls
      live.trisReal = g.renderer.info.render.triangles
    } catch (e) { live.callsErr = String(e).slice(0, 80) }
    return {
      spot: spot.name,
      scene: stats,
      live,
      top: Object.entries(classes).sort((a, b) => b[1].tris - a[1].tris).slice(0, 16)
        .map(([k, v]) => ({ root: k, ...v })),
    }
  }, spot).catch(e => ({ spot: spot.name, err: String(e).slice(0, 200) }))
  console.log(`\n===== ${spot.name} =====`)
  console.log(JSON.stringify(rep, null, 1).slice(0, 4200))
  fs.writeFileSync(`/tmp/render/audit_${spot.name}.json`, JSON.stringify(rep, null, 1))
}
await browser.close()
console.log('\nDONE')
