'use strict';
// v158_pub_game.js — стартуем матч на опубликованной версии, ловим
// игровой бандл (динамический импорт после НАЧАТЬ МАТЧ), проверяем
// source map (если есть — исходники v110-v120 целиком), зонд фич.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = 'https://u1xdt901za81-d.space-z.ai';

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const chunks = [];
  await p.route('**/*', async route => {
    const u = route.request().url();
    if (u.endsWith('.js') || u.endsWith('.mjs')) {
      try {
        const r = await route.fetch();
        const body = await r.body();
        const markers = ['слалом', 'КОНУС', 'ПОДЗЕМ', 'ШТАБ', 'ЭФИР', 'undercity', 'slalom', 'cones', 'fearIsland', 'fearcave', 'RadioPanel', 'vehicles3d', 'СВОБОДНЫЙ МИР', 'drezina', 'cablecar', 'zipline', 'fishing', 'turRel'.toLowerCase()].filter(m => body.includes(m));
        if (markers.length) {
          const name = u.split('/').pop();
          fs.writeFileSync('/home/z/my-project/download/v158/game_' + name, body);
          chunks.push({ u: u.replace(BASE, ''), size: body.length, markers });
        }
        await route.fulfill({ response: r });
      } catch { await route.continue(); }
    } else route.continue();
  });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)));

  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  for (let i = 0; i < 30; i++) {
    try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ/i.test(x.textContent)))) break } catch { }
    await sleep(2000);
  }
  // БЫСТРАЯ графика → НАЧАТЬ МАТЧ
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /БЫСТРАЯ/i.test(x.textContent))?.click() });
  await sleep(800);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ МАТЧ/i.test(x.textContent))?.click() });
  // ждём фазу/движок
  for (let i = 0; i < 60; i++) {
    try { if (await p.evaluate(() => !!window.__gameRef?.current || !!window._g)) break } catch { }
    await sleep(2000);
  }
  await sleep(6000);
  console.log('ИГРОВЫХ ЧАНКОВ:', chunks.length);
  for (const c of chunks) console.log(`  ${c.size}\t${c.u}\n    маркеры: ${c.markers.join(', ')}`);
  const st = await p.evaluate(() => {
    const g = window.__gameRef?.current;
    return g ? {
      phase: g.phase, playerState: g.player?.state,
      vehicles: g.vehicles?.vehicles?.length, cones: g.cones?.cones?.length,
      bots: g.bots?.bots?.length, probe: !!window.__probe155,
      keys: Object.keys(g).slice(0, 40),
    } : { noGame: true, wkeys: Object.keys(window).filter(k => k.startsWith('__')).slice(0, 10) };
  }).catch(e => ({ ERR: String(e).slice(0, 200) }));
  console.log('СОСТОЯНИЕ ИГРЫ:', JSON.stringify(st, null, 1).slice(0, 900));
  console.log('JS-ошибки:', errs.length, errs.slice(0, 3));
  fs.writeFileSync('/home/z/my-project/scripts/v158_pub_game.json', JSON.stringify({ chunks, st, errs }, null, 1));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
