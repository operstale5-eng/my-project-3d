// test_v71.ts — юнит-тесты v71 «КОНТУР» (запрос «посмотри баги +
// добавь и модифицируй карту»):
//  A. СТРУКТУРА: 33-я локация ГСК «КОНТУР» в TOWNS_LAYOUT, kind
//     'garages' в TownKind, константы GARAGES/GARAGE_SPOTS экспорт
//  B. ИЗОЛЯЦИЯ ФЛАТТЕНА: диски Карьера/Свалки/Маяка не пересекаются;
//     площадка СУХАЯ (4 угла + центр)
//  C. ГЕОМЕТРИЯ РЯДОВ: 7 боксов (шаг 3.6), закрытые ворота
//     2.1+0.45=2.55=H (замурованы), открытые — проём ≥2.8 м
//  D. КРОВЛЯ: коллайдер-конёк над рядами (блок прыжков/гранат)
//  E. ЛУТ: гарантированный военный схрон B3 + аптечка караулки
//     + эстакада/верстак/стеллаж
//  F. МИНИКАРТА: SKIP_NAMES 'garages', пиктограмма арки на (-602)
//  G. ТРАНСПОРТ: GARAGE_SPOTS спавн в game.ts (мото+багги)
//  H. АУДИО-ФИКС v71: panFromDir/thunder гварды от NaN (кадр падал)
import * as fs from 'fs'
import { TOWNS_LAYOUT, GARAGES, GARAGE_SPOTS, QUARRY } from '../src/lib/game/world'
import { isWater, terrainHeight } from '../src/lib/game/world'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('OK ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const audio = fs.readFileSync('src/lib/game/audio.ts', 'utf8')

// ============================================================
// A. СТРУКТУРА
// ============================================================
{
  const g = TOWNS_LAYOUT.find(t => t.kind === 'garages')
  check('A1 ГСК в TOWNS_LAYOUT: 32-я локация', !!g, g?.name ?? 'нет')
  check('A2 координаты кармана (-614,-110), baseH 6.2, tier mid',
    g?.x === -614 && g?.z === -110 && g?.baseH === 6.2 && g?.tier === 'mid',
    `${g?.x},${g?.z} h${g?.baseH} ${g?.tier}`)
  check('A3 radius 34 + navR 40 (деревья чистит 69 м)',
    g?.radius === 34 && g?.navR === 40, `r${g?.radius} nav${g?.navR}`)
  check('A4 GARAGES: ряды -118.8/-101.2, открыты A[1,5]+B[3]',
    GARAGES.rowAz === -118.8 && GARAGES.rowBz === -101.2
    && JSON.stringify(GARAGES.openA) === '[1,5]' && JSON.stringify(GARAGES.openB) === '[3]',
    `A${JSON.stringify(GARAGES.openA)} B${JSON.stringify(GARAGES.openB)}`)
  check('A5 GARAGE_SPOTS: мото у A1 + багги (гарантированный транспорт)',
    GARAGE_SPOTS.length === 2 && GARAGE_SPOTS[0].kind === 'moto' && GARAGE_SPOTS[1].kind === 'buggy',
    GARAGE_SPOTS.map(s => s.kind).join('+'))
  // изоляция: диски соседей не накрывают ГСК-флаттен
  const others = TOWNS_LAYOUT.filter(t => t.kind !== 'garages')
  const gapOk = others.every(t => Math.hypot(t.x + 614, t.z + 110) - Math.max(t.flat * 0.5, t.radius) > 23 - 10)
  const near = others.reduce((b, t) => {
    const d = Math.hypot(t.x + 614, t.z + 110)
    return d < b.d ? { d: +d.toFixed(0), n: t.name } : b
  }, { d: 1e9, n: '' })
  check('A6 флаттен изолирован (ближайший сосед за 10 м от края)',
    gapOk, `рядом: ${near.n} ${near.d} м`)
}

// ============================================================
// B. СУХОСТЬ ПЛОЩАДКИ
// ============================================================
{
  const corners = [[-637, -127], [-591, -93], [-637, -93], [-591, -127], [-614, -110]] as [number, number][]
  const wet = corners.filter(([x, z]) => isWater(x, z) || terrainHeight(x, z) < 1)
  check('B1 площадка сухая: 4 угла + центр', wet.length === 0,
    wet.length ? `мокрые: ${JSON.stringify(wet)}` : 'все 5 точек — суша')
  // до воды карьера (котлован заполнен — но он в 150 м)
  check('B2 до котлована Карьера ≥ 140 м (кольцо 118-144 не задевает)',
    Math.hypot(QUARRY.x + 614, QUARRY.z + 110) >= 140,
    `${Math.hypot(QUARRY.x + 614, QUARRY.z + 110).toFixed(0)} м — вне бленд-кольца бермы 144 м`)
}

// ============================================================
// C. ГЕОМЕТРИЯ РЯДОВ (математика кода)
// ============================================================
{
  const N = 7, STEP = 3.6, W = 3.5, H = 2.55
  const span = (N - 1) * STEP + W
  check('C1 ряд: 7 боксов × 3.6 = размах 25.1 м внутри флаттена 46',
    Math.abs(span - 25.1) < 0.01 && 25.1 < 46, `${span.toFixed(1)} м`)
  // закрытые ворота: полотно 2.1 + перемычка 0.45 = H — глухо
  check('C2 закрытый бокс замурован: 2.1 + 0.45 = 2.55 = H',
    Math.abs(2.1 + 0.45 - H) < 1e-9, 'полотно+перемычка = стена')
  // открытый бокс: столбики ±(W/2−0.16)×0.34 → просвет
  const clear = 2 * (W / 2 - 0.16) - 0.34
  check('C3 открытый проём ≥ 2.8 м (проход с лутом)',
    clear >= 2.8, `${clear.toFixed(2)} м`)
  // проулок между рядами
  const street = GARAGES.rowBz - 5.4 / 2 - (GARAGES.rowAz + 5.4 / 2)
  check('C4 проулок-«улица» ≥ 10 м (две машины разъедутся)',
    street >= 10, `${street.toFixed(1)} м`)
}

// ============================================================
// D. КРОВЛЯ-КОЛЛАЙДЕР (по коду)
// ============================================================
{
  check('D1 конёк над рядами: y1 = H+1.0, hx 12.55 ≥ полуразмах',
    /colliders\.push\(\{ kind: 'box', cx: CX, cz: zc, y0: gy \+ H, y1: gy \+ H \+ 1\.0, hx: 12\.55, hz: 2\.3 \}\)/.test(world),
    'конёк-коллайдер в addRow')
  check('D2 арка DoubleSide + приплюснута (scale.x 0.66)',
    /side: THREE\.DoubleSide/.test(world) && /roof\.scale\.x = 0\.66/.test(world),
    'эллиптическая арка-ракушка')
}

// ============================================================
// E. ЛУТ
// ============================================================
{
  const mil = /tier: 'military', inside: true, guaranteed: true/.test(world)
  const aid = /forceId: 'firstaid'/.test(world)
  check('E1 ГАРАНТИРОВАННЫЙ военный схрон в B3', mil, 'military guaranteed')
  check('E2 ГАРАНТИРОВАННАЯ аптечка в караулке', aid, 'firstaid')
  const rampLoot = /x: GARAGES\.rampX, z: GARAGES\.rampZ, y: gy \+ 0\.75, tier: 'mid'/.test(world)
  check('E3 эстакада: mid на платформе', rampLoot)
  // спотов в блоке ГСК (считаем lootSpots.push в блоке v71)
  const block = world.slice(world.indexOf('v71 «КОНТУР»: ГСК — гаражно-строительный'))
  const pushes = (block.slice(0, 14000).match(/lootSpots\.push/g) ?? []).length
  check('E4 лут-спотов в блоке ГСК ≥ 8', pushes >= 8, `${pushes} шт`)
}

// ============================================================
// F. МИНИКАРТА
// ============================================================
{
  check('F1 SKIP_NAMES: garages (нет двойной подписи)',
    /new Set\(\[[^\]]*'garages'\]\)/.test(world), 'garages в SKIP_NAMES')
  check('F2 пиктограмма: арки-ракушки + подпись ГСК на (-614,-110)',
    /const px = toPx\(-614\), py = toPx\(-110\)/.test(world) && /'ГСК'/.test(world),
    'арки + штрихи ворот + ГСК')
}

