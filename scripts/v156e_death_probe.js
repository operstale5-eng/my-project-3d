'use strict';
// v156e_death_probe.js — ЧТО убивает игрока на 60-й секунде до накачки?
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off'] });
  const p = await b.newPage({ viewport: { width: 480, height: 300 } });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await p.goto('http://localhost:81', { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 50; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
  for (let i = 0; i < 30; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
  await p.evaluate(() => { window.__gameRef.current.jumpFromPlane() });

  // следим каждую секунду: HP, state, что меняется
  for (let s = 0; s < 100; s++) {
    await sleep(1000);
    const st = await p.evaluate(() => {
      const g = window.__gameRef.current;
      if (!g) return { no: 1 };
      return {
        t: Math.round(g.matchTime), hp: Math.round(g.player.hp), st: g.player.state,
        phase: g.phase, killer: g.playerKiller || null, y: Math.round(g.player.pos.y),
        result: g.result ? { place: g.result.place, reason: g.result.reason } : null,
      };
    }).catch(e => ({ ERR: String(e).slice(0, 60) }));
    console.log(`сек${s}:`, JSON.stringify(st));
    if (st && (st.st === 'dead' || st.phase === 'over')) {
      const extra = await p.evaluate(() => {
        const g = window.__gameRef.current;
        return {
          killer: g.playerKiller, result: g.result,
          killfeed: (window.__lastKillFeed || []).slice(-5),
          bots: g.bots.bots.filter(b => b.alive).length,
        };
      }).catch(() => ({}));
      console.log('СМЕРТЬ:', JSON.stringify(extra).slice(0, 400));
      break;
    }
  }
  console.log('JS-ошибки:', errs.slice(0, 3));
  await b.close();
}
main().catch(e => { console.log('FATAL:', String(e).slice(0, 200)); process.exit(1) });
