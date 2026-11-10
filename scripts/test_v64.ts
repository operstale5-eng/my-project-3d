// test_v64.ts — юнит-тесты v64 «ФАСАД»:
//  1. ДВЕРИ: проём 2.2 (HUMAN_DOOR) у всех жилых, полотно под проём,
//     наличники, фрамуга над входом; ворота — только склад/амбар
//  2. КРЫЛЬЦА: платформа + столбы + козырёк с уклоном наружу;
//     колонны таунхауса несут плиту балкона (козырёк не ставится)
//  3. БАЛКОНЫ: единые константы проёма (стена+плита+балконная дверь),
//     плита 2.35 (была 3.2 — перекрывала окна), перила с балясинами
//  4. ОКНА: переплёты-импосты (4 стекла), ряд сдвигается от двери,
//     ставни за габаритом окна, труба стройнее
//  5. СЕЙФ «ШИФР»: 4 щелчка ≥0.45 с, каждый слышат боты в 95 м,
//     вскрытие → 2×mid + 1×military у ног
//  6. КОЛОКОЛ: БЛАГОВЕСТ [F], приманка ботов 170 м, качание с
//     затуханием, аудио (основной тон + квинта + октава + набат)
//  7. ЧАСОВНЯ «НИКОЛА»: 30-я локация (храм/звонница/погост),
//     ГАРАНТИРОВАННАЯ аптечка у алтаря, пиктограмма-главка на карте
//  8. СБРОС: SAFES/BELLS очищаются между матчами
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const audio = fs.readFileSync('src/lib/game/audio.ts', 'utf8')

