// v173 deep-2: камера НА рощу + корректный замер анимации травы
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)));
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 300000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { } await sleep(1500) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(700);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) { const ok = await p.evaluate(() => window.__gameRef?.current?.phase === 'playing').catch(() => false); if (ok) break; await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane() }).catch(() => { }); await sleep(1500) }
  await sleep(1200);

  // телепорт на ЮЖНУЮ кромку, взгляд на СЕВЕР = в центр рощи (-180,-250)
  // forward = (-sin(yaw), 0, -cos(yaw)); цель (0,0,-1) → yaw=0
  await p.evaluate(() => {
    const g = window.__gameRef.current
    if (g.dayTime !== undefined) g.dayTime = 0.35
    if (g.renderScale !== undefined) { g.renderScale = 1; g.applyRenderScale?.() }
    g.player.pos.set(-180, 0, -222)   // 28 м южнее центра
    g.player.yaw = 0                   // смотрим на север → в рощу
    if (g.player.pitch !== undefined) g.player.pitch = 0.05
  })
  for (let i = 0; i < 220; i++) { const c = await p.evaluate(() => { const g = window.__gameRef.current; if (!g || !g.scene) return -1; let n = 0; g.scene.traverse(o => { if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group') n++ }); return n }).catch(() => -1); if (i % 10 === 0) console.log('wait groups:', c); if (c >= 40) { console.log('ZONE OK:', c); break } await sleep(1500) }
  await sleep(800)
  await p.screenshot({ path: '/home/z/my-project/download/v173/grove_view.jpg', type: 'jpeg', quality: 80, timeout: 90000 })
  console.log('grove_view снят')

  // анимация: ищем группы травы по ДЕТСКИМ мешам (масштаб группы < 1
  // не гарантирован — ищем группы с анимируемыми детьми: их позиция/кват меняется)
  const anim = await p.evaluate(async () => {
    const g = window.__gameRef.current
    // морф-веса всех мешей зоны в 2 моментах (анимация травы = weights)
    const snap = () => {
      const out = []
      g.scene.traverse(o => {
        if (o.isMesh && o.morphTargetInfluences) {
          out.push(Array.from(o.morphTargetInfluences).map(v => v.toFixed(3)).join(','))
        }
      })
      return out
    }
    const a = snap()
    await new Promise(r => setTimeout(r, 1000))
    const b = snap()
    let moved = 0
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) moved++
    return { morphMeshes: a.length, moved }
  }).catch(e => ({ err: String(e).slice(0, 100) }))
  console.log('МОРФ-АНИМАЦИЯ ТРАВЫ:', JSON.stringify(anim))

  // крупный план кроны дуба-скана: входим в рощу
  await p.evaluate(() => {
    const g = window.__gameRef.current
    g.player.pos.set(-180, 0, -244)
    g.player.yaw = Math.PI   // смотрим на юг — на дубы кольца
    g.player.pitch = 0.25
  })
  await sleep(1200)
  await p.screenshot({ path: '/home/z/my-project/download/v173/grove_inside.jpg', type: 'jpeg', quality: 80, timeout: 90000 })
  console.log('ERRORS:', errs.length ? errs.slice(0, 3) : 'нет')
  await b.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1) });
