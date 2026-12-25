'use strict';
// v158_pub_sniff.js — какие скрипты реально грузит опубликованная версия
// https://u1xdt901za81-d.space-z.ai/ (деплой ~v110-v120). Ловим network,
// ищем игровой бандл (строки: слалом/конус/ПОДЗЕМ/ШТАБ/vehicles).
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const js = [];
  p.on('response', async r => {
    const u = r.url();
    if (u.endsWith('.js') || u.includes('.js?')) {
      try {
        const body = await r.body().catch(() => null);
        const markers = body ? ['слалом', 'конус', 'ПОДЗЕМ', 'ШТАБ', 'ЭФИР', 'fearIsland', 'undercity', 'slalom', 'cones', 'RAYKON', 'Р-9', 'v1['].filter(m => body.includes(m)) : [];
        js.push({ u: u.replace('https://u1xdt901za81-d.space-z.ai', ''), size: body ? body.length : 0, markers });
      } catch { js.push({ u, size: -1, markers: [] }); }
    }
  });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 150)));

  await p.goto('https://u1xdt901za81-d.space-z.ai/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  // ждём меню и догрузку чанков
  for (let i = 0; i < 30; i++) {
    try { if (await p.evaluate(() => [...document.querySelectorAll('button')].some(x => /НАЧАТЬ/i.test(x.textContent)))) break } catch { }
    await sleep(2000);
  }
  await sleep(8000);
  console.log('JS-запросов:', js.length);
  for (const j of js.sort((a, b) => b.size - a.size).slice(0, 15))
    console.log(`  ${j.size}\t${j.u}\t${j.markers.join(',') || '-'}`);
  // версия: маркеры в window
  const ver = await p.evaluate(() => {
    const g = window.__gameRef?.current;
    return {
      title: document.title,
      buttons: [...document.querySelectorAll('button')].map(x => x.textContent.trim()).slice(0, 8),
      hasGame: !!g, phase: g?.phase, vehicles: g?.vehicles?.vehicles?.length, cones: g?.cones?.cones?.length,
      hasProbe: !!window.__probe155, undercity: !!(g && g.undercityLifts), towns: g?.towns?.length,
    };
  }).catch(e => ({ ERR: String(e).slice(0, 150) }));
  console.log('СОСТОЯНИЕ:', JSON.stringify(ver, null, 1));
  console.log('JS-ошибки:', errs.length, errs.slice(0, 2));
  await p.screenshot({ path: '/home/z/my-project/download/v158/pub_menu.jpg' });
  fs.writeFileSync('/home/z/my-project/scripts/v158_pub_sniff.json', JSON.stringify({ js, ver, errs }, null, 1));
  await b.close();
}
main().catch(e => { console.error('FAIL', e); process.exit(1) });
