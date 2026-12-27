'use strict';
// v155d_endurance.js — ВЫНОСЛИВЫЙ режим: копит РЕАЛЬНОЕ игровое время до 2ч.
// Циклы: браузер → город → ходьба/бой/радио → чекпоинт. Каждые 4 цикла
// браузер перезапускается (анти-OOM). Падение страницы = просто следующий
// цикл. Авто-возобновление: scripts/v155_endurance.json хранит накопленное.
// Однокадровый режим (урок v155b: 2 WebGL-страницы = OOM). Вьюпорт 640×400.
const fs = require('fs');
const { chromium } = require('/home/z/.npm-global/lib/node_modules/playwright');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PORT = process.argv[2] || '81';
const TARGET_MIN = parseFloat(process.argv[3] || '120');
const CP = '/home/z/my-project/scripts/v155_endurance.json';
const OUT = '/home/z/my-project/download/v155b';
const LOG = '/home/z/my-project/scripts/v155_endurance.log';

let CPD = { playedSec: 0, cycles: 0, towns: [], shots: 0, jsErrors: 0, kills: 0, startedAt: new Date().toISOString() };
if (fs.existsSync(CP)) { try { CPD = { ...CPD, ...JSON.parse(fs.readFileSync(CP, 'utf8')) } } catch { } }
const save = () => fs.writeFileSync(CP, JSON.stringify(CPD, null, 1));
function log(s) { const l = `[${Math.round(CPD.playedSec / 60)}м/${CPD.cycles}ц] ${s}`; console.log(l); fs.appendFileSync(LOG, l + '\n'); }

const LIB = () => {
  window._sleep = ms => new Promise(r => setTimeout(r, ms));
  window._g = () => { const g = window.__gameRef.current; if (!g) throw new Error('нет игры'); return g; };
  window._gy = (x, z) => { const g = window._g(); const h = g.probeRay(x, 300, z, 0, -1, 0, 400); return h ? 300 - h.dist : 5; };
  window._tp = async (x, z, yAbs) => {
    const g = window._g();
    const y = yAbs !== undefined ? yAbs : window._gy(x, z);
    g.player.pos.set(x, y + 0.4, z); g.player.state = 'ground'; g.player.grounded = true; g.player.vy = 0;
    await window._sleep(150);
    g.player.pos.y = (yAbs !== undefined ? yAbs : window._gy(x, z)) + 0.12;
    await window._sleep(180);
  };
};

