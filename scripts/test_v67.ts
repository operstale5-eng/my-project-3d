// test_v67.ts — юнит-тесты v67 «СЕТЬ»: ЗИПЛАЙН-СЕТЬ ИЗ 5 ТРОСОВ.
//  1. КОНСТАНТЫ: ZIPLINES — 5 спецификаций (имена/анкеры/финиши/
//     провисы/backD), ZIPLINE = ZIPLINES[0] (v52-совместимость)
//  2. ГЕОМЕТРИЯ ТРАСС (живая математика): длины 138/106/393/119/222,
//     уклоны 11/9/23/11/12%, клиренс троса ≥2 м на t 0.02..0.95
//     (провис включён), финишные площадки ровные/сухие/вне полотен
//  3. ФИНИШИ НА ФЛАТТЕНАХ: terrainHeight(bx,bz) = baseH своей
//     локации (ВЁСНА 22 / ЭЛЕВАТОР 11.5 / АЭРОДРОМ 12 / РУИНЫ 12)
//  4. МУЛЬТИЛИНИЯ zipline.ts: boardable→индекс (ближайший анкер),
//     board(player, idx), lineName/lineLen, per-line backD/backDy
//     в ранней высадке, физика v52 не тронута (v-гейт/push/hangH)
//  5. GAME wiring: ветка zl>=0 у анкеров, подпись с именем+to,
//     HUD-пейлоад name/len, exit-ветка не тронута
//  6. HUD.tsx: панель с именем линии, прогресс по len (не хардкод)
//  7. WORLD: башня-хаб МЕТЕО (2-я консоль au2 + проём перил daU2),
//     анкер-мачта крыши ВЫСОТКИ, анкер кабины ФАКЕЛА, анкер Т3
//     ВЕТРОПАРКА; коридор чистки деревьев по ВСЕМ линиям;
//     миникарта-цикл; лут финишей (МАГИСТРАЛЬ/СЕВЕР — mid)
import * as fs from 'fs'
import { ZIPLINES, ZIPLINE, terrainHeight, isWater, TOWNS_LAYOUT, ROAD_AXES } from '../src/lib/game/world'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const zipSrc = fs.readFileSync('src/lib/game/zipline.ts', 'utf8')
const hudSrc = fs.readFileSync('src/components/game/HUD.tsx', 'utf8')

// ============================================================
// 1. КОНСТАНТЫ СЕТИ
// ============================================================
{
  check('СЕТЬ: 6 линий с именами (v69: +ПОБЕГ)', ZIPLINES.length === 6
    && ['СТРЕЛА', 'ВЁСНА', 'МАГИСТРАЛЬ', 'ФАКЕЛ', 'СЕВЕР', 'ПОБЕГ'].every((n, i) => ZIPLINES[i].name === n),
    ZIPLINES.map(z => z.name).join('/'))
  check('v52-совместимость: ZIPLINE = ZIPLINES[0] (СТРЕЛА, старые тесты живы)',
    ZIPLINE === ZIPLINES[0] && ZIPLINE.ax === -252.1 && ZIPLINE.sag === 1.4)
  check('ПОДПИСИ направлений (to) у всех линий',
    ZIPLINES.every(z => z.to.length > 3) && ZIPLINES[0].to === 'ЛУГОВОЕ' && ZIPLINES[4].to === 'РУИНЫ «СТАРЫЙ ФОРТ»')
  check('РАННЯЯ ВЫСАДКА: backD/backDy у всех (ФАКЕЛ 1.3/−1.2, СЕВЕР 2.8/−1.2)',
    ZIPLINES.every(z => typeof z.backD === 'number' && typeof z.backDy === 'number')
    && ZIPLINES[3].backD === 1.3 && ZIPLINES[3].backDy === -1.2
    && ZIPLINES[4].backD === 2.8 && ZIPLINES[4].backDy === -1.2
    && ZIPLINES[0].backD === 0 && ZIPLINES[0].backDy === 0.02)
}

