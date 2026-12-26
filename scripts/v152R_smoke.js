'use strict';
// v152R_smoke.js — дым-тест восстановления: матч стартует без JS-ошибок,
// машины — GLB (не процедурный фолбэк), конусы/слалом созданы.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const jsErrors = [];
  p.on('pageerror', e => jsErrors.push(String(e).slice(0, 120)));
  p.on('console', m => { if (m.type() === 'error') jsErrors.push(m.text().slice(0, 120)) });

  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 40; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
  for (let i = 0; i < 25; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
  await p.evaluate(() => { window.__gameRef.current.jumpFromPlane() });
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null) === 'ground') break; await sleep(2000) }
  await sleep(8000);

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
    return {
      phase: g.phase,
      vehicles: veh.length,
      glbCount, procCount,
      cones: g.cones ? g.cones.cones.length : -1,
      slalomBuilt: !!(g.slalom && g.slalom.finishArch),
    }
  }).catch(e => ({ err: String(e).slice(0, 150) }));
  console.log('инфо матча:', JSON.stringify(info));
  console.log('JS-ошибки:', jsErrors.length ? jsErrors.slice(0, 5) : 'НЕТ');
  await b.close();
}
main().catch(e => { console.log('FATAL:', String(e).slice(0, 150)); process.exit(1) });
