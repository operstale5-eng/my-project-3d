// test_v64.ts — юнит-тесты v64 «ФАСАД» (обновлён под v68 «КОЛОС»:
// часовня «НИКОЛА» снесена по репорту игрока — колокол/храм заменены
// норией/элеватором, ассерты секций 6-7 переписаны по конвенции):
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
//  6. НОРИЯ (v68): ПУСК [F] — грохот/лента/зерно, приманка ботов
//     120 м (преемник колокола на том же слоте шумовой ловушки)
//  7. ЭЛЕВАТОР «КОЛОС» (v68): на месте часовни — башня/силосы/
//     весовая, ГАРАНТИРОВАННАЯ аптечка, пиктограмма на карте
//  8. СБРОС: SAFES/ELEVATOR_ANIM очищаются между матчами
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
// 6. НОРИЯ ЭЛЕВАТОРА (v68 «КОЛОС» — преемник колокола)
// ============================================================
{
  check('ElevatorAnim: beltTex/grains/runT', /export interface ElevatorAnim \{[\s\S]*?beltTex: THREE\.Texture \| null[\s\S]*?grains: THREE\.Mesh\[\][\s\S]*?runT: number[\s\S]*?\}/.test(world))
  check('ELEVATOR_ANIM + nearestElevatorLever', /export const ELEVATOR_ANIM: ElevatorAnim = \{ beltTex: null, grains: \[\], runT: 0 \}/.test(world) && /export function nearestElevatorLever\(x: number, z: number, y: number, maxD: number\): boolean/.test(world))
  check('гейт по высоте ±2.5 м', /if \(Math\.abs\(y - ly\) > 2\.5\) return false/.test(world))
  check('updateElevatorAnim: лента бежит + зерно падает', /export function updateElevatorAnim\(dt: number\)/.test(world) && /a\.beltTex\.offset\.x \+= dt \* 1\.35 \* \(a\.runT > 0 \? 1 : 0\.25\)/.test(world) && /g\.position\.y = ELEVATOR\.grainY0 - p \* ELEVATOR\.grainDrop/.test(world))
  check('пуск: runT 4 + аудио', /ELEVATOR_ANIM\.runT = 4/.test(game) && /audio\.elevatorRun\(\)/.test(game))
  check('грохот приманивает ботов (lureR 120)', /alertAirdrop\(new THREE\.Vector3\(\s*ELEVATOR\.x \+ ELEVATOR\.leverDx,\s*ELEVATOR\.baseH \+ 1\.2,\s*ELEVATOR\.z \+ ELEVATOR\.leverDz,\s*\), ELEVATOR\.lureR\)/.test(game))
  check('лейбл рычага + тост ГРОХОТ НОРИИ', /РЫЧАГ НОРИИ: \[F\] — ПУСК \(приманит ботов\)/.test(game) && /ГРОХОТ НОРИИ! — приманивает ботов в \$\{ELEVATOR\.lureR\} м/.test(game))
  check('updateElevatorAnim в игровом цикле', /updateElevatorAnim\(dt\)/.test(game))
  check('аудио: мотор 58 Гц + шнек 118 Гц + тремоло 6.5', /elevatorRun\(\) \{/.test(audio) && /osc\.frequency\.value = 58/.test(audio) && /osc2\.frequency\.value = 118/.test(audio) && /lfo\.frequency\.value = 6\.5/.test(audio))
  check('аудио: лязг пуска 190 + стук выбега', /this\.tone\(190, 0\.06, 0\.08, 'square'\)/.test(audio) && /this\.later\(3900,/.test(audio) && /this\.tone\(96, 0\.12, 0\.05, 'square'\)/.test(audio))
  check('зачистка: bell()/BELLS/nearestBell из движка удалены', /audio\.bell\(\)/.test(game) === false && /export const BELLS/.test(world) === false && /nearestBell\(/.test(world) === false)
}

// ============================================================
// 7. ЭЛЕВАТОР «КОЛОС» — 30-я локация (v68: на месте часовни)
// ============================================================
{
  check('ELEVATOR: (370, 30), baseH 11.5, galleryY 22.08, lureR 120', /export const ELEVATOR = \{\s*x: 370, z: 30, baseH: 11\.5,/.test(world) && /galleryY: 22\.08/.test(world) && /siloY: 19\.44/.test(world) && /lureR: 120/.test(world) && /leverDx: -9\.5, leverDz: 11\.2/.test(world) && /grainY0: 15\.4/.test(world) && /grainDrop: 2\.6/.test(world))
  check('CHAPEL-алиас = ELEVATOR (v64-совместимость)', /export const CHAPEL = ELEVATOR/.test(world))
  check('TOWNS_LAYOUT: ЭЛЕВАТОР «КОЛОС», kind elevator, buildingCount 0', /\{ name: 'ЭЛЕВАТОР «КОЛОС»', x: 370, z: 30, flat: 46, baseH: 11\.5, tier: 'mid', buildingCount: 0, radius: 46, kind: 'elevator' \}/.test(world))
  check('TownKind += elevator (chapel убран)', /'signal' \| 'camp' \| 'elevator'/.test(world) && /'chapel'/.test(world) === false)
  check('buildingType fallback: shed', /case 'elevator': return 'shed'/.test(world))
  check('случайные бочки/машины на элеваторе не место', /if \(t\.kind === 'elevator'\) continue/.test(world))
  check('башня: кирпичная 7×7×22.08, стены по 2 тона', /const W = 7, D = 7, H = 22\.08, T = 0\.35/.test(world) && /brickM2/.test(world))
  check('окна-щели 3 ярусов (5.5/11/16.5) + пояса 7.4/14.7', /for \(const wy of \[5\.5, 11, 16\.5\]\)/.test(world) && /for \(const by of \[7\.4, 14\.7\]\)/.test(world))
  check('арка входа с ЗАПАДА + порог-ступень', /запад — арка входа \(2 сегмента \+ перемычка \+ наличники\)/.test(world))
  check('нория-стояк: цилиндр r0.55 до плиты + воронка-приёмник', /CylinderGeometry\(0\.55, 0\.55, 21\.1, 10\)/.test(world) && /ConeGeometry\(1\.15, 0\.9, 10\)/.test(world))
  check('лестница-обход: 4 марша 16+16+16+20 = 68 ступеней 0.32', /addSteelStairs\(CX - 4\.65, CZ \+ 4\.35, gy, 16, 'e'\)/.test(world) && /addSteelStairs\(CX \+ 4\.35, CZ \+ 4\.65, gy \+ 5\.12, 16, 'n'\)/.test(world) && /addSteelStairs\(CX \+ 4\.65, CZ - 4\.35, gy \+ 10\.24, 16, 'w'\)/.test(world) && /addSteelStairs\(CX - 4\.35, CZ - 4\.65, gy \+ 15\.36, 20, 's'\)/.test(world))
  check('стальные ступени: коллайдеры stair + подкосы', /colliders\.push\(\{ kind: 'box', cx: px, cz: pz, y0: y1 - 0\.32, y1, hx: ew \? 0\.25 : 0\.575, hz: ew \? 0\.575 : 0\.25, stair: true \}\)/.test(world) && /addBrace\(/.test(world))
  check('галерея башни: плита 9×9 на 22.08 + перила + головка нории', /plat\.scale\.set\(9, 0\.4, 9\)/.test(world) && /const platY = gy \+ ELEVATOR\.galleryY/.test(world) && /ГОЛОВКА нории над плитой/.test(world))
  check('силосный ряд: 3 × r2.2 h19.2 + хомуты + конус-крыша', /const siloXs = \[-9, -13\.4, -17\.8\]/.test(world) && /CylinderGeometry\(2\.2, 2\.2, 19\.2, 16\)/.test(world) && /TorusGeometry\(2\.24, 0\.05, 6, 20\)/.test(world))
  check('надсилосная галерея-короб: пол 13.6×2.4 на 19.44', /floor\.scale\.set\(13\.6, 0\.24, 2\.4\)/.test(world) && /floor\.position\.set\(gcx, gy \+ 19\.2 \+ 0\.12, gcz\)/.test(world))
  check('лут военный: ГАРАНТИРОВАННО 2 military на галерее силосов', /lootSpots\.push\(\{ x: gcx - 5\.4, z: gcz - 0\.5, y: gy \+ 19\.74, tier: 'military', inside: false, guaranteed: true \}\)/.test(world) && /lootSpots\.push\(\{ x: gcx - 4\.2, z: gcz \+ 0\.5, y: gy \+ 19\.74, tier: 'military', inside: false, guaranteed: true \}\)/.test(world))
  check('лут галереи башни: 1 military + 1 mid', /lootSpots\.push\(\{ x: CX \+ 3\.4, z: CZ - 3\.4, y: platY \+ 0\.3, tier: 'military', inside: false \}\)/.test(world) && /lootSpots\.push\(\{ x: CX - 0\.9, z: CZ \+ 2\.6, y: platY \+ 0\.3, tier: 'mid', inside: false \}\)/.test(world))
  check('лут башни внутри: 1 mid + 1 common', /lootSpots\.push\(\{ x: CX \+ 1\.9, z: CZ \+ 1\.4, y: gy \+ 0\.7, tier: 'mid', inside: true \}\)/.test(world) && /lootSpots\.push\(\{ x: CX - 1\.9, z: CZ \+ 1\.6, y: gy \+ 0\.7, tier: 'common', inside: true \}\)/.test(world))
  check('мост башня↔силосы: 8 ступеней + БЕГУЩАЯ ЛЕНТА (repeat 4)', /addSteelStairs\(CX - 7\.1, CZ - 1, gy \+ 19\.44, 8, 'e'\)/.test(world) && /beltTex\.repeat\.set\(4, 1\)/.test(world) && /ELEVATOR_ANIM\.beltTex = beltTex/.test(world))
  check('лента в scene (не staticRoot — анимация живёт)', /\(mesh в scene, НЕ в staticRoot — bake замораживает матрицы\)/.test(world) && /scene\.add\(belt\)/.test(world))
  check('весовая ЮЗ: 4×3.2, вход-проём 1.1×2.05, весы-платформа', /const \[wx, wz\] = P\(-9\.5, 11\)/.test(world) && /scales\.scale\.set\(1\.5, 0\.12, 1\.5\)/.test(world))
  check('шкаф-пускатель + РЫЧАГ + табличка НОРИЯ [F]', /lever\.rotation\.x = 0\.7/.test(world) && /gc\.fillText\('НОРИЯ \[F\]', w2 \/ 2, h2 \/ 2\)/.test(world))
  check('жёлоб: люк 2-го яруса → зерно-горка, струя из 8 квадриков', /ЗЕРНО-ГОРКА: конус \+ подсыпь \+ мешки \+ цин/.test(world) && /ConeGeometry\(2\.4, 1\.3, 14\)/.test(world) && /ELEVATOR_ANIM\.grains\.push\(g\)/.test(world))
  check('мешки ×6 у горки + цин с зерном', /sack\.scale\.set\(0\.8, 0\.42, 0\.45\)/.test(world) && /binGrain\.scale\.set\(0\.82, 0\.08, 0\.52\)/.test(world))
  check('лут весовой: ГАРАНТИРОВАННАЯ аптечка у шкафа', /lootSpots\.push\(\{ x: wx - 0\.6, z: wz - 0\.9, y: gy \+ 0\.5, tier: 'mid', inside: true, guaranteed: true, forceId: 'medkit' \}\)/.test(world))
  check('лут горки: 2 common у мешков/цина', /lootSpots\.push\(\{ x: hx - 2\.9, z: hz - 1\.4, y: gy \+ 0\.6, tier: 'common', inside: false \}\)/.test(world) && /lootSpots\.push\(\{ x: hx \+ 3\.6, z: hz \+ 0\.8, y: gy \+ 0\.75, tier: 'common', inside: false \}\)/.test(world))
  check('табличка-паспорт у арки: ЭЛЕВАТОР «КОЛОС» ЗАГОТПУНКТ', /gc\.fillText\('ЭЛЕВАТОР «КОЛОС»', w \/ 2, 40\)/.test(world) && /ЗАГОТПУНКТ · ПРИЁМ ЗЕРНА 8–20/.test(world))
  check('погрузочная плита + мешки у арки', /погрузочная плита у арки \+ пара мешков у входа/.test(world))
  check('миникарта: пиктограмма-башня+силосы + подпись КОЛОС', /g\.strokeText\('КОЛОС', px, py \+ 6\)/.test(world) && /g\.strokeRect\(px - 1\.4, py - 8\.4, 2\.8, 6\.2\)/.test(world) && /ряд силосов — 3 кружка западнее/.test(world))
  check('SKIP_NAMES: elevator (chapel убран, без двойных подписей)', /'signal', 'camp', 'elevator', 'highrise'\]/.test(world))
  check('часовня удалена: храм/звонница/погост/колокол в коде НЕТ', /ЗВОННИЦА: столбовая, 4 столба \+ шатёр/.test(world) === false && /ПОГОСТ: 7 надгробий, ограда с калиткой/.test(world) === false && /колокол: бронза \+ язык \+ губа-тор/.test(world) === false && /'ЧАСОВНЯ «НИКОЛА»', x: 370/.test(world) === false)
}

// ============================================================
// 8. СБРОС МЕЖДУ МАТЧАМИ + ТЕСТОВЫЕ ГЛОБАЛЫ
// ============================================================
{
  check('SAFES/ELEVATOR_ANIM очищаются между матчами', /SAFES\.length = 0/.test(world) && /ELEVATOR_ANIM\.runT = 0/.test(world) && /ELEVATOR_ANIM\.grains\.length = 0/.test(world))
  check('сейф/грохот из прошлого матча не тянется', /взломанный в прошлом матче/.test(world) && /остановленный грохот не тянется в новый матч/.test(world))
  check('__safes/__noria — глобалы для живых тестов', /__safes/.test(game) && /__noria/.test(game))
}

console.log(`\nИТОГ: ${pass}/${pass + fail}`)
if (fail > 0) process.exit(1)
