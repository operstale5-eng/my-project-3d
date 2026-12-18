// v247_probe_run7.mjs — почему гирлянда нарядной ёлки не светится ночью:
// считаем яркие пиксели в зоне ёлки, затем выключаем эмиссию (контроль),
// затем красим меш огоньков базовым материалом (есть ли геометрия в кадре).
// node scripts/v247_probe_run7.mjs
import { chromium } from 'playwright'
import fs from 'node:fs'

const CHROME = '/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome'
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a)
const browser = await chromium.launch({
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist', '--enable-webgl', '--js-flags=--max-old-space-size=1536', '--mute-audio'],
})
const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
page.on('crash', () => log('PAGE CRASH'))
page.on('pageerror', e => log('PAGEERROR:', String(e).slice(0, 300)))
await page.goto('http://127.0.0.1:8247/', { waitUntil: 'load', timeout: 120_000 })
const set = async (o) => page.evaluate(o => { Object.assign(window.__probe.st, o); window.__probe.render(2); }, o)

await set({ quality: 'high', dayP: 0.7, cloudK: 0.05, rain: 0, fov: 60 })
await page.evaluate(async () => await window.__probeFir.load(false))
await page.evaluate(() => {
  window.__probeFir.show(true)
  window.__probeFir.place('xmas_tree', 0, 20, 5.4)
  window.__probeFir.snow(true)
})
const zone = async (label) => page.evaluate((label) => {
  const p = window.__probe
  p.render(2)
  const gl = p.renderer().getContext()
  const W = 960, H = 540
  const px = new Uint8Array(W * H * 4)
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
  // зона ёлки: столбцы 400..560 (x), все строки
  let bright = 0, maxL = 0, warm = 0
  for (let y = 0; y < H; y++) for (let x = 400; x < 560; x++) {
    const i = (y * W + x) * 4
    const lum = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
    if (lum > 110) bright++
    if (lum > maxL) maxL = lum
    if (lum > 110 && px[i] > px[i + 2] + 30) warm++
  }
  return { label, bright, warm, maxL: Math.round(maxL) }
}, label)
await page.evaluate(() => { window.__probe.camAt(6, 3.2, 26, 0, 2.6, 20) })
log('как есть:', JSON.stringify(await zone('emissive on')))
// контроль: эмиссия выключена
await page.evaluate(() => {
  window.__probe.sceneTraverse(o => {
    const m = o
    if (m.isMesh && m.material && m.material.emissive && m.material.emissive.getHex() !== 0) { m.userData.ei = m.material.emissiveIntensity; m.material.emissiveIntensity = 0 }
  })
})
log('эмиссия выкл:', JSON.stringify(await zone('emissive off')))
// вернуть и показать информацию о меше огоньков: мировая bbox
log('меши огоньков:', JSON.stringify(await page.evaluate(() => {
  const out = []
  window.__probe.sceneTraverse(o => {
    const m = o
    if (m.isMesh && m.material && m.material.emissive && m.material.emissive.getHex() !== 0) {
      m.material.emissiveIntensity = m.userData.ei ?? 1
      const box = window.__probe.bboxOf(m)
      out.push({ name: m.material.name, ei: m.material.emissiveIntensity, box, frustumCulled: m.frustumCulled, layers: m.layers.mask, toneMapped: m.material.toneMapped, depthTest: m.material.depthTest, fog: m.material.fog })
    }
  })
  return out
})))
await browser.close()
