// v173 аудит: какие именно модели стоят в зоне, их источники,
// текстуры, высоты — прямым опросом сцены
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 300000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { } await sleep(1500) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(700);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) { const ok = await p.evaluate(() => window.__gameRef?.current?.phase === 'playing').catch(() => false); if (ok) break; await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane() }).catch(() => { }); await sleep(1500) }
  for (let i = 0; i < 100; i++) { const c = await p.evaluate(() => { const g = window.__gameRef.current; if (!g?.scene) return -1; let n = 0; g.scene.traverse(o => { if (Math.hypot(o.position.x + 180, o.position.z + 250) < 27 && o.type === 'Group') n++ }); return n }).catch(() => -1); if (c >= 32) break; await sleep(1500) }
  const audit = await p.evaluate(() => {
    const g = window.__gameRef.current
    const rows = []
    g.scene.traverse(o => {
      if (o.type === 'Group' && Math.hypot(o.position.x + 180, o.position.z + 250) < 27) {
        // ищем меши внутри, считаем текстуры/морфы/вершины
        let meshes = 0, textures = 0, morphs = 0, verts = 0, names = []
        o.traverse(c => {
          if (c.isMesh) {
            meshes++
            if (c.morphTargetInfluences) morphs += c.morphTargetInfluences.length
            const geo = c.geometry
            if (geo?.attributes?.position) verts += geo.attributes.position.count
            const mats = Array.isArray(c.material) ? c.material : [c.material]
            for (const m of mats) {
              for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) {
                if (m?.[k]) { textures++; if (m[k].image) { /* загружена */ } }
              }
            }
            if (c.name) names.push(c.name)
          }
        })
        if (meshes > 0) rows.push({
          name: (names[0] || '?').slice(0, 24),
          meshes, textures, morphs, verts,
          h: +(o.scale.x).toFixed(3),
          pos: [Math.round(o.position.x), Math.round(o.position.z)]
        })
      }
    })
    return rows
  }).catch(e => ({ err: String(e).slice(0, 150) }))
  console.log(JSON.stringify(audit, null, 1).slice(0, 2400))
  await b.close();
})().catch(e => { console.error('FAIL', String(e).slice(0, 300)); process.exit(1) });