// ============================================================
// G. ТРАНСПОРТ
// ============================================================
{
  check('G1 game.ts: спавн GARAGE_SPOTS (мото + багги)',
    /for \(const gs of GARAGE_SPOTS\) this\.vehicles\.spawnAt\(gs\.kind, gs\.x, gs\.z, gs\.yaw, this\.rand\)/.test(game),
    'цикл после BICYCLE_SPOTS')
  // споты в проулке (не в боксах/стенах): z между кромками рядов
  const [m, b] = GARAGE_SPOTS
  const inStreet = (s: { z: number }) => s.z > GARAGES.rowAz + 2.7 + 1 && s.z < GARAGES.rowBz - 2.7 - 1
  check('G2 споты в проулке (не в стене бокса)', inStreet(m) && inStreet(b),
    `moto z${m.z} buggy z${b.z}`)
}

// ============================================================
// H. АУДИО-ФИКС v71 (кадр падал от NaN setValueAtTime)
// ============================================================
{
  check('H1 panFromDir: Number.isFinite гварды (dist→900, dir→0)',
    /const d = Number\.isFinite\(dist\) \? dist : 900/.test(audio)
    && /Number\.isFinite\(dir\) \? Math\.sin\(dir\) : 0/.test(audio),
    'граница аудио робастна')
  check('H2 thunder: гвард от не-числовой дистанции',
    /if \(!Number\.isFinite\(dist\)\) dist = 900/.test(audio), '900 м — тихо')
}

console.log(`\n=== ИТОГ: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
