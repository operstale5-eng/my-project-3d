// v85_crop.js — два чистых кадра: FP с анимированным АК-М и FP со
// статическим М-416 (эталон). Кропы нижней половины ×2 → VLM.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_crop.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')
const OUT = '/home/z/my-project/download/v85'

async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } })
  page.on('pageerror', e => log('PAGE: ' + e.message))
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await waitFor(page, () => page.evaluate(() => !!document.querySelector('button')))
  await sleep(25000)
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  await waitFor(page, () => page.evaluate(() => window.__gameRef?.current?.phase === 'plane'))
  await sleep(2500)
  await page.evaluate(() => { window.__gameRef.current.jumpFromPlane() })
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.player.state === 'ground'), 240000)
  await waitFor(page, () => page.evaluate(() => window.__gameRef.current.playerChar ? true : false), 60000)

  const setup = wid => page.evaluate(w => {
    const g = window.__gameRef.current
    g.zone.timer = 99999
    const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
    g.player.pos.set(t.x, 2.2, t.z)
    g.player.setState('ground')
    g.player.yaw = 0; g.player.pitch = -0.03
    g.player.inv.slots[0] = { weaponId: w, mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    g.player.inv.ammo['762'] = 180
    g.player.switchTimer = 0
    for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null } }
    g.update()
    g.player.updateViewModel(0.016)
    g.update()
  }, wid)

  await setup('akm')
  await sleep(400)
  await page.screenshot({ path: `${OUT}/cmp_akm.png` })
  await setup('m416')
  await sleep(400)
  await page.screenshot({ path: `${OUT}/cmp_m416.png` })

  // кропы нижней половины (512×288) ×2
  const { execSync } = require('child_process')
  for (const n of ['cmp_akm', 'cmp_m416']) {
    execSync(`python3 -c "
from PIL import Image
im = Image.open('${OUT}/${n}.png')
w, h = im.size
crop = im.crop((0, h//2, w, h)).resize((w, h), Image.LANCZOS)
crop.save('${OUT}/${n}_crop.png')
print('cropped', im.size, '->', crop.size)
"`)
  }
  log('done')
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
