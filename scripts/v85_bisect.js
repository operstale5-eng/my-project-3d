// v85_bisect.js — на каком шаге скиннинг-рендер ломается в браузере.
const fs = require('fs')
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOG = '/tmp/v85_bis.log'
try { fs.unlinkSync(LOG) } catch {}
const log = s => fs.appendFileSync(LOG, s + '\n')

async function waitFor(page, fn, timeoutMs = 120000, step = 250) {
  const t0 = Date.now(); let last
  while (Date.now() - t0 < timeoutMs) { last = await fn(); if (last) return last; await sleep(step) }
  return last
}

// формула скиннинга, возвращающая мир-размеры
const RANGE_FN = `(function skinRange(mesh) {
  const geo = mesh.geometry, pos = geo.attributes.position.array
  const si = geo.attributes.skinIndex.array, sw = geo.attributes.skinWeight.array
  const bones = mesh.skeleton.bones, inv = mesh.skeleton.boneInverses
  const bm = mesh.bindMatrix.elements, bmi = mesh.bindMatrixInverse.elements, mw = mesh.matrixWorld.elements
  const ap = (m,x,y,z)=>[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]
  const off = bones.map((b,i)=>{
    const a=b.matrixWorld.elements,q=inv[i].elements,o=[[],[],[]]
    for(let r=0;r<3;r++)for(let c=0;c<4;c++)o[r][c]=a[r*4]*q[c]+a[r*4+1]*q[4+c]+a[r*4+2]*q[8+c]+a[r*4+3]*q[12+c]
    return o})
  let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9], n=0
  for (let i=0;i<pos.length/3;i+=3) {
    const sv = ap(bm,pos[i*3],pos[i*3+1],pos[i*3+2])
    let s=[0,0,0]
    for (let k=0;k<4;k++){const w=sw[i*4+k]; if(w<=0)continue; const b=off[si[i*4+k]]
      s[0]+=(b[0][0]*sv[0]+b[0][1]*sv[1]+b[0][2]*sv[2]+b[0][3])*w
      s[1]+=(b[1][0]*sv[0]+b[1][1]*sv[1]+b[1][2]*sv[2]+b[1][3])*w
      s[2]+=(b[2][0]*sv[0]+b[2][1]*sv[1]+b[2][2]*sv[2]+b[2][3])*w}
    const t=ap(bmi,s[0],s[1],s[2])
    const f=ap(mw,t[0],t[1],t[2])
    for(let a=0;a<3;a++){mn[a]=Math.min(mn[a],f[a]);mx[a]=Math.max(mx[a],f[a])}
    n++
  }
  return {X:+(mx[0]-mn[0]).toFixed(3), Y:+(mx[1]-mn[1]).toFixed(3), Z:+(mx[2]-mn[2]).toFixed(3),
          cx:+((mx[0]+mn[0])/2).toFixed(2), cy:+((mx[1]+mn[1])/2).toFixed(2), cz:+((mx[2]+mn[2])/2).toFixed(2)}
})`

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

  const res = await page.evaluate(`
    (() => {
      const g = window.__gameRef.current
      g.zone.timer = 99999
      const t = g.world.towns.find(tw => tw.name === 'ЛУГОВОЕ') || g.world.towns[0]
      g.player.pos.set(t.x, 2.2, t.z)
      g.player.setState('ground')
      g.player.yaw = 0; g.player.pitch = -0.03
      g.player.inv.slots[0] = { weaponId: 'akm', mag: 30, att: [] }
      g.player.inv.activeSlot = 0
      g.player.inv.ammo['762'] = 180
      g.player.switchTimer = 0
      for (const b of g.bots.bots) { if (b.alive) { b.pos.set(t.x + 300, 60, t.z + 300); b.waypoint = null } }
      const p = g.player
      const steps = []
      // ШАГ 1: только построить модель
      p.rebuildWeaponModel('akm')
      let mesh = p.weaponModels.get('akm').getObjectByName('merged')
      mesh.updateWorldMatrix(true, false)
      steps.push(['после build', ${RANGE_FN}(mesh)])
      // ШАГ 2: updateViewModel (микшер создаётся тут)
      p.updateViewModel(0.016)
      mesh = p.weaponModels.get('akm').getObjectByName('merged')
      mesh.updateWorldMatrix(true, false)
      steps.push(['после updateViewModel', ${RANGE_FN}(mesh)])
      // ШАГ 3: полный кадр
      g.update()
      mesh = p.weaponModels.get('akm').getObjectByName('merged')
      mesh.updateWorldMatrix(true, false)
      steps.push(['после g.update #1', ${RANGE_FN}(mesh)])
      // ШАГ 4: ещё кадры
      g.update(); g.update()
      mesh = p.weaponModels.get('akm').getObjectByName('merged')
      mesh.updateWorldMatrix(true, false)
      steps.push(['после g.update #3', ${RANGE_FN}(mesh)])
      return steps
    })()
  `)
  for (const [k, v] of res) log(k + ': ' + JSON.stringify(v))
  await browser.close()
}
main().catch(e => { log('FATAL ' + e.message); process.exit(1) })
