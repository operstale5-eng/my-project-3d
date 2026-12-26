'use strict';
// v158_floor3.js — прямой зонд UNDERCITY_FLOORS: сколько прямоугольников,
// попадает ли спавн-точка, что возвращает groundHeight(-36,44,y=-8).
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
  await sleep(6000);
  const out = await p.evaluate(() => {
    const g = window.__gameRef.current;
    const gs = g.bots.bots.filter(x => x.underground);
    // телепорт игрока прямо на станцию A (−40,40), y=−8.5
    g.player.pos.set(-40, -8.5, 40);
    return { guards: gs.map(x => ({ n: x.name, x: +x.pos.x.toFixed(1), y: +x.pos.y.toFixed(1), z: +x.pos.z.toFixed(1) })) };
  });
  console.log('ДО:', JSON.stringify(out.guards));
  await sleep(4000);
  const out2 = await p.evaluate(() => {
    const g = window.__gameRef.current;
    return {
      playerY: +g.player.pos.y.toFixed(2),
      guards: g.bots.bots.filter(x => x.underground).map(x => ({ n: x.name, y: +x.pos.y.toFixed(1), x: +x.pos.x.toFixed(0), z: +x.pos.z.toFixed(0), st: x.state, alive: x.alive })),
    };
  });
  console.log('ПОСЛЕ: игрок y=' + out2.playerY);
  console.log(JSON.stringify(out2.guards));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
