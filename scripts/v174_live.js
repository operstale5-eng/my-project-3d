// v174 live: автопарк после восстановления GLB — прототипы собраны,
// модели в сцене, колёса крутятся, ошибки JS 0
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR: ' + String(e).slice(0, 120)));
  p.on('console', m => { if (m.type() === 'error' && !/GLTFLoader|texture/i.test(m.text())) errs.push('CONSOLE: ' + m.text().slice(0, 120)) });
  const req404 = [];
  p.on('response', r => { if (r.status() >= 400 && /models/.test(r.url())) req404.push(r.url().split('/models/')[1] + ' → ' + r.status()) });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 300000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { } await sleep(1500) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(700);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) { const ok = await p.evaluate(() => window.__gameRef?.current?.phase === 'playing').catch(() => false); if (ok) break; await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane() }).catch(() => { }); await sleep(1500) }
  // ждём автопарк: 8 прототипов + транспорт в сцене (поля Vehicle: mesh/wheels/wheelR)
  let st = null
  for (let i = 0; i < 60; i++) {
    st = await p.evaluate(() => {
      const g = window.__gameRef.current
      const vs = g?.vehicles?.vehicles || []
      let withWheels = 0, glbMeshes = 0
      for (const v of vs) {
        if (v.wheels?.length > 0) withWheels++
        if (v.mesh) { let m = 0; v.mesh.traverse(o => { if (o.isMesh) m++ }); if (m > 0) glbMeshes++ }
      }
      return { phase: g?.phase, total: vs.length, withWheels, glbMeshes, kinds: [...new Set(vs.map(v => v.kind))].slice(0, 12) }
    }).catch(e => ({ err: String(e).slice(0, 100) }))
    if (st && !st.err && st.withWheels >= 6) break
    await sleep(1500)
  }
  console.log('STATE:', JSON.stringify(st))
  // колёса: у каждой машины первой версии по kind
  const spin = await p.evaluate(() => {
    const g = window.__gameRef.current
    const vs = g.vehicles.vehicles
    const seen = new Set(), probe = []
    for (const v of vs) {
      if (seen.has(v.kind) || !v.wheels?.length) continue
      seen.add(v.kind)
      probe.push({ kind: v.kind, rot0: +v.wheels[0].rotation.x.toFixed(3), wheelN: v.wheels.length, wheelR: +v.wheelR.toFixed(2), meshes: (() => { let m = 0; v.mesh.traverse(o => { if (o.isMesh) m++ }); return m })() })
    }
    return probe
  }).catch(e => ({ err: String(e).slice(0, 100) }))
  console.log('WHEELS:', JSON.stringify(spin).slice(0, 700))
  // подождать движение (боты водят) и повторный замер
  await sleep(6000)
  const spin2 = await p.evaluate(() => {
    const g = window.__gameRef.current
    const vs = g.vehicles.vehicles
    const seen = new Set(), probe = []
    for (const v of vs) {
      if (seen.has(v.kind) || !v.wheels?.length) continue
      seen.add(v.kind)
      probe.push({ kind: v.kind, rot: +v.wheels[0].rotation.x.toFixed(3), speed: +v.speed.toFixed(1) })
    }
    return probe
  }).catch(e => ({ err: String(e).slice(0, 100) }))
  console.log('AFTER6s:', JSON.stringify(spin2).slice(0, 700))
  // ЗАЕЗД: игрок за руль джипа, едем — колёса обязаны вращаться
  const drive = await p.evaluate(async () => {
    const g = window.__gameRef.current
    const pl = g.player
    pl.takeDamage = () => 0; pl.zoneDamage = () => {}
    const veh = g.vehicles.vehicles.find(v => v.kind === 'jeep' && !v.destroyed && !v.occupied && !v.botDriver)
    if (!veh) return { err: 'нет свободного джипа' }
    veh.pos.set(-520, 8.5, 480); veh.yaw = Math.atan2(520, -480); veh.speed = 0
    pl.state = 'ground'   // иначе update() сразу высаживает (state!=='ground')
    pl.driving = true
    g.vehicles.enter(veh, pl)
    pl.keys = { KeyW: true }
    const w0 = veh.wheels[0]
    const samples = []
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, 200))
      samples.push({ t: +(i * 0.2).toFixed(1), speed: +veh.speed.toFixed(1), wx: +w0.rotation.x.toFixed(3), y: +veh.pos.y.toFixed(2) })
      if (Math.abs(veh.speed) > 9) break
    }
    // едем ещё 3 с — колесо должно накрутить много радиан
    await new Promise(r => setTimeout(r, 3000))
    const final = { speed: +veh.speed.toFixed(1), wx: +w0.rotation.x.toFixed(2), dist: +Math.hypot(veh.pos.x + 520, veh.pos.z - 480).toFixed(1) }
    pl.keys = {}
    g.vehicles.exitPlayer(veh, pl)
    return { ramp: samples.filter((_, i) => i % 5 === 0), final }
  }).catch(e => ({ err: String(e).slice(0, 120) }))
  console.log('DRIVE:', JSON.stringify(drive).slice(0, 800))
  // скриншот паркинга для визуального пруфа
  await sleep(1500)
  await p.screenshot({ path: '/home/z/my-project/download/v174_park.jpg', quality: 70, type: 'jpeg' })
  console.log('MODELS_404:', req404.length ? req404.join(', ') : 'нет')
  console.log('JS_ERRORS:', errs.length ? errs.slice(0, 5).join(' | ') : '0')
  await b.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1) });
