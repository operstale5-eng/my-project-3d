'use strict';
// v158_floor_probe.js — почему сторожа на y=18: зонд floorHeight/
// groundHeight/terrainHeight в точках спавна UNDERCITY_SPAWNS.
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 320, height: 200 } });
  await p.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 900000 });
  for (let i = 0; i < 90; i++) {
    try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ МАТЧ/i.test(x.textContent)))) break } catch { }
    await sleep(2000);
  }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /^БЫСТРАЯ$/i.test(x.textContent.trim()))?.click() });
  await sleep(1000);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  for (let i = 0; i < 40; i++) {
    const st = await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null);
    if (st === 'ground') break;
    await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane && !g.planeJumped) g.jumpFromPlane(); }).catch(() => { });
    await sleep(2000);
  }
  for (let i = 0; i < 45; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'playing') break; await sleep(2000); }
  await sleep(5000);
  const probe = await p.evaluate(() => {
    const g = window.__gameRef.current;
    const P = window.__probe155;
    const guards = g.bots.bots.filter(x => x.underground);
    // достаём физику через глобал (world.ts реэкспортирует floorHeight)
    // __probe155 не отдаёт физику — зовём через game: у Game есть метод?
    // проще: смотрим фактические y сторожей и точки спавнов
    const spots = P.undercityEntrances;
    return {
      guards: guards.map(x => ({ n: x.name, x: +x.pos.x.toFixed(1), y: +x.pos.y.toFixed(1), z: +x.pos.z.toFixed(1), st: x.state })),
      entrances: spots.slice(0, 3),
      lifts: P.lifts,
    };
  });
  console.log(JSON.stringify(probe, null, 1));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