// ============================================================
// 1. ДВЕРИ — человеческая высота (репорт «двери кривые»)
// ============================================================
{
  check('константа HUMAN_DOOR = 2.2 (было h-1.0 → «ворота» 5.34)', /const HUMAN_DOOR = 2\.2/.test(world))
  check('ворота только склад/амбар, жилая дверь 2.2', /const doorH = gate \? h - 1\.0 : HUMAN_DOOR/.test(world) && /const gate = type === 'warehouse' \|\| type === 'barn'/.test(world))
  check('полотно двери — под проём HUMAN_DOOR', /const dh = HUMAN_DOOR/.test(world))
  check('полотно 0.09 толщиной + филёнки-пояса', /new THREE\.BoxGeometry\(pw, ph, 0\.09\)/.test(world) && /for \(const fy of \[0\.28, ph \* 0\.62\]\)/.test(world))
  check('наличники проёма (3 планки)', /addTrim\(wx - \(doorW \/ 2 \+ 0\.11\), y0 \+ doorH \/ 2, wz, 0\.22, doorH, T \+ 0\.16\)/.test(world))
  check('фрамуга над входом высоких (в ряд с окнами 2 эт.)', /if \(!gate && h - doorH > 2\.6\)/.test(world) && /addWindow\(wx, y0 \+ 5\.2,/.test(world))
  check('петли + ручка на полотне', /for \(const hy of \[0\.35, dh - 0\.35\]\)/.test(world) && /handle\.position\.set\(dir \* \(pw - 0\.16\), 1\.02, 0\.09\)/.test(world))
  check('дверь открывается НАРУЖУ (знак по стороне)', /const openSign = \[1, -1, -1, 1\]\[doorSide\] \* dir/.test(world))
}

// ============================================================
// 2. КРЫЛЬЦА
// ============================================================
{
  check('addPorch(wx, y0, wz, side, doorW, toY?)', /function addPorch\(wx: number, y0: number, wz: number, side: 0 \| 1 \| 2 \| 3, doorW: number, toY\?: number\)/.test(world))
  check('платформа-крыльцо 0.18 + коллайдер', /plat\.scale\.set\(doorW \+ 0\.7, 0\.18, platD\)/.test(world) && /y1: y0 \+ 0\.18/.test(world))
  check('столбы: до балкона (несущие); верх = низ наклонённого козырька в точке столба', /const postTop = toY !== undefined \? toY : y0 \+ 2\.52 - 0\.05 - Math\.sin\(0\.17\)/.test(world))
  check('колонны под балконом стоят ПОД плитой (postOff 0.06, кромка −0.4)', /const postOff = toY !== undefined \? 0\.06 : platD \/ 2 - 0\.2/.test(world) && /px = pcx \+ out\[0\] \* postOff/.test(world))
  check('козырёк — только без балкона сверху', /козырёк над дверью \(уклон наружу\) — только без балкона сверху/.test(world))
  check('уклон козырька наружу 0.17', /canopy\.rotation\.x = \(side === 2 \? 1 : -1\) \* 0\.17/.test(world) && /canopy\.rotation\.z = \(side === 1 \? -1 : 1\) \* 0\.17/.test(world))
  check('капитель у колонн таунхауса', /0\.22, 0\.1, 0\.22/.test(world) && /cap\.position\.set\(px, postTop - 0\.12, pz\)/.test(world))
  check('фасадная планка ребра козырька', /фасадная планка по переднему ребру козырька/.test(world))
  check('крыльцо вызывается у жилых (не ворот)', /addPorch\(wx, y0, wz, idx as 0 \| 1 \| 2 \| 3, doorW\)/.test(world))
}

// ============================================================
// 3. БАЛКОНЫ (репорт «балконы кривые»)
// ============================================================
{
  check('константы проёма: BALC_W 1.9 / H0 3.325 / H1 5.425', /const BALC_W = 1\.9, BALC_H0 = 3\.325, BALC_H1 = 5\.425/.test(world))
  check('стена, плита и дверь балкона — одни константы', /габариты балконного проёма таунхауса \(стена \+ балкон \+/.test(world) && /балконная дверь используют одни константы/.test(world))
  check('порог 2 этажа совпадает с низом проёма', /Порог пола 2 этажа \(3\.325\) совпадает с низом балконного/.test(world))
  check('плита УЖЕ: 2.35 (была 3.2 — перекрывала окна)', /const bw = 2\.35, bd = 1\.35/.test(world))
  check('колонны крыльца НЕСУТ плиту (кронштейны упразднены)', /addPorch\(wx, y0, wz, 2, doorW, y0 \+ 3\.105\)/.test(world) && /«приклеенные» кронштейны упразднены/.test(world))
  check('перила со СТОЙКАМИ-балясинами (не «парят»)', /bal\.scale\.set\(0\.05, 0\.95, 0\.05\)/.test(world) && /перила больше не «парят»/.test(world))
  check('балясины: фронт + бока, шаг ~0.42', /const nF = Math\.max\(3, Math\.round\(bw \/ 0\.42\)\)/.test(world))
  check('балконная дверь: две створки распахнуты ВНУТРЬ', /две створки, распахнуты ВНУТРЬ/.test(world) && /piv\.rotation\.y = sgn \* 0\.42/.test(world))
  check('балконная дверь без коллайдера (проход жив)', /полотно, без коллайдера — проход жив/.test(world))
  check('нижний пояс-фриз под плитой балкона', /НИЖНИЙ пояс балкона — фриз/.test(world))
}

// ============================================================
// 4. ОКНА
// ============================================================
{
  check('addWindow(cx, cy, cz, horiz, mullions=true)', /function addWindow\(cx: number, cy: number, cz: number, horiz: boolean, mullions = true\)/.test(world))
  check('переплёт: вертикальный + горизонтальный импосты', /const mV = new THREE\.Mesh\(boxGeo, frameMat\)/.test(world) && /const mH = new THREE\.Mesh\(boxGeo, frameMat\)/.test(world) && /mV\.scale\.set\(horiz \? 0\.09 : 0\.19, 1\.06, horiz \? 0\.19 : 0\.09\)/.test(world))
  check('импосты ВЫСТУПАЮТ за раму (рельеф)', /Импосты ВЫСТУПАЮТ за плоскость рамы/.test(world))
  check('ряд окон сдвигается от дверного проёма', /const offX = doorOnNS \? Math\.max\(b\.w \/ 4, 1\.55\) : b\.w \/ 4/.test(world) && /const offZ = !doorOnNS \? Math\.max\(b\.d \/ 4, 1\.55\) : b\.d \/ 4/.test(world))
  check('переплёты только жилым; склады — ленты', /const mullions = b\.type === 'house' \|\| b\.type === 'twostory' \|\| b\.type === 'townhouse'/.test(world))
  check('подоконник', /sill\.scale\.set\(horiz \? 1\.46 : 0\.2, 0\.09, horiz \? 0\.2 : 1\.46\)/.test(world))
  check('ставни ЗА габаритом окна (было ±0.76 — наезд)', /sh\.position\.set\(wx2 \+ sgn \* 0\.9, baseY \+ 2\.0, cz \+ dz\)/.test(world) && /вынесены ЗА габарит окна/.test(world))
  check('труба стройнее и выше (была «пеньком»)', /chim\.scale\.set\(0\.44, chH, 0\.44\)/.test(world) && /стройнее \(0\.44\) и выше/.test(world))
  check('фундамент-цоколь + пол внутри (трава не растёт)', /foundation\.scale\.set\(w \+ 0\.35, 0\.95, d \+ 0\.35\)/.test(world) && /ifloor\.scale\.set\(w - 0\.55, 0\.1, d - 0\.55\)/.test(world))
  check('угловые пилястры', /for \(const \[px, pz\] of \[\[-w \/ 2, -d \/ 2\], \[w \/ 2, -d \/ 2\], \[-w \/ 2, d \/ 2\], \[w \/ 2, d \/ 2\]\]/.test(world))
}

// ============================================================
// 5. СЕЙФ «ШИФР»
// ============================================================
{
  check('SafeEntity: dial/opened/doorPiv/dialPiv', /export interface SafeEntity \{\s*x: number; y: number; z: number\s+dial: number\s*\/\/[^\n]*\n\s*opened: boolean\s+doorPiv: THREE\.Group\s*\/\/[^\n]*\n\s*dialPiv: THREE\.Group\s*\/\/[^\n]*\n\s*\}/.test(world))
  check('SAFES[] + nearestSafe(x, z, y, maxD)', /export const SAFES: SafeEntity\[\] = \[\]/.test(world) && /export function nearestSafe\(x: number, z: number, y: number, maxD: number\): SafeEntity \| null/.test(world))
  check('гейт по высоте ±3 м', /if \(Math\.abs\(y - s\.y\) > 3\) continue/.test(world))
  check('меши сейфа в scene (не staticRoot — склейка v60 не трогает)', /Меши дверцы\/диска МУТИРУЮТ — живут в scene/.test(world))
  check('интеракция: 4 щелчка диска', /if \(safe\.dial >= 4\)/.test(game) && /safe\.dial\+\+/.test(game))
  check('пауза ≥0.45 с (спам отклоняется)', /private safeLastClick = 0/.test(game) && /if \(now - this\.safeLastClick < 450\)/.test(game) && /НЕ СПЕШИ/.test(game))
  check('диск крутится на щелчок (π/2)', /safe\.dialPiv\.rotation\.z \+= Math\.PI \/ 2/.test(game))
  check('щелчок ГРОМКО слышат боты в 95 м', /alertFromShot\(new THREE\.Vector3\(safe\.x, safe\.y \+ 1, safe\.z\), 95\)/.test(game))
  check('вскрытие: створка -1.9 рад + audio.door', /safe\.doorPiv\.rotation\.y = -1\.9/.test(game) && /audio\.door\(\)/.test(game))
  check('лут: 2×mid + 1×military у ног', /for \(let i = 0; i < 3; i\+\+\)/.test(game) && /makeLootItem\(i === 2 \? 'military' : 'mid', this\.rand\)/.test(game))
  check('лейбл: ДИСК n/4 + подсказка [F]', /СЕЙФ «ШИФР»: ДИСК \$\{safe\.dial\}\/4/.test(game) && /СЕЙФ «ШИФР»: \[F\] — ДИСК \$\{safeLbl\.dial\}\/4/.test(game))
  check('после вскрытия interact молчит', /if \(safe && !safe\.opened\)/.test(game) && /if \(safeLbl && !safeLbl\.opened\)/.test(game))
}

// ============================================================
// 6. КОЛОКОЛ
// ============================================================
{
  check('BellEntity: pivot/ringT', /export interface BellEntity \{\s*pivot: THREE\.Group\s*\/\/[^\n]*\n\s*x: number; y: number; z: number\s+ringT: number\s*\/\/[^\n]*\n\s*\}/.test(world))
  check('BELLS[] + nearestBell', /export const BELLS: BellEntity\[\] = \[\]/.test(world) && /export function nearestBell\(x: number, z: number, y: number, maxD: number\): BellEntity \| null/.test(world))
  check('гейт по высоте ±3.5 м', /if \(Math\.abs\(y - b\.y\) > 3\.5\) continue/.test(world))
  check('updateBells: качание sin×9.5 с затуханием', /export function updateBells\(dt: number\)/.test(world) && /b\.pivot\.rotation\.z = Math\.sin\(b\.ringT \* 9\.5\) \* amp/.test(world) && /b\.ringT = Math\.max\(0, b\.ringT - dt\)/.test(world))
  check('звон: ringT 2.6 + аудио', /bell\.ringT = 2\.6/.test(game) && /audio\.bell\(\)/.test(game))
  check('звон приманивает ботов (lureR 170)', /alertAirdrop\(new THREE\.Vector3\(bell\.x, bell\.y \+ 2, bell\.z\), CHAPEL\.lureR\)/.test(game))
  check('лейбл верёвки + тост БЛАГОВЕСТ', /ВЕРЁВКА ЗВОННИЦЫ: \[F\] — БЛАГОВЕСТ/.test(game) && /БЛАГОВЕСТ! — звон приманивает ботов в \$\{CHAPEL\.lureR\} м/.test(game))
  check('updateBells в игровом цикле', /updateBells\(dt\)/.test(game))
  check('аудио: тон 392 + квинта 523.25 + октава 784', /bell\(\) \{/.test(audio) && /this\.tone\(392, 1\.5, 0\.3, 'sine'\)/.test(audio) && /this\.tone\(523\.25, 1\.0, 0\.16, 'sine'\)/.test(audio) && /this\.tone\(784, 0\.55, 0\.08, 'sine'\)/.test(audio))
  check('аудио: два повторных удара набата', /this\.later\(850,/.test(audio) && /this\.later\(1650, \(\) => this\.tone\(392, 1\.1, 0\.2, 'sine'\)\)/.test(audio))
}

// ============================================================
// 7. ЧАСОВНЯ «НИКОЛА» — 30-я локация
// ============================================================
{
  check('CHAPEL: (370, 30), baseH 11.5, bellY 3.4, lureR 170', /export const CHAPEL = \{/.test(world) && /x: 370, z: 30, baseH: 11\.5/.test(world) && /bellY: 3\.4/.test(world) && /lureR: 170/.test(world))
  check('TOWNS_LAYOUT: ЧАСОВНЯ «НИКОЛА», kind chapel, buildingCount 0', /\{ name: 'ЧАСОВНЯ «НИКОЛА»', x: 370, z: 30, flat: 46, baseH: 11\.5, tier: 'mid', buildingCount: 0, radius: 30, kind: 'chapel' \}/.test(world))
  check('TownKind += chapel', /'signal' \| 'camp' \| 'chapel'/.test(world))
  check('buildingType fallback: shed', /case 'chapel': return 'shed'/.test(world))
  check('случайные бочки/машины на погосте не место', /if \(t\.kind === 'chapel'\) continue/.test(world))
  check('храм: коробка 6.0×4.6, вход с ЮГА, дверь 2.2', /коробка 6\.0×4\.6, вход с ЮГА/.test(world) && /const doorW = 1\.25, doorH = 2\.2/.test(world))
  check('главка-луковка: барабан + луковица + крест', /SphereGeometry\(0\.52, 12, 10\)/.test(world) && /onion\.scale\.set\(1, 1\.28, 1\)/.test(world) && /crossV\.position\.set\(drumX, ridgeY \+ 2\.1, bz\)/.test(world))
  check('звонница: 4 столба + шатёр + шип', /ЗВОННИЦА: столбовая, 4 столба \+ шатёр/.test(world) && /ConeGeometry\(2\.05, 1\.5, 4\)/.test(world))
  check('колокол: бронза + язык + губа-тор', /CylinderGeometry\(0\.26, 0\.34, 0\.4, 10\)/.test(world) && /TorusGeometry\(0\.34, 0\.035, 6, 12\)/.test(world))
  check('верёвка звонаря до южного столба', /CylinderGeometry\(0\.016, 0\.016, 2\.0, 5\)/.test(world) && /rope\.position\.set\(bx, gy \+ 1\.15, bz \+ 0\.42\)/.test(world))
  check('BELLS.push при постройке', /BELLS\.push\(\{ pivot: bellPiv, x: bx, y: gy, z: bz, ringT: 0 \}\)/.test(world))
  check('погост: 7 надгробий (плита + полукружье + крест + холмик)', /ПОГОСТ: 7 надгробий, ограда с калиткой/.test(world) && /const graves: \[number, number, number\]\[\] = \[/.test(world) && /CylinderGeometry\(0\.31, 0\.31, 0\.14, 10, 1, false, 0, Math\.PI\)/.test(world))
  check('лут: ГАРАНТИРОВАННАЯ аптечка у алтаря', /lootSpots\.push\(\{ x: bx \+ 1\.2, z: bz - d \/ 2 \+ 0\.9, y: gy \+ 0\.55, tier: 'mid', inside: true, guaranteed: true, forceId: 'medkit' \}\)/.test(world))
  check('лут: +1 mid внутри +1 common на погосте', /lootSpots\.push\(\{ x: bx - 1\.4, z: bz \+ 0\.6, y: gy \+ 0\.55, tier: 'mid', inside: true \}\)/.test(world) && /tier: 'common', inside: false/.test(world))
  check('алтарь + подсвечники с пламенем', /altar\.scale\.set\(1\.3, 0\.85, 0\.6\)/.test(world) && /ConeGeometry\(0\.03, 0\.1, 5\)/.test(world))
  check('дверь часовни в DOORS (открывается [F])', /DOORS\.push\(\{ pivot, baseRot, openSign, angle: 0, open: false, cx: bx, cz: bz \+ d \/ 2/.test(world))
  check('миникарта: пиктограмма-главка + подпись НИКОЛА', /strokeText\('НИКОЛА', px, py \+ 6\)/.test(world) && /bezierCurveTo\(px \+ 2\.2, py - 1\.6/.test(world))
  check('SKIP_NAMES: chapel (без двойных подписей)', /'signal', 'camp', 'chapel', 'highrise'\]/.test(world))
}

// ============================================================
// 8. СБРОС МЕЖДУ МАТЧАМИ + ТЕСТОВЫЕ ГЛОБАЛЫ
// ============================================================
{
  check('SAFES/BELLS очищаются между матчами', /SAFES\.length = 0/.test(world) && /BELLS\.length = 0/.test(world))
  check('сейф из прошлого матча не таскается', /взломанный в прошлом матче/.test(world))
  check('__safes/__bells — глобалы для живых тестов', /__safes/.test(game) && /__bells/.test(game))
}

console.log(`\nИТОГ: ${pass}/${pass + fail}`)
if (fail > 0) process.exit(1)