// ============================================================
// 2. ГЕОМЕТРИЯ ТРАСС — живая математика (как зонд v67_probe3)
// ============================================================
{
  const wantLen = [138, 106, 393, 119, 223, 50]
  for (let i = 0; i < ZIPLINES.length; i++) {
    const z = ZIPLINES[i]
    const L = Math.hypot(z.bx - z.ax, z.bz - z.az)
    check(`ЛИНИЯ ${z.name}: длина ${wantLen[i]} м`, Math.abs(L - wantLen[i]) <= 1, `${L.toFixed(1)} м`)
    // клиренс над рельефом на теле трассы (провис учтён)
    let minClr = Infinity, at = 0
    for (let s = 0; s <= 240; s++) {
      const t = s / 240
      if (t < 0.02 || t > 0.95) continue
      const x = z.ax + (z.bx - z.ax) * t, zz = z.az + (z.bz - z.az) * t
      const cy = z.ay + (z.by - z.ay) * t - z.sag * Math.sin(Math.PI * t)
      const c = cy - terrainHeight(x, zz)
      if (c < minClr) { minClr = c; at = t }
    }
    check(`ЛИНИЯ ${z.name}: клиренс ≥ 2 м по трассе`, minClr >= 2, `min ${minClr.toFixed(1)} м @t=${at.toFixed(2)}`)
    // трос не уходит под воду у финиша (хвост 0.95..0.99 сухой)
    let wet = 0
    for (let s = 0; s <= 20; s++) {
      const t = 0.95 + s / 20 * 0.04
      const x = z.ax + (z.bx - z.ax) * t, zz = z.az + (z.bz - z.az) * t
      if (isWater(x, zz)) wet++
    }
    check(`ЛИНИЯ ${z.name}: хвост финиша сухой`, wet === 0, `вода ${wet}/21`)
    // ровность финиша
    let spread = 0
    for (let a = 0; a < 8; a++) {
      spread = Math.max(spread, Math.abs(
        terrainHeight(z.bx + Math.cos(a * Math.PI / 4) * 5, z.bz + Math.sin(a * Math.PI / 4) * 5) - terrainHeight(z.bx, z.bz)))
    }
    check(`ЛИНИЯ ${z.name}: площадка финиша ровная (≤0.5 м)`, spread <= 0.5, `${spread.toFixed(2)} м`)
    // до осей дорог
    let roadMin = Infinity
    for (const seg of ROAD_AXES) {
      const L2 = (seg.bx - seg.ax) ** 2 + (seg.bz - seg.az) ** 2 || 1e-9
      const t = Math.max(0, Math.min(1, ((z.bx - seg.ax) * (seg.bx - seg.ax) + (z.bz - seg.az) * (seg.bz - seg.az)) / L2))
      const d = Math.hypot(z.bx - (seg.ax + (seg.bx - seg.ax) * t), z.bz - (seg.az + (seg.bz - seg.az) * t))
      if (d < roadMin) roadMin = d
    }
    check(`ЛИНИЯ ${z.name}: финиш вне полотен (≥4 м)`, roadMin >= 4, `${roadMin.toFixed(1)} м`)
  }
}

// ============================================================
// 3. ФИНИШИ НА ФЛАТТЕНАХ своих локаций
// ============================================================
{
  const want = [
    { z: ZIPLINES[1], h: 22, town: 'ПИОНЕРЛАГЕРЬ «ВЁСНА»' },
    { z: ZIPLINES[2], h: 11.5, town: 'ЭЛЕВАТОР «КОЛОС» (v68: на месте часовни)' },
    { z: ZIPLINES[3], h: 12, town: 'АЭРОДРОМ «БЕРЁЗА»' },
    { z: ZIPLINES[4], h: 12, town: 'РУИНЫ «СТАРЫЙ ФОРТ»' },
  ]
  for (const w of want) {
    const h = terrainHeight(w.z.bx, w.z.bz)
    check(`ФИНИШ «${w.z.name}» на флаттене ${w.town} (${w.h})`, Math.abs(h - w.h) <= 0.15, `h=${h.toFixed(2)}`)
  }
  // хаб-структура: анкеры СТРЕЛЫ/ВЁСНЫ на одной башне (≤4 м друг от друга)
  check('ХАБ МЕТЕО: два анкера на башне (3.2 м между ними)',
    Math.hypot(ZIPLINES[0].ax - ZIPLINES[1].ax, ZIPLINES[0].az - ZIPLINES[1].az) <= 4
    && ZIPLINES[0].ay === ZIPLINES[1].ay)
  // L3 над восточным заливом: между t 0.55..0.7 есть вода (фича
  // «перелёт над бухтой») — и трос там высоко
  {
    const z = ZIPLINES[2]
    let wetHigh = true
    for (let s = 0; s <= 15; s++) {
      const t = 0.55 + s / 15 * 0.15
      const x = z.ax + (z.bx - z.ax) * t, zz = z.az + (z.bz - z.az) * t
      const cy = z.ay + (z.by - z.ay) * t - z.sag * Math.sin(Math.PI * t)
      if (cy - terrainHeight(x, zz) < 20) wetHigh = false
    }
    check('ЛИНИЯ МАГИСТРАЛЬ: над заливом t 0.55..0.70 клиренс ≥20 м', wetHigh)
  }
}

