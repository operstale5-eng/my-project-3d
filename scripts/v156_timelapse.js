'use strict';
// v156_timelapse.js — TIME-LAPSE ПОЛНЫЙ МАТЧ: прямой вызов game.update()
// с dt=0.05 (клэмп игры) по 20 тиков на «секунду матча», без ожидания RAF.
// Цели: (1) дожить матч ДО КОНЦА — финальные фазы зоны 6-7, победа;
// (2) накопить игровое время в 10-ки раз быстрее wall-clock;
// (3) поймать деградацию: FPS/память/ошибки на длинной дистанции.
// Важно: рендер идёт своим чередом по RAF (2-4 FPS headless — не мешает),
// мы лишь ДОПОЛНИТЕЛЬНО качаем логику. dt игры честный = 0.05*тик.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '81';
const WALL_MIN = parseFloat(process.argv[3] || '15');   // сколько wall-минут гнать
const TPS = parseInt(process.argv[4] || '20', 10);       // тиков update() на сек wall
const OUT = '/home/z/my-project/download/v156';
const CP = '/home/z/my-project/scripts/v156_timelapse.json';
const LOG = '/home/z/my-project/scripts/v156_timelapse.log';

let R = { matchSec: 0, ticks: 0, wallSec: 0, phases: [], events: [], jsErrors: 0, startedAt: new Date().toISOString() };
if (fs.existsSync(CP)) { try { R = { ...R, ...JSON.parse(fs.readFileSync(CP, 'utf8')) } } catch { } }
const save = () => fs.writeFileSync(CP, JSON.stringify(R, null, 1));
function log(s) { const l = `[матч ${Math.round(R.matchSec / 60)}м/${R.ticks}т] ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); }

const LIB = () => {
  window._sleep = ms => new Promise(r => setTimeout(r, ms));
  window._g = () => { const g = window.__gameRef.current; if (!g) throw new Error('нет игры'); return g; };
  // ТАНК РЕАЛЬНОГО ВРЕМЕНИ: качаем update() напрямую. dt фиксирован 0.05
  // (=клэмп игры, физика идентична 20 FPS). RAF продолжает рендерить сам.
  window._pump = async (wallMs, tps, cb) => {
    const g = window._g();
    const period = 1000 / tps;
    const tEnd = performance.now() + wallMs;
    let ticks = 0; let lastPhase = g.zone.state; let lastPhaseIdx = g.zone.phaseIndex;
    const snap = () => ({
      hp: Math.round(g.player.hp), phase: g.player.state, zoneR: Math.round(g.zone.radius),
      zoneSt: g.zone.state, zoneIdx: g.zone.phaseIndex, alive: g.bots.bots.filter(b => b.alive).length,
      m: Math.round(g.matchTime), pos: [Math.round(g.player.pos.x), Math.round(g.player.pos.z)],
    });
    const out = { snaps: [], matchEnd: null, ticksPerSec: 0 };
    const t0 = performance.now();
    while (performance.now() < tEnd) {
      // пакет тиков без yield — потом короткий yield для отзывчивости
      for (let i = 0; i < 40 && performance.now() < tEnd; i++) {
        // v156.4: бессмертие — боты сносили 100 HP за 2 игровых
        // секунды между хилами (place 29). 10000 HP + хил каждые
        // 40 тиков: макс. ДПС бота ~200 → непробиваемо. Тест-стенд
        // изучает фазы зоны, живой игрок = помеха.
        if (i % 40 === 0) {
          g.player.hp = 10000;
          // следуем за зоной: телепорт к центру при выходе за полрадиуса
          const c = g.zone.center;
          const dd = Math.hypot(g.player.pos.x - c.x, g.player.pos.z - c.y);
          if (dd > g.zone.radius * 0.5) {
            g.player.pos.x = c.x + (g.player.pos.x - c.x) * 0.3;
            g.player.pos.z = c.y + (g.player.pos.z - c.y) * 0.3;
            g.player.state = 'ground'; g.player.grounded = true;
          }
        }
        g.update();
        ticks++;
        // смерть игрока: endMatch уже отработал внутри update — фиксируем
        if (g.player.state === 'dead' || g.phase === 'over') {
          out.matchEnd = { reason: g.phase === 'over' ? 'over' : 'dead', killer: g.playerKiller || null, ...snap() };
          return out;
        }
        if (g.zone.state !== lastPhase || g.zone.phaseIndex !== lastPhaseIdx) {
          lastPhase = g.zone.state; lastPhaseIdx = g.zone.phaseIndex;
          out.snaps.push({ ev: 'zone', ...snap() });
        }
      }
      await new Promise(r => setTimeout(r, Math.max(0, period - 4)));
    }
    out.ticksPerSec = Math.round(ticks / ((performance.now() - t0) / 1000));
    out.snaps.push({ ev: 'final', ...snap() });
    return out;
  };
  return 'ok';
};

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.appendFileSync(LOG, `\n=== TIMELAPSE ${new Date().toISOString()} wall=${WALL_MIN}м tps=${TPS} ===\n`);
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off', '--js-flags=--max-old-space-size=900'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  p.on('pageerror', e => { R.jsErrors++; fs.appendFileSync(LOG, '  !!JS: ' + String(e).slice(0, 100) + '\n') });
  await p.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 50; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
  for (let i = 0; i < 30; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
  await p.evaluate(() => {
    const g = window.__gameRef.current;
    g.jumpFromPlane();
  });
  // v156.3: телепорт не раскрывает парашют (по таймингу) — направляем
  // ПОЛЁТ к центру: ждём раскрытия, ведём yaw на (0,0), поправляя
  // позицию. Приземление — внутри первого круга зоны.
  for (let i = 0; i < 45; i++) {
    const st = await p.evaluate(() => {
      const g = window.__gameRef.current;
      if (g.player.state === 'parachute' || g.player.state === 'ground') {
        // рулим к центру: yaw = atan2(dx, dz) от позиции к (0,0)
        const dx = -g.player.pos.x, dz = -g.player.pos.z;
        if (Math.hypot(dx, dz) > 5) {
          g.player.yaw = Math.atan2(dx, dz);
          g.player.freeYaw = 0;
          // подруливаем позицией (мягко, 6% к центру каждый опрос)
          g.player.pos.x += dx * 0.06;
          g.player.pos.z += dz * 0.06;
        }
      }
      return g.player.state;
    }).catch(() => null);
    if (st === 'ground') break;
    await sleep(2000);
  }
  // страховка: если завис в парашюте над центром — доталкиваем вниз
  await p.evaluate(() => {
    const g = window.__gameRef.current;
    if (g.player.state === 'parachute') {
      const h = g.probeRay(g.player.pos.x, 300, g.player.pos.z, 0, -1, 0, 400);
      if (h) g.player.pos.y = Math.min(g.player.pos.y, 300 - h.dist + 25);
    }
    g.player.hp = 10000;
  });
  await sleep(1500);
  await p.evaluate(LIB);
  // v156.1: страж спуска — боты стреляют по парашютисту, лечим сразу
  // после приземления (матч v156 умер на 65-й секунде, 0 тиков)
  await p.evaluate(() => { const g = window._g(); g.player.hp = 10000; });

  // ГОНКА: pump wall-минутами, между ними лёгкая активность (двигаемся,
  // лечимся) чтобы быть живым участником, а не манекеном зоны
  const tEnd = Date.now() + WALL_MIN * 60000;
  let chunkN = 0;
  while (Date.now() < tEnd) {
    chunkN++;
    const res = await p.evaluate(async (args) => {
      const { wallMs, tps } = args;
      const g = window._g();
      // v156.1: игрок уже мог умереть между чанками — мёртвая игра
      // не качается. Воскрешаем (тест-стенд, не честный матч)
      if (g.player.state === 'dead' || g.phase === 'over') {
        return { matchEnd: { reason: 'dead-before-chunk', hp: 0, m: Math.round(g.matchTime), alive: g.bots.bots.filter(b => b.alive).length } };
      }
      // держим игрока живым и в зоне: чиним HP, идём к центру зоны
      g.player.hp = 10000;
      const c = g.zone.center;
      const d = Math.hypot(g.player.pos.x - c.x, g.player.pos.z - c.y);
      if (d > g.zone.radius * 0.5) {
        g.player.pos.x += (c.x - g.player.pos.x) * 0.4;
        g.player.pos.z += (c.y - g.player.pos.z) * 0.4;
        g.player.state = 'ground'; g.player.grounded = true;
      }
      g.renderOff = true;   // v156: логика без GPU-проходов
      const r = await window._pump(wallMs, tps);
      g.renderOff = false;  // кадр ниже снимется с живым рендером
      r.zoneFinal = { r: Math.round(g.zone.radius), idx: g.zone.phaseIndex, st: g.zone.state };
      r.result = g.result ? { win: g.result.win, place: g.result.place, alive: g.result.aliveAtEnd } : null;
      return r;
    }, { wallMs: 55000, tps: TPS }).catch(async e => {
      log('pump упал: ' + String(e).slice(0, 100) + ' — перезапуск цикла');
      return null;
    });

    if (res) {
      R.ticks += res.ticksPerSec ? Math.round(res.ticksPerSec * 55) : 0;
      R.matchSec = await p.evaluate(() => Math.round(window._g().matchTime)).catch(() => R.matchSec);
      R.wallSec = Math.round((Date.now() - Date.parse(R.startedAt)) / 1000);
      if (res.matchEnd) { R.events.push({ chunk: chunkN, ...res.matchEnd }); log('МАТЧ ЗАВЕРШИЛСЯ: ' + JSON.stringify(res.matchEnd)); }
      for (const s of res.snaps.filter(x => x.ev === 'zone')) { R.phases.push(s); log('зона: ' + JSON.stringify(s)) }
      log(`чанк ${chunkN}: тиков/с ${res.ticksPerSec}, матч ${Math.round(R.matchSec / 60)}м, ${res.snaps.length} снимков, результат: ${JSON.stringify(res.result)}`);
      save();
    }
    // кадр раз в 2 чанка
    if (chunkN % 2 === 0) {
      try { fs.writeFileSync(`${OUT}/T${String(chunkN).padStart(2, '0')}.jpg`, await p.screenshot({ type: 'jpeg', quality: 55 })) } catch { }
    }
    // матч кончился — выходим из гонки
    if (res && res.matchEnd) break;
  }

  R.finalFps = await p.evaluate(() => { const g = window._g(); return { fps: Math.round(g.fps ?? 0), heap: window.performance.memory ? Math.round(window.performance.memory.usedJSHeapSize / 1048576) : null } }).catch(() => null);
  R.done = true; save();
  log(`ГОТОВО: матча прожито ${Math.round(R.matchSec / 60)} мин (${R.ticks} тиков), wall ${Math.round(R.wallSec / 60)} мин, ошибок ${R.jsErrors}`);
  await b.close();
}
main().catch(e => { log('FATAL: ' + String(e).slice(0, 200)); R.fatal = String(e).slice(0, 200); save(); process.exit(1) });
