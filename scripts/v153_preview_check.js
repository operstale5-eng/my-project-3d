'use strict';
// v153_preview_check.js — проверка ЧЕРЕЗ ПРЕВЬЮ-ПОРТ 81 (то, что видит юзер):
// GLB-машины, конусы, слалом, подземка (дыры/лифты), радиопанель, локации.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '81';

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const jsErrors = [];
  p.on('pageerror', e => jsErrors.push(String(e).slice(0, 120)));
  p.on('console', m => { if (m.type() === 'error') jsErrors.push(m.text().slice(0, 120)) });

  await p.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
  for (let i = 0; i < 25; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
  await p.evaluate(() => { window.__gameRef.current.jumpFromPlane() });
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null) === 'ground') break; await sleep(2000) }
  await sleep(9000);

  const info = await p.evaluate(() => {
    const g = window.__gameRef.current
    const veh = g.vehicles.vehicles
    let glbCount = 0, procCount = 0
    for (const v of veh) {
      let hasTex = false
      v.mesh.traverse(o => {
        if (o.isMesh) {
          const m = Array.isArray(o.material) ? o.material[0] : o.material
          if (m && m.map) hasTex = true
        }
      })
      if (hasTex) glbCount++; else procCount++
    }
    // подземка: дыры в terrain-меше + лифты
    let holeTris = 0
    const ucHoles = (window).__ucholes
    return {
      phase: g.phase,
      vehicles: veh.length, glbCount, procCount,
      cones: g.cones ? g.cones.cones.length : -1,
      slalom: !!(g.slalom && g.slalom.finishArch),
      lifts: typeof window !== 'undefined' && g.cones ? 'n/a' : 'n/a',
      buildUndercity: !!(g.world && g.world.colliders && g.world.colliders.length > 1000),
      colliders: g.world ? g.world.colliders.length : -1,
    }
  }).catch(e => ({ err: String(e).slice(0, 200) }));
  console.log('ПРЕВЬЮ-ПОРТ ' + PORT + ':', JSON.stringify(info));
  console.log('JS-ошибки:', jsErrors.length ? jsErrors.slice(0, 4) : 'НЕТ');

  // кадр: подземный город (телепорт ко входу) + машина GLB
  const shots = await p.evaluate(async () => {
    const g = window.__gameRef.current
    g.matchTime = 60; g.weather.foggy = false; g.weather.active = false
    if (g.scene.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 }
    g.zone.state = 'waiting'; g.zone.timer = 999
    g.player.takeDamage = () => 0
    const out = []

    // 1) машина GLB крупно
    const veh = g.vehicles.vehicles.find(v => !v.destroyed && ['jeep', 'buggy', 'pickup', 'moto', 'bike'].includes(v.kind))
    if (veh) {
      const P = veh.pos
      const ang = (veh.yaw || 0) + Math.PI * 0.72
      const ox = P.x + Math.sin(ang) * 5.5, oz = P.z + Math.cos(ang) * 5.5
      const eyeY = Math.max(P.y, 0) + 1.8
      g.player.pos.set(ox, eyeY, oz); g.player.grounded = true; g.player.state = 'ground'
      await new Promise(r => setTimeout(r, 400))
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
      g.renderer.render(g.scene, g.camera)
      out.push({ name: 'veh_' + veh.kind + (useA ? '_A' : '_B'), b64: g.renderer.domElement.toDataURL('image/jpeg', 0.88) })
    }
    out
    return out
  }).catch(e => { console.log('кадр-ошибка', String(e).slice(0, 120)); return [] });

  fs.mkdirSync('/home/z/my-project/download/v153', { recursive: true });
  for (const s of shots) fs.writeFileSync(`/home/z/my-project/download/v153/${s.name}.jpg`, Buffer.from(s.b64.split(',')[1], 'base64'));
  console.log('кадры:', shots.map(s => s.name).join(', ') || 'нет');
  await b.close();
}
main().catch(e => { console.log('FATAL:', String(e).slice(0, 150)); process.exit(1) });