// ============================================================
// 4. МУЛЬТИЛИНИЯ zipline.ts
// ============================================================
{
  check('boardable→ИНДЕКС ближайшего анкера (хаб из 2)',
    /boardable\(pos: THREE\.Vector3\): number/.test(zipSrc)
    && /let best = -1, bestD2 = ZIP\.boardR \* ZIP\.boardR/.test(zipSrc)
    && /for \(let i = 0; i < ZIPLINES\.length; i\+\+\)/.test(zipSrc))
  check('board(player, idx) — линия по индексу',
    /board\(player: PlayerController, idx = 0\): string/.test(zipSrc)
    && /const s = ZIPLINES\[idx\] \?\? ZIPLINES\[0\]/.test(zipSrc))
  check('геттеры lineName/lineLen для HUD',
    /get lineName\(\): string/.test(zipSrc) && /get lineLen\(\): number/.test(zipSrc))
  check('РАННЯЯ ВЫСАДКА: шаг назад по backD/backDy (ФАКЕЛ/СЕВЕР)',
    /s\.ax - Math\.sin\(this\.yaw\) \* s\.backD/.test(zipSrc)
    && /s\.ay \+ s\.backDy/.test(zipSrc))
  check('спецификация активной линии: spec-геттер',
    /private get spec\(\): ZipSpec \{ return ZIPLINES\[this\.lineIdx\] \}/.test(zipSrc)
    && /lineIdx = -1/.test(zipSrc))
  check('физика v52 не тронута: v-гейт/подтяг/hangH/прыжок в ffVel',
    /Math\.sqrt\(2 \* ZIP\.brakeA \* \(1 - this\.t\) \* this\.L\)/.test(zipSrc)
    && /push: 1\.9/.test(zipSrc) && /hangH: 1\.45/.test(zipSrc)
    && /player\.ffVel\.set\(this\._dir\.x \* vJump, 0, this\._dir\.z \* vJump\)/.test(zipSrc))
  check('сообщение старта с именем линии и пунктом назначения',
    /`ТРОС «\$\{s\.name\}»: ПОЕХАЛИ! → \$\{s\.to\} · \[F\] — СПРЫГНУТЬ \(ПАРАШЮТ\)`/.test(zipSrc))
}

// ============================================================
// 5. GAME wiring
// ============================================================
{
  check('ИМПОРТ ZIPLINES в game.ts (подписи у анкеров)', /ZIPLINES \} from '\.\/world'/.test(game))
  check('ВЕТКА ПОСАДКИ: zl>=0 → board(player, zl)',
    /const zl = this\.zipline\.boardable\(this\.player\.pos\)\n      if \(zl >= 0\) \{\n        return this\.zipline\.board\(this\.player, zl\)/.test(game))
  check('ПОДПИСКА у анкера: имя + направление (ТРОС «ИМЯ»: [F] — ПОЕХАЛИ → TO)',
    /const zs = ZIPLINES\[zl\]/.test(game)
    && /`ТРОС «\$\{zs\.name\}»: \[F\] — ПОЕХАЛИ → \$\{zs\.to\}`/.test(game))
  check('HUD-пейлоад: speed/toEnd/name/len',
    /name: this\.zipline\.lineName/.test(game) && /len: Math\.round\(this\.zipline\.lineLen\)/.test(game))
  check('ветка выхода с троса не тронута (раньше лута/дверей)',
    /if \(this\.zipline\.riding\) \{\n      return this\.zipline\.exit\(this\.player\)\n    \}/.test(game))
}

