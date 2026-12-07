'use strict';
// v152R_probe2.js — прицельный зонд машины: полдень, без тумана, дистанция 5.5,
// пауза на тик игры (видимость дальних машин) + атомарный кадр NDC-коррекцией.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
  for (let i = 0; i < 25; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
  await p.evaluate(() => { window.__gameRef.current.jumpFromPlane() });
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null) === 'ground') break; await sleep(2000) }
  await sleep(9000);

  const r = await p.evaluate(async () => {
    const g = window.__gameRef.current
    g.matchTime = 60
    g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.zone.state = 'waiting'; g.zone.timer = 999
    g.player.takeDamage = () => 0

    const veh = g.vehicles.vehicles.find(v => ['jeep', 'bike', 'moto', 'buggy', 'pickup'].find(k => v.kind === k) && !v.destroyed)
    if (!veh) return { err: 'нет машины' }
    let meshes = 0, withMap = 0
    veh.mesh.traverse(o => {
      if (o.isMesh) {
        meshes++
        const m = Array.isArray(o.material) ? o.material[0] : o.material
        if (m && m.map) withMap++
      }
    })
    const P = veh.pos
    const ang = (veh.yaw || 0) + Math.PI * 0.72
    const ox = P.x + Math.sin(ang) * 5.5, oz = P.z + Math.cos(ang) * 5.5
    const eyeY = Math.max(P.y, 0) + 1.8
    g.player.pos.set(ox, eyeY, oz); g.player.grounded = true; g.player.state = 'ground'
    await new Promise(r2 => setTimeout(r2, 400)) // тик игры: видимость дальних машин
    veh.mesh.visible = true
    const ndcOf = (x, y, z) => {
      const cam = g.camera, mi = cam.matrixWorldInverse.elements, pr = cam.projectionMatrix.elements
      const vx = mi[0]*x + mi[4]*y + mi[8]*z + mi[12]
      const vy = mi[1]*x + mi[5]*y + mi[9]*z + mi[13]
      const vz = mi[2]*x + mi[6]*y + mi[10]*z + mi[14]
      const cx = pr[0]*vx + pr[4]*vy + pr[8]*vz + pr[12]
      const cy = pr[1]*vx + pr[5]*vy + pr[9]*vz + pr[13]
      const cw = pr[3]*vx + pr[7]*vy + pr[11]*vz + pr[15]
      return [cx/cw, cy/cw, (pr[2]*vx + pr[6]*vy + pr[10]*vz + pr[14])/cw]
    }
    const aim = (yaw) => {
      g.player.yaw = yaw; g.player.freeYaw = 0
      g.player.pitch = -0.14; g.player.freePitch = 0
      g.camera.position.set(ox, eyeY + 0.5, oz)
      g.camera.rotation.set(g.player.viewPitch(), g.player.viewYaw(), 0, 'YXZ')
      g.camera.updateMatrixWorld(true)
      g.camera.updateProjectionMatrix()
    }
    const yA = Math.atan2(P.x - ox, P.z - oz), yB = yA + Math.PI
    aim(yA); const a = ndcOf(P.x, P.y + 0.7, P.z)
    aim(yB); const bb = ndcOf(P.x, P.y + 0.7, P.z)
    const good = n => Math.abs(n[0]) < 0.9 && Math.abs(n[1]) < 0.9 && n[2] > 0 && n[2] < 1
    const useA = good(a)
    aim(useA ? yA : yB)
    const pick = useA ? a : bb
    g.renderer.render(g.scene, g.camera)
    const b64 = g.renderer.domElement.toDataURL('image/jpeg', 0.9)
    return { meshes, withMap, wheels: veh.wheels ? veh.wheels.length : 0, kind: veh.kind, ndc: [+pick[0].toFixed(2), +pick[1].toFixed(2)], b64 }
  }).catch(e => ({ err: String(e).slice(0, 150) }));

  if (r && r.b64) {
    fs.mkdirSync('/home/z/my-project/download/v152R', { recursive: true });
    fs.writeFileSync('/home/z/my-project/download/v152R/probe2_jeep.jpg', Buffer.from(r.b64.split(',')[1], 'base64'));
    const { b64, ...rest } = r
    console.log('зонд:', JSON.stringify(rest))
  } else console.log('FAIL:', JSON.stringify(r).slice(0, 150));
  await b.close();
}
main().catch(e => { console.log('FATAL:', String(e).slice(0, 150)); process.exit(1) });
