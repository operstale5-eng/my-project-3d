// v86_checkload.js — состояние вьюмодели АК-М (анимированный ствол)
// ПОСЛЕ правки обёртки: масштаб/габарит/имена детей. Матч стартует,
// кладём АК-М в руки, ждём кадр, читаем weapon_akm внутри viewModel.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const browser = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const errors = []
  page.on('pageerror', e => errors.push('PAGE: ' + e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push('CON: ' + m.text()) })
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 })
  await sleep(20000)
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('НАЧАТЬ МАТЧ'))
    if (b) b.click()
  })
  const t0 = Date.now()
  while (Date.now() - t0 < 120000) {
    const ok = await page.evaluate(() => window.__gameRef?.current?.phase === 'plane')
    if (ok) break
    await sleep(250)
  }
  await sleep(3000)
  const r = await page.evaluate(async () => {
    const g = window.__gameRef.current
    g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
    g.player.inv.activeSlot = 0
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    const vm = g.player.viewModel
    let gun = null
    vm.traverse(o => { if (o.name === 'weapon_akm') gun = o })
    if (!gun) return { ok: false, err: 'no weapon_akm in viewmodel' }
    const manualBox = (obj) => {
      let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]
      obj.updateMatrixWorld(true)
      obj.traverse(o => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return
        const arr = o.geometry.attributes.position.array
        const e = o.matrixWorld.elements
        const n = arr.length / 3
        for (let k = 0; k < n; k++) {
          const x = arr[k * 3] * e[0] + arr[k * 3 + 1] * e[4] + arr[k * 3 + 2] * e[8] + e[12]
          const y = arr[k * 3] * e[1] + arr[k * 3 + 1] * e[5] + arr[k * 3 + 2] * e[9] + e[13]
          const z = arr[k * 3] * e[2] + arr[k * 3 + 1] * e[6] + arr[k * 3 + 2] * e[10] + e[14]
          if (x < mn[0]) mn[0] = x; if (x > mx[0]) mx[0] = x
          if (y < mn[1]) mn[1] = y; if (y > mx[1]) mx[1] = y
          if (z < mn[2]) mn[2] = z; if (z > mx[2]) mx[2] = z
        }
      })
      return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.round(v * 100) / 100)
    }
    return {
      ok: true,
      vmScale: vm.children.length ? vm.children.map(c => c.name) : [],
      gunName: gun.name,
      gunScale: gun.scale.toArray().map(v => Math.round(v * 1000) / 1000),
      gunRotZ: Math.round(gun.rotation.z * 100) / 100,
      gunPos: gun.position.toArray().map(v => Math.round(v * 1000) / 1000),
      gunWorldBox: manualBox(gun),
      nChildren: gun.children.length,
      childNames: gun.children.map(c => c.name).slice(0, 4),
      childScales: gun.children.map(c => c.scale.toArray()[0]).slice(0, 4),
      userData: { realGun: gun.userData.realGun, animatedGun: gun.userData.animatedGun, vmS: gun.userData.vmS },
    }
  }).catch(e => ({ evalErr: String(e) }))
  console.log(JSON.stringify(r, null, 1))
  console.log('errors:', JSON.stringify(errors.slice(0, 5)))
  await browser.close()
}
main().catch(e => { console.error('FATAL', e); process.exit(1) })
