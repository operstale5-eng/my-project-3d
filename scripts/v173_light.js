// v173.1 лёгкий пруф: маленький вьюпорт (меньше память SwiftShader)
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--js-flags=--max-old-space-size=2048'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  p.on('console', m => { const t = m.text(); if (t.includes('[nature]')) console.log('CONSOLE:', t.slice(0, 100)) });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 300000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { } await sleep(1500) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(700);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) { const ok = await p.evaluate(() => window.__gameRef?.current?.phase === 'playing').catch(() => false); if (ok) break; await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane() }).catch(() => { }); await sleep(1500) }
  await p.evaluate(() => {
    const g = window.__gameRef.current
    if (g.dayTime !== undefined) g.dayTime = 0.35
    g.player.pos.set(-180, 0, -222)
    g.player.yaw = 0
    if (g.player.pitch !== undefined) g.player.pitch = 0.05
  })
  let zone = 0
  for (let i = 0; i < 220; i++) {
    const c = await p.evaluate(() => { const g = window.__gameRef.current; if (!g?.scene) return -1; let n = 0; g.scene.traverse(o => { if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group') n++ }); return n }).catch(() => -1)
    if (i % 20 === 0) console.log('wait:', c)
    if (c >= 36) { zone = c; console.log('ZONE OK:', c); break }
    await sleep(1500)
  }
  await sleep(1000)
  // морф-анимация травы (лёгкий замер)
  const anim = await p.evaluate(async () => {
    const g = window.__gameRef.current
    const snap = () => { const o = []; g.scene.traverse(m => { if (m.isMesh && m.morphTargetInfluences) o.push(Array.from(m.morphTargetInfluences).join(',')) }); return o }
    const a = snap()
    await new Promise(r => setTimeout(r, 800))
    const b = snap()
    let moved = 0
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) moved++
    return { meshes: a.length, moved }
  }).catch(e => ({ err: String(e).slice(0, 80) }))
  console.log('МОРФ-АНИМАЦИЯ:', JSON.stringify(anim))
  await p.screenshot({ path: '/home/z/my-project/download/v173/grove_restored.jpg', type: 'jpeg', quality: 72, timeout: 60000 })
  console.log('скрин снят, ERRORS:', errs.length ? errs.slice(0, 3) : 'нет')
  await b.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 200)); process.exit(1) });