// ============================================================
// 6. HUD.tsx — панель с именем линии
// ============================================================
{
  check('HUD: ТРОС «{hud.zipline.name}» + прогресс по len',
    /ТРОС «\{hud\.zipline\.name\}»/.test(hudSrc)
    && /hud\.zipline\.toEnd \/ Math\.max\(1, hud\.zipline\.len\)/.test(hudSrc))
}

// ============================================================
// 7. WORLD — геометрия стартов/финишей/миникарты
// ============================================================
{
  check('МЕТЕО-ХАБ: 2-я консоль (armLen2/анкер/тяга) + проём перил daU2',
    /const au2 = Math\.atan2\(ZIPLINES\[1\]\.ax - tx, ZIPLINES\[1\]\.az - tz\)/.test(world)
    && /const railHere = daA > 0\.42 && daU > 0\.4 && daU2 > 0\.4/.test(world)
    && /const armLen2 = Math\.hypot\(z2\.ax - tx, z2\.az - tz\)/.test(world))
  check('МЕТЕО-ХАБ: щит-указатель ДВУХ линий на палубе',
    /← ЛАГЕРЬ «ВЁСНА» · 106 М/.test(world) && /→ ЛУГОВОЕ · 138 М/.test(world))
  check('ВЫСОТКА: анкер-мачта «МАГИСТРАЛЬ» на СВ углу крыши',
    /АНКЕР-МАЧТА троса «МАГИСТРАЛЬ» — СВ угол/.test(world)
    && /const z3 = ZIPLINES\[2\]/.test(world)
    && /→ ЭЛЕВАТОР · 393 М/.test(world))
  check('ФАКЕЛ: анкер на восточном парапете кабины + щиток на столе',
    /АНКЕР троса «ФАКЕЛ» — кронштейн ВОСТОЧНОГО/.test(world)
    && /const z4 = ZIPLINES\[3\]/.test(world)
    && /ТРОС «ФАКЕЛ»'/.test(world))
  check('ВЕТРОПАРК: консоль Т3 за краем кольца + тяга от топа ствола',
    /АНКЕР троса «СЕВЕР» — консоль от ствола Т3/.test(world)
    && /const z5 = ZIPLINES\[4\]/.test(world)
    && /const topY = gy \+ WINDFARM\.towerH \+ 2\.2/.test(world))
  check('ТРОСЫ: цикл по ZIPLINES — кабель/вымпелы/финиш/щит/скамья/лут',
    /for \(const li of ZIPLINES\) \{/.test(world)
    && /`ТРОС «\$\{li\.name\}»`/.test(world)
    && /\$\{info\[0\]\} · \$\{Math\.round\(L\)\} М ↑/.test(world))
  check('ЛУТ финишей: МАГИСТРАЛЬ/СЕВЕР — mid, короткие — common',
    /tier: \(li\.name === 'МАГИСТРАЛЬ' \|\| li\.name === 'СЕВЕР'\) \? 'mid' : 'common'/.test(world))
  check('КОРИДОР чистки деревьев по ВСЕМ линиям (просека 5 м)',
    /for \(const zs of ZIPLINES\) \{\n      const zbx = zs\.bx - zs\.ax/.test(world))
  check('МИНИКАРТА: цикл + станции + имена линий',
    /for \(const zs of ZIPLINES\) \{\n      const ax = toPx\(zs\.ax\)/.test(world)
    && /g\.strokeText\(zs\.name, mx, mz - 5\)/.test(world))
  check('БЕЗ БОТОВ: система только у игрока (bots.ts не тронут)',
    !fs.readFileSync('src/lib/game/bots.ts', 'utf8').includes('zipline'))
}

console.log(`\n=== test_v67: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
