// v251_photo_probe.mjs — фото-зонд: телепорт в точки съёмки скринов
// юзера, 1 контрольный кадр (renderOff, чтобы не OOM) + скриншот +
// список корневых объектов в кадре. Запуск: python3 -m http.server
// 8099 -d desktop-web + node scripts/v251_photo_probe.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
const P = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = await import(P + '/node_modules/playwright/index.mjs')
const browser = await chromium.launch({ executablePath: '/home/z/.cache/ms-playwright/chromium_headless_shell-1200/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox', '--disable-dev-shm-usage', '--js-flags=--max-old-space-size=2560'] })
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('pageerror', e => console.log('[ERR]', String(e).slice(0, 160)))
await page.goto('http://127.0.0.1:8099/index.html#probe?quality=low&bots=0&lite=3&mode=winter', { waitUntil: 'domcontentloaded', timeout: 60000 })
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
await page.evaluate(() => { window.__game.renderOff = true })
await new Promise(r => setTimeout(r, 2500))

// точки съёмки юзера: [имя, x, z, смотрим на]
const spots = [
  { name: 's2_most', px: -150, pz: -450, tx: -250, tz: -520 },   // скрин 2: мост Фортовый, Руины
  { name: 's6_ferma', px: 60, pz: 240, tx: 40, tz: 180 },        // скрин 6: ФЕРМА ЗАРЕЧЬЕ
  { name: 's7_gorod', px: 300, pz: 420, tx: 400, tz: 350 },      // скрин 7: ЖЕЛЕЗНОГОРСК (башня/трубы)
]
fs.mkdirSync('/tmp/render', { recursive: true })
for (const s of spots) {
  const rep = await page.evaluate(async (s) => {
    const g = window.__game
    const T = window.__THREE
    g.player.pos.set(s.px, 45, s.pz)
    g.player.vel.set(0, 0, 0)
    g.camera.position.set(s.px, 45, s.pz)
    g.camera.lookAt(s.tx, 15, s.tz)
    g.camera.updateMatrixWorld(true)
    g.camera.updateProjectionMatrix()
    g.scene.updateMatrixWorld(true)
    const frustum = new T.Frustum()
    frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse))
    const sphere = new T.Sphere()
    // корневые дети сцены в кадре
    const roots = []
    g.scene.children.forEach(ch => {
      if (!ch.visible) return
      const bs = new T.Box3().setFromObject(ch)
      if (bs.isEmpty()) return
      const c = bs.getBoundingSphere(new T.Sphere())
      if (frustum.intersectsSphere(c)) {
        let tris = 0, meshes = 0
        ch.traverse(m => { if (m.isMesh) { meshes++; const geo = m.geometry; if (geo) tris += Math.round((geo.index ? geo.index.count : (geo.attributes?.position?.count ?? 0)) / 3) * (m.isInstancedMesh ? Math.max(1, m.count) : 1) } })
        roots.push({ name: ch.name || ch.type, meshes, tris, pos: [Math.round(c.center.x), Math.round(c.center.y), Math.round(c.center.z)], r: Math.round(c.radius) })
      }
    })
    // БЕЗ контрольного кадра и скриншота — полный рендер зимы OOM
    return { roots: roots.sort((a, b) => b.tris - a.tris).slice(0, 24) }
  }, s).catch(e => ({ err: String(e).slice(0, 150) }))
  console.log(`\n===== ${s.name} (${s.px},${s.pz} → ${s.tx},${s.tz}) =====`)
  console.log(JSON.stringify(rep, null, 1).slice(0, 4500))
}
await browser.close()
console.log('DONE')
