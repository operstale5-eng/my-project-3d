// v236_gundiag.mjs — сравнение кита v234 (meshopt+квантование) с эталоном
// ДО пережатия (cac98ec^, desktop-web/_old): пофайловые габариты мешей
import { build } from 'esbuild'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const FILES = { akm: 'akm_fps', m416: 'hk416fps', m16a2: 'm16a2', uzi: 'uzi_fps', aug: 'aug', awm: 'awp_cs2', mk23: 'mark23', p92: 'pistol_blend', s1897: 'remington', g17: 'g17', p250: 'p250', colt: 'colt', l1a1: 'l1a1', scarh: 'scarh', romero: 'romero' }
const IDS = (process.argv[2] || 'm416,scarh,akm,uzi,romero').split(',')
await build({
  entryPoints: ['/home/z/my-project/scripts/v236_gungallery_entry.ts'],
  bundle: true, format: 'esm', target: 'es2022', outfile: '/home/z/my-project/desktop-web/_gun.js', logLevel: 'error',
})
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] })
const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
await page.goto('http://127.0.0.1:8090/_gun.html', { waitUntil: 'domcontentloaded' })
for (let i = 0; i < 120; i++) { if (await page.evaluate(() => !!window.__gunLoaded).catch(() => false)) break; await sleep(500) }
for (const id of IDS) {
  const cur = await page.evaluate((id) => {
    const g = window.__gun
    const gl = g.holders[g.ids.indexOf(id)].userData.gunhq
    return gl.hq.children.map(m => {
      m.geometry.computeBoundingBox()
      const b = m.geometry.boundingBox
      const mats = Array.isArray(m.material) ? m.material : [m.material]
      return `${m.name} | ${m.geometry.attributes.position.count}в | ${mats.map(x => x.name || '?').join(',')} | x ${b.min.x.toFixed(2)}..${b.max.x.toFixed(2)} y ${b.min.y.toFixed(2)}..${b.max.y.toFixed(2)} z ${b.min.z.toFixed(2)}..${b.max.z.toFixed(2)}`
    })
  }, id)
  const ref = await page.evaluate(([id, f]) => window.__gun.ref(id, f), [id, FILES[id] + '.glb'])
  console.log('==', id)
  console.log('  СЕЙЧАС (v234):'); for (const l of cur) console.log('    ' + l)
  console.log('  ЭТАЛОН (до v234):'); for (const l of (Array.isArray(ref) ? ref : [ref])) console.log('    ' + l)
}
await browser.close()
