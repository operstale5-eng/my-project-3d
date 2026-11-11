// test_v62.ts — юнит-тесты v62 «РАССЫПКА»:
//  1. РАССЫПКА БОТОВ: прыжок по ВДОЛЬ-ТРАССОВОЙ проекции (борт
//     «над» точкой при любом боковом удалении), боковые >320 м
//     подтягиваются к проекции, аварийный выброс — ПОБОТНЫЙ веер
//     (было: 21/29 ботов кучей <25 м — репорт «боты ~20 в одном месте»)
//  2. КАРТА «ФАКЕЛ»: 28-я локация — сигнальная вышка на мысу
//     восточной бухты (лут-флаттен, фирменные 26,5 мм, марши)
//  3. ПОЛИГОН «ЗАРНИЦА»: мешки/мишени/флагшток у парка
//  4. ИНВАРИАНТЫ: флаттен не задевает чужие круги, пропсы скип,
//     minimap-пиктограмма, деревья чистятся
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const bots = fs.readFileSync('src/lib/game/bots.ts', 'utf8')

// ============================================================
// 1. РАССЫПКА БОТОВ (jumpIfClose)
// ============================================================
{
  check('сигнатура: курс борта передаётся в jumpIfClose', /jumpIfClose\(bot: Bot, planeX: number, planeZ: number, dirX: number, dirZ: number, exit: THREE\.Vector3, planeT: number\)/.test(bots))
  check('триггер: ВДОЛЬ-ТРАССОВАЯ проекция (не евклид d)', /const s = relX \* dirX \* dirZ \+ relZ|const s = relX \* dirX \+ relZ \* dirZ/.test(bots), 's = (spot−plane)·dir')
  check('боковое удаление считается', /const lateral = Math\.abs\(relX \* -dirZ \* dirX|const lateral = Math\.abs\(relX \* -dirZ \+ relZ \* dirX\)/.test(bots))
  check('прыжок при s < jumpDist (борт над точкой)', /if \(s < bot\.jumpDist \|\| planeT > 0\.82\) \{/.test(bots))
  check('евклидова дистанция убрана из триггера', !/const d = Math\.hypot\(planeX - bot\.landingSpot\.x, planeZ - bot\.landingSpot\.z\)/.test(bots))
  // аварийный выброс: поботный веер 12–67 м
  const ai = bots.indexOf('аварийный выброс у выхода')
  const veer = bots.indexOf('12 + Math.random() * 55')
  check('аварийный выброс: веер 12–67 м ПОБОТНО', ai >= 0 && veer > ai)
  check('аварийный веер: проверка на воду/высоту', /if \(terrainHeight\(nx, nz\) < 2 \|\| waterSurfaceAt\(nx, nz\) !== null\) \{ nx = bx; nz = bz \}/.test(bots))
  // боковые подтягиваются к проекции на трассу
  check('боковые >320 м: подтяжка к сухой проекции', /else if \(lateral > 320\) \{/.test(bots) && /const projX = planeX \* dirX \* s|const projX = planeX \+ dirX \* s/.test(bots))
  check('подтяжка: random 0–40 м вокруг суши + проверка', /const off = Math\.random\(\) \* 40/.test(bots))
  check('вылет с рампы: разброс по ширине сохранён', /exit\.x \+ \(Math\.random\(\) - 0\.5\) \* 2\.2/.test(bots))
  // вызов из game.ts с курсом
  const ci = game.indexOf('jumpIfClose(b, p.x, p.z')
  check('game.ts: вызывает с курсом pd62', ci >= 0 && /pd62\.x, pd62\.y/.test(game.slice(ci, ci + 140)), 'dir из plane.dir()')
}

// ============================================================
// 2. КАРТА: СИГНАЛЬНАЯ ВЫШКА «ФАКЕЛ»
// ============================================================
{
  check('константа SIGNAL (мыс 505,−235, плато 6.5)', /export const SIGNAL = \{/.test(world) && /x: 505, z: -235, baseH: 6\.5/.test(world))
  check('константа ДО TOWNS_LAYOUT (нет TDZ)', world.indexOf('export const SIGNAL') < world.indexOf("name: 'КАМЕНКА'"))
  const li = world.indexOf("{ name: 'ВЫШКА «ФАКЕЛ»'")
  check('TOWNS_LAYOUT: запись ВЫШКА «ФАКЕЛ» kind signal', li >= 0 && /kind: 'signal'/.test(world.slice(li, li + 240)))
  check('запись: flat 38 / radius 26 / buildingCount 0', /flat: 38, baseH: SIGNAL\.baseH/.test(world) && /radius: 26, kind: 'signal'/.test(world))
  check('TownKind: +signal', /'junkyard' \| 'signal'/.test(world))
  check('pickType: signal → shed (ничего не строится)', /case 'signal': return 'shed'/.test(world))
  check('скип случайных пропсов у вышки', /if \(t\.kind === 'signal'\) continue/.test(world))
  const sb = world.indexOf("towns.find(t => t.kind === 'signal')")
  check('блок геометрии вышки строится', sb >= 0)
  const block = world.slice(sb, sb + 17000) // v67: окно расширено — анкер троса «ФАКЕЛ» (2.7 КБ) в блоке
  check('вышка: 4 наклонных бревна-ноги + коллайдеры', /const bx = CX \+ lx \* 1\.0, bz = CZ \+ lz \* 1\.30/.test(block) && /kind: 'cylinder', cx: \(bx \+ tx\) \/ 2/.test(block))
  check('вышка: два марша по 29 ступеней', /addStairs\(CX - 9\.05, CZ \+ 4\.3, gy, 29, 'e'\)/.test(block) && /addStairs\(CX \+ 5\.75, CZ - 2\.0, gy \+ H1, 29, 'w'\)/.test(block))
  check('кабина: пол + парапет с проёмом под верхнюю ступень', /mkPar\(CX - 8\.5, CZ - 0\.85, 1\.4, true, 0\.45\)/.test(block))
  check('кабина: шатровая крыша + красный фонарь-ориентир', /new THREE\.ConeGeometry\(3\.6, 1\.9, 4\)/.test(block) && /SphereGeometry\(0\.14, 10, 8\), redM\)/.test(block))
  check('вышка: костёр дозорного + флагшток с вымпелом', /DodecahedronGeometry\(0\.22/.test(block) && /1\.35, -0\.27, 0/.test(block))
  check('лут: 2 mid + ФИРМЕННЫЕ сигнальные НАВЕРХУ + 2 common', /forceId: 'flare', forceKind: 'ammo'/.test(block) && /y: gy \+ HC \+ 0\.86/.test(block))
  check('щит «ВЫШКА «ФАКЕЛ» · ПОЖАРНЫЙ ДОЗОР» у марша', /ВЫШКА «ФАКЕЛ» · ПОЖАРНЫЙ ДОЗОР/.test(block))
}

// ============================================================
// 3. ПОЛИГОН «ЗАРНИЦА» у парка
// ============================================================
{
  const pi = world.indexOf("gc.fillText('ПОЛИГОН «ЗАРНИЦА»'")
  check('щит ПОЛИГОН «ЗАРНИЦА» в парке', pi >= 0)
  const pbStart = world.indexOf('const PGX = 133')
  const pblock = world.slice(pbStart - 300, pbStart + 5800)
  check('полигон: 3 мешочные позиции × 2 ряда', /for \(const off of \[-5, 0, 5\]\) \{/.test(pblock) && /const bags = row === 0 \? 3 : 2/.test(pblock))
  check('полигон: бруствер-коллайдер под мешками', /colliders\.push\(\{ kind: 'box', cx: bx, cz: bz \+ 0\.25, y0: gyP, y1: gyP \+ 0\.58/.test(pblock))
  check('полигон: мишени 22 м с кольцами на канвасе', /tz = PGZ \+ 22/.test(pblock) && /СИГНАЛЬНЫЕ УЧЕНИЯ/.test(pblock))
  check('полигон: флагшток + цинки', /PGX \+ 12\.5, mz = PGZ - 0\.5/.test(pblock) && /0\.9, 0\.5, 0\.55/.test(pblock))
  check('полигон: фирменная пачка сигнальных на цинке', /guaranteed: true, forceId: 'flare', forceKind: 'ammo' \}\)/.test(pblock), 'guaranteed flare на цинке полигона')
  check('трава не прорастает сквозь реквизит полигона', /x > 124 && x < 148 && z > 459 && z < 492/.test(world))
}

// ============================================================
// 4. МИНИКАРТА + ИНВАРИАНТЫ
// ============================================================
{
  check('миникарта: пиктограмма-башенка с алой искрой', /g\.strokeText\('ФАКЕЛ', px, py \+ 5\)/.test(world) && /arc\(px, py - 5\.9, 1\.3/.test(world))
  check('миникарта: signal в SKIP_NAMES (без дубля-подписи; v63: +camp)', new RegExp("'island', 'signal'").test(world))
  // изоляция флаттенов: до Аэродрома (flat 150) 164 м ≥ 150, до Дубки 209 ≥ 168
  const aer = { x: 560, z: -80, flat: 150 }
  const dub = { x: 430, z: -430, flat: 130 }
  const d1 = Math.hypot(505 - aer.x, -235 - aer.z)
  const d2 = Math.hypot(505 - dub.x, -235 - dub.z)
  check(`изоляция flat: Аэродром ${Math.round(d1)} ≥ 150`, d1 >= 150)
  check(`изоляция flat: Дубки ${Math.round(d2)} ≥ 168`, d2 >= 130 + 38)
  // v57 «десант в море» сохранён: nearestDryLand при выбросе
  check('v57 суши при выбросе сохранена (nearestDryLand)', /const dry = this\.nearestDryLand\(exit\.x, exit\.z\)/.test(bots))
  check('лут-менеджер: forceKind ammo ветка жива (v61)', /if \(s\.forceKind === 'ammo'\) \{/.test(fs.readFileSync('src/lib/game/loot.ts', 'utf8')))
}

console.log(`\n=== test_v62: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