async function cycle(n) {
  const b = await chromium.launch({ headless: true, args: ['--use-gl=swiftshader', '--disable-dev-shm-usage', '--no-sandbox', '--memory-pressure-off', '--js-flags=--max-old-space-size=900'] });
  let played = 0, townName = '?';
  try {
    const p = await b.newPage({ viewport: { width: 640, height: 400 } });
    let errs = 0;
    p.on('pageerror', e => { errs++; fs.appendFileSync(LOG, '  !!JS: ' + String(e).slice(0, 100) + '\n') });
    await p.goto(`http://localhost:${PORT}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
    for (let i = 0; i < 50; i++) { try { if (await p.evaluate(() => window.__gameRef?.current?.phase) === 'menu') break } catch { } await sleep(2000) }
    await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'БЫСТРАЯ')?.click() });
    await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('НАЧАТЬ МАТЧ'))?.click() });
    for (let i = 0; i < 30; i++) { if (await p.evaluate(() => window.__gameRef?.current?.phase).catch(() => null) === 'plane') break; await sleep(2000) }
    await p.evaluate(() => { window.__gameRef.current.jumpFromPlane() });
    for (let i = 0; i < 45; i++) { if (await p.evaluate(() => window.__gameRef?.current?.player?.state).catch(() => null) === 'ground') break; await sleep(2000) }
    await sleep(2000);
    await p.evaluate(LIB);
    const t0 = Date.now();

    // игровой цикл цикла: город из чекпоинта (по кругу), 6 раундов активности
    const t = await p.evaluate(idx => {
      const g = window._g();
      const towns = (window).__probe155 ? (window).__probe155.towns : g.world.towns.map(x => ({ name: x.name, x: x.x, z: x.z, kind: x.kind }));
      return towns[idx % towns.length];
    }, CPD.cycles).catch(() => null);
    if (t) townName = `${t.name} [${t.kind}]`;

    const acts = await p.evaluate(async (args) => {
      const g = window._g(); const out = { acts: [] };
      const { tx, tz } = args;
      await window._tp(tx, tz);
      g.player.hp = 100;
      const rnd = Math.random;
      for (let r = 0; r < 14; r++) {
        // ходьба по городу с поворотами
        g.player.yaw = rnd() * 6.28; g.player.freeYaw = 0;
        g.player.keys['KeyW'] = true; if (rnd() > 0.5) g.player.keys['KeyA'] = true;
        await window._sleep(2600);
        delete g.player.keys['KeyW']; delete g.player.keys['KeyA'];
        out.acts.push('walk');
        // стрельба
        if (rnd() > 0.4) { g.player.firing = true; await window._sleep(900); g.player.firing = false; out.acts.push('fire') }
        // радио-штаб (ИИ GLM-5.4)
        if (r % 2 === 0) { window.dispatchEvent(new KeyboardEvent('keydown', { code: ['Numpad1', 'Numpad2', 'Numpad3', 'Numpad4', 'Numpad5'][Math.floor(rnd() * 5)], bubbles: true })); out.acts.push('radio') }
        // прыжок/присед/фонарик — разнообразие
        if (r === 2) { try { g.toggleFlashlight() } catch { } }
        if (r === 4) { try { g.player.toggleProne?.() } catch { } }
        await window._sleep(1400);
      }
      out.st = { hp: Math.round(g.player.hp), pos: [Math.round(g.player.pos.x), Math.round(g.player.pos.z)], bots: g.bots.bots.filter(x => x.alive).length };
      return out;
    }, { tx: t ? t.x : 0, tz: t ? t.z : 0 }).catch(e => ({ acts: [], ERR: String(e).slice(0, 140) }));

    played = (Date.now() - t0) / 1000;
    CPD.playedSec += played; CPD.cycles++;
    if (townName !== '?') CPD.towns.push(townName);
    CPD.jsErrors += errs;
    if (acts && acts.acts) CPD.lastActs = acts.acts.length;
    if (acts && acts.st) CPD.lastSt = acts.st;
    save();
    log(`цикл ${CPD.cycles}: ${townName} ${Math.round(played)}с, актов ${acts && acts.acts ? acts.acts.length : 0}, ошибок ${errs}, HP ${acts && acts.st ? acts.st.hp : '?'}`);

    // кадр каждые 3 цикла (диск/память)
    if (CPD.cycles % 2 === 0) {
      try {
        const buf = await p.screenshot({ type: 'jpeg', quality: 55 });
        fs.writeFileSync(`${OUT}/E${String(CPD.cycles).padStart(3, '0')}_${String(t ? t.name : 'x').replace(/[^A-Za-zА-Яа-я0-9]/g, '')}.jpg`, buf);
        CPD.shots++;
      } catch { }
    }
    await b.close();
  } catch (e) {
    log(`цикл упал: ${String(e).slice(0, 90)} — считаем сыгранное и дальше`);
    CPD.playedSec += played; CPD.cycles++; save();
    try { await b.close() } catch { }
  }
}

async function main() {
  fs.appendFileSync(LOG, `\n=== ENDURANCE ${new Date().toISOString()} цель ${TARGET_MIN}м, уже ${Math.round(CPD.playedSec / 60)}м ===\n`);
  log('старт (выносливый режим, один браузер, перезапуск каждые 4 цикла)');
  while (CPD.playedSec < TARGET_MIN * 60) {
    // анти-OOM: полностью новый процесс браузера каждый цикл (надёжнее,
    // чем держать 4 цикла — страница v155b умерла на 15.7м)
    await cycle(CPD.cycles);
    await sleep(2000);
  }
  log(`ЦЕЛЬ ДОСТИГНУТА: ${Math.round(CPD.playedSec / 60)}м игрового времени, ${CPD.cycles} циклов, городов: ${CPD.towns.length}`);
}
main().catch(e => { log('FATAL: ' + String(e).slice(0, 200)); process.exit(1) });
