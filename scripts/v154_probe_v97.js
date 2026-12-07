'use strict';
// v154_probe_v97.js — живая проба СТАРОЙ версии (v97) через превью-порт 81.
// Защита от отличий API: опциональные цепочки, дамп кнопок, универсальный кадр.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '81';
const OUT = '/home/z/my-project/download/v154';

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  const jsErrors = [];
  p.on('pageerror', e => jsErrors.push(String(e).slice(0, 100)));
  p.on('console', m => { if (m.type() === 'error') jsErrors.push(m.text().slice(0, 100)) });

  await p.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 45; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  const buttons = await p.evaluate(() => [...document.querySelectorAll('button')].map(x => x.textContent.trim()).filter(Boolean).slice(0, 10));
  console.log('кнопки меню:', JSON.stringify(buttons));
  // кликаем: БЫСТРАЯ → любая с НАЧАТЬ/СТАРТ
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /БЫСТР/i.test(x.textContent))?.click() });
  await sleep(1500);
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => /НАЧАТЬ|СТАРТ/i.test(x.textContent))?.click() });
  // ждём самолёт/плейн
  let phaseNow = 'menu';
  for (let i = 0; i < 30; i++) { phaseNow = await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) || 'menu'; if (phaseNow === 'plane') break; await sleep(2000) }
  console.log('фаза:', phaseNow);
  await p.evaluate(() => { const g = window.__gameRef?.current; if (g?.jumpFromPlane) g.jumpFromPlane(); }).catch(() => { });
  // ждём приземления
  for (let i = 0; i < 45; i++) { const st = await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null); if (st === 'ground') break; await sleep(2000) }
  await sleep(8000);

  const info = await p.evaluate(() => {
    const g = window.__gameRef?.current; if (!g) return { err: 'нет gameRef' };
    const keys = Object.keys(g);
    let vehCount = -1;
    try { vehCount = g.vehicles?.vehicles?.length ?? (Array.isArray(g.vehicles) ? g.vehicles.length : -1) } catch { }
    return {
      phase: g.phase,
      vehKey: keys.filter(k => /veh|car|transport/i.test(k)),
      vehicles: vehCount,
      conesKey: keys.filter(k => /cone|slalom/i.test(k)),
      worldKeys: keys.filter(k => /world|under|fear/i.test(k)),
      playerState: g.player?.state,
    };
  }).catch(e => ({ err: String(e).slice(0, 150) }));
  console.log('СТАРАЯ ВЕРСИЯ (порт ' + PORT + '):', JSON.stringify(info));
  console.log('JS-ошибки:', jsErrors.length ? jsErrors.slice(0, 3) : 'НЕТ');

  // кадр: день + выкл туман + скриншот страницы целиком
  await p.evaluate(() => {
    const g = window.__gameRef?.current; if (!g) return;
    try { g.matchTime = 60 } catch { }
    try { if (g.weather) { g.weather.foggy = false; g.weather.active = false } } catch { }
    try { if (g.scene?.fog) { g.scene.fog.near = 2500; g.scene.fog.far = 4500 } } catch { }
  }).catch(() => { });
  await sleep(2500);
  fs.mkdirSync(OUT, { recursive: true });
  const buf = await p.screenshot({ type: 'jpeg', quality: 88 });
  fs.writeFileSync(`${OUT}/v97_world.jpg`, buf);
  console.log('кадр: v97_world.jpg (' + buf.length + ' байт)');
  await b.close();
}
main().catch(e => { console.log('FATAL:', String(e).slice(0, 200)); process.exit(1) });
