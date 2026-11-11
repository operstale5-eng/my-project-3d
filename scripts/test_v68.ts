// test_v68.ts — юнит-тесты v68 «КОЛОС»: СНОС ЧАСОВНИ «НИКОЛА» +
// ЗЕРНОВОЙ ЭЛЕВАТОР на её месте (запрос «убери церковь и добавь
// вместо него что то»).
//  1. СНОС: часовня/колокол полностью зачищены (TOWNS_LAYOUT/типы/
//     BELLS/nearestBell/updateBells/__bells/audio.bell) — текстом
//     и живой математикой (ELEVATOR стоит ровно на месте храма)
//  2. КОНСТАНТЫ: ELEVATOR (370,30) — тот же флаттен 11.5;
//     CHAPEL-алиас = ELEVATOR (v64-совместимость тестов)
//  3. НОРИЯ: ELEVATOR_ANIM (лента/зерно/грохот), рычаг [F],
//     приманка ботов 120 м (слот колокола-«БЛАГОВЕСТ»), аудио
//  4. ГЕОМЕТРИЯ: башня 7×7×22.08, лестница-обход 68 ступеней,
//     3 силоса r2.2 h19.2, галерея-короб 19.44, мост-8 + лента,
//     весовая, жёлоб→зерно-горка, мешки/цин
//  5. ЛУТ: 9 спотов (2 military guaranteed на силосах, аптечка
//     гарантированно в весовой)
//  6. ЗИПЛАЙН L3 «МАГИСТРАЛЬ»: переадресован на ЭЛЕВАТОР (393 м,
//     клиренс ≥2 м по трассе, финиш на флаттене 11.5)
//  7. МИНИКАРТА: пиктограмма башня+силосы, подпись КОЛОС, SKIP_NAMES
//  8. СБРОС: ELEVATOR_ANIM.runT/grains не тянется в новый матч
import * as fs from 'fs'
import { ZIPLINES, terrainHeight, ELEVATOR, CHAPEL, TOWNS_LAYOUT, ELEVATOR_ANIM } from '../src/lib/game/world'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const audio = fs.readFileSync('src/lib/game/audio.ts', 'utf8')

// ============================================================
// 1. СНОС ЧАСОВНИ «НИКОЛА» (запрос «убери церковь»)
// ============================================================
{
  const chapelTown = TOWNS_LAYOUT.find(t => (t as { name: string }).name.includes('ЧАСОВНЯ') || (t as { kind: string }).kind === 'chapel')
  check('TOWNS_LAYOUT: часовни НЕТ (ни имени, ни kind chapel)', !chapelTown)
  const elevTown = TOWNS_LAYOUT.find(t => t.kind === 'elevator')
  check('TOWNS_LAYOUT: ЭЛЕВАТОР «КОЛОС» — 30-я локация', !!elevTown && (elevTown as { name: string }).name === 'ЭЛЕВАТОР «КОЛОС»' && elevTown.x === 370 && elevTown.z === 30, elevTown?.kind)
  check('колокольная система удалена из движка', /export const BELLS/.test(world) === false && /nearestBell\(/.test(world) === false && /updateBells\(/.test(world) === false && /BellEntity/.test(world) === false)
  check('__bells/аудио-колокол из game.ts удалены', /__bells/.test(game) === false && /audio\.bell\(\)/.test(game) === false)
  check('bell() из audio.ts удалён (мёртвый код)', /bell\(\) \{/.test(audio) === false)
  check('храм/звонница/погост/главка — следов в коде НЕТ', /ЗВОННИЦА: столбовая/.test(world) === false && /ПОГОСТ: 7 надгробий/.test(world) === false && /главка-луковка/.test(world) === false && /пиктограмма-главка/.test(world) === false)
  check('старые лут-споты часовни удалены (алтарь/погост)', /у алтаря/.test(world) === false && /на погосте/.test(world) === false)
  check('README-слот колокола занят норией (преемник ловушки)', /преемник колокола/.test(world) && /«НИКОЛА», v64: тот же слот шумовой ловушки/.test(world))
}

// ============================================================
// 2. КОНСТАНТЫ ЭЛЕВАТОРА — живая математика
// ============================================================
{
  check('ELEVATOR стоит ровно на месте храма: (370, 30)', ELEVATOR.x === 370 && ELEVATOR.z === 30, `(${ELEVATOR.x}, ${ELEVATOR.z})`)
  check('флаттен наследован: terrainHeight(370,30) = 11.5', Math.abs(terrainHeight(370, 30) - 11.5) < 0.35, `h=${terrainHeight(370, 30).toFixed(2)}`)
  check('CHAPEL-алиас = ELEVATOR (старые ссылки живы)', CHAPEL === ELEVATOR)
  check('ярусы: galleryY 22.08 / siloY 19.44 / grainY0 15.4', ELEVATOR.galleryY === 22.08 && ELEVATOR.siloY === 19.44 && ELEVATOR.grainY0 === 15.4 && ELEVATOR.grainDrop === 2.6)
  check('нория: lureR 120 + рычаг (−9.5, +11.2) в весовой', ELEVATOR.lureR === 120 && ELEVATOR.leverDx === -9.5 && ELEVATOR.leverDz === 11.2)
  check('изоляция: Радиостанция 146 м / Аэродром 219 м (без наездов)', (() => {
    const radio = TOWNS_LAYOUT.find(t => t.kind === 'radio'), air = TOWNS_LAYOUT.find(t => t.kind === 'airstrip')
    if (!radio || !air) return false
    return Math.hypot(radio.x - 370, radio.z - 30) >= 146 - 46 && Math.hypot(air.x - 370, air.z - 30) >= 219 - 46 - 55
  })())
}

// ============================================================
// 3. НОРИЯ — рычаг/грохот/зерно (слот колокола-«БЛАГОВЕСТ»)
// ============================================================
{
  check('ElevatorAnim + ELEVATOR_ANIM', /export interface ElevatorAnim \{[\s\S]*?beltTex: THREE\.Texture \| null[\s\S]*?grains: THREE\.Mesh\[\][\s\S]*?runT: number[\s\S]*?\}/.test(world) && /export const ELEVATOR_ANIM: ElevatorAnim = \{ beltTex: null, grains: \[\], runT: 0 \}/.test(world) && ELEVATOR_ANIM.runT === 0)
  check('nearestElevatorLever: гейт ±2.5 м + квадрат дистанции', /export function nearestElevatorLever\(x: number, z: number, y: number, maxD: number\): boolean/.test(world) && /if \(Math\.abs\(y - ly\) > 2\.5\) return false/.test(world))
  check('updateElevatorAnim: лента бежит (рунт-гейт 1/0.25), зерно падает', /export function updateElevatorAnim\(dt: number\)/.test(world) && /a\.beltTex\.offset\.x \+= dt \* 1\.35 \* \(a\.runT > 0 \? 1 : 0\.25\)/.test(world) && /g\.position\.y = ELEVATOR\.grainY0 - p \* ELEVATOR\.grainDrop/.test(world) && /g\.visible = false/.test(world))
  check('пуск [F]: runT = 4 + audio.elevatorRun + приманка ботов', /ELEVATOR_ANIM\.runT = 4/.test(game) && /audio\.elevatorRun\(\)/.test(game) && /alertAirdrop\(new THREE\.Vector3\(\s*ELEVATOR\.x \+ ELEVATOR\.leverDx,\s*ELEVATOR\.baseH \+ 1\.2,\s*ELEVATOR\.z \+ ELEVATOR\.leverDz,\s*\), ELEVATOR\.lureR\)/.test(game))
  check('тост ГРОХОТ НОРИИ + лейбл рычага', /ГРОХОТ НОРИИ! — приманивает ботов в \$\{ELEVATOR\.lureR\} м/.test(game) && /РЫЧАГ НОРИИ: \[F\] — ПУСК \(приманит ботов\)/.test(game))
  check('updateElevatorAnim в игровом цикле (золотой вызов)', /updateElevatorAnim\(dt\)/.test(game))
  check('аудио elevatorRun: 58+118 Гц, тремоло 6.5, лязг/выбег', /elevatorRun\(\) \{/.test(audio) && /osc\.frequency\.value = 58/.test(audio) && /osc2\.frequency\.value = 118/.test(audio) && /lfo\.frequency\.value = 6\.5/.test(audio) && /this\.tone\(190, 0\.06, 0\.08, 'square'\)/.test(audio) && /this\.later\(3900,/.test(audio))
  check('__noria — глобал живых тестов (runT/grains/lever/lureR/belt)', /__noria/.test(game))
}

// ============================================================
// 4. ГЕОМЕТРИЯ ЭЛЕВАТОРА (текстовые паттерны по блоку buildWorld)
// ============================================================
{
  check('башня: кирпичная 7×7×22.08 + фундамент-плита + 2 тона', /const W = 7, D = 7, H = 22\.08, T = 0\.35/.test(world) && /f\.scale\.set\(W \+ 1\.6, 0\.4, D \+ 1\.6\)/.test(world) && /brickM2/.test(world))
  check('арка входа с ЗАПАДА (dW 1.4 / dH 2.3) + порог-ступень', /const dW = 1\.4, dH = 2\.3/.test(world) && /запад — арка входа \(2 сегмента \+ перемычка \+ наличники\)/.test(world) && /порог-ступень снаружи/.test(world))
  check('окна-щели 3 ярусов + пояса-карнизы 7.4/14.7', /for \(const wy of \[5\.5, 11, 16\.5\]\)/.test(world) && /for \(const by of \[7\.4, 14\.7\]\)/.test(world))
  check('нория-стояк r0.55×21.1 + воронка-приёмник', /CylinderGeometry\(0\.55, 0\.55, 21\.1, 10\)/.test(world) && /ConeGeometry\(1\.15, 0\.9, 10\)/.test(world))
  check('лестница-обход: 16+16+16+20 = 68 ступеней 0.32 зигзагом', /addSteelStairs\(CX - 4\.65, CZ \+ 4\.35, gy, 16, 'e'\)/.test(world) && /addSteelStairs\(CX \+ 4\.35, CZ \+ 4\.65, gy \+ 5\.12, 16, 'n'\)/.test(world) && /addSteelStairs\(CX \+ 4\.65, CZ - 4\.35, gy \+ 10\.24, 16, 'w'\)/.test(world) && /addSteelStairs\(CX - 4\.35, CZ - 4\.65, gy \+ 15\.36, 20, 's'\)/.test(world))
  check('верхний марш ВНАХЛЁСТ на кромку плиты (21.76 ≈ 22.08)', /верх внахлёст/.test(world))
  check('стальные ступени: stair-коллайдеры + подкосы-диагонали', /colliders\.push\(\{ kind: 'box', cx: px, cz: pz, y0: y1 - 0\.32, y1, hx: ew \? 0\.25 : 0\.575, hz: ew \? 0\.575 : 0\.25, stair: true \}\)/.test(world) && /addBrace\(/.test(world))
  check('площадки-переходы 1.7×1.7 на углах + опоры', /const addLanding = \(dx: number, dz: number, topY: number\)/.test(world) && /plat\.scale\.set\(1\.7, 0\.2, 1\.7\)/.test(world))
  check('галерея башни: плита 9×9 + перила с проёмами (мост/приход)', /plat\.scale\.set\(9, 0\.4, 9\)/.test(world) && /mkRail\(0\.55, 4\.5, 7\.9, true\)/.test(world) && /запад — проём моста к силосам/.test(world))
  check('силосы: ряд из 3 (r2.2 h19.2) + хомуты + конус-крыша + люк', /const siloXs = \[-9, -13\.4, -17\.8\]/.test(world) && /CylinderGeometry\(2\.2, 2\.2, 19\.2, 16\)/.test(world) && /TorusGeometry\(2\.24, 0\.05, 6, 20\)/.test(world) && /ConeGeometry\(2\.3, 1\.1, 16\)/.test(world))
  check('надсилосная галерея-короб: пол 13.6×2.4 на 19.44 + окна', /floor\.scale\.set\(13\.6, 0\.24, 2\.4\)/.test(world) && /floor\.position\.set\(gcx, gy \+ 19\.2 \+ 0\.12, gcz\)/.test(world) && /стены-щиты с «окнами»/.test(world))
  check('мост: 8 ступеней + поручни + БЕГУЩАЯ ПОЛОСАТАЯ ЛЕНТА', /addSteelStairs\(CX - 7\.1, CZ - 1, gy \+ 19\.44, 8, 'e'\)/.test(world) && /beltTex\.repeat\.set\(4, 1\)/.test(world) && /ELEVATOR_ANIM\.beltTex = beltTex/.test(world))
  check('лента в scene (не staticRoot — bake не замораживает)', /\(mesh в scene, НЕ в staticRoot — bake замораживает матрицы\)/.test(world) && /scene\.add\(belt\)/.test(world))
  check('весовая: 4×3.2 + вход-проём + весы-платформа + стол/табурет', /const \[wx, wz\] = P\(-9\.5, 11\)/.test(world) && /scales\.scale\.set\(1\.5, 0\.12, 1\.5\)/.test(world) && /table\.scale\.set\(1\.2, 0\.08, 0\.6\)/.test(world))
  check('шкаф-пускатель + красный РЫЧАГ + табличка НОРИЯ [F]', /lever\.rotation\.x = 0\.7/.test(world) && /gc\.fillText\('НОРИЯ \[F\]', w2 \/ 2, h2 \/ 2\)/.test(world))
  check('щиток ВЕСОВАЯ над входом', /gc\.fillText\('ВЕСОВАЯ', w2 \/ 2, h2 \/ 2\)/.test(world))
  check('жёлоб: люк 6.2 → горка (наклон по YXZ) + опоры', /chute\.rotation\.order = 'YXZ'/.test(world) && /const glen = Math\.hypot\(gx1 - gx0, gz1 - gz0, gy1 - gy0\)/.test(world))
  check('зерно-горка: конус r2.4 + подсыпь + мешки ×6 + цин', /ConeGeometry\(2\.4, 1\.3, 14\)/.test(world) && /sack\.scale\.set\(0\.8, 0\.42, 0\.45\)/.test(world) && /binGrain\.scale\.set\(0\.82, 0\.08, 0\.52\)/.test(world))
  check('зерно-струя: 8 квадриков у жёлоба (ELEVATOR_ANIM.grains)', /const grainGeo = new THREE\.PlaneGeometry\(0\.16, 0\.16\)/.test(world) && /ELEVATOR_ANIM\.grains\.push\(g\)/.test(world))
  check('табличка-паспорт: ЭЛЕВАТОР «КОЛОС» ЗАГОТПУНКТ 8–20', /gc\.fillText\('ЭЛЕВАТОР «КОЛОС»', w \/ 2, 40\)/.test(world) && /ЗАГОТПУНКТ · ПРИЁМ ЗЕРНА 8–20/.test(world))
  check('погрузочная плита + мешки у арки', /погрузочная плита у арки \+ пара мешков у входа/.test(world))
  check('деревья чистит onRoadOrTown radius 46 + 12', /onRoadOrTown.*46 \+ 12/.test(world) || /Деревья чистит onRoadOrTown radius 46 \+ 12/.test(world))
  check('случайные пропсы внутрь элеватора не ставятся', /if \(t\.kind === 'elevator'\) continue/.test(world))
}

// ============================================================
// 5. ЛУТ-ГРАДИЕНТ (9 спотов: военные — на высоте)
// ============================================================
{
  check('галерея силосов: 2 military ГАРАНТИРОВАННО (дальний конец)', /lootSpots\.push\(\{ x: gcx - 5\.4, z: gcz - 0\.5, y: gy \+ 19\.74, tier: 'military', inside: false, guaranteed: true \}\)/.test(world) && /lootSpots\.push\(\{ x: gcx - 4\.2, z: gcz \+ 0\.5, y: gy \+ 19\.74, tier: 'military', inside: false, guaranteed: true \}\)/.test(world))
  check('галерея силосов: +1 mid', /lootSpots\.push\(\{ x: gcx \+ 1\.5, z: gcz, y: gy \+ 19\.74, tier: 'mid', inside: false \}\)/.test(world))
  check('галерея башни (22.08): 1 military + 1 mid', /lootSpots\.push\(\{ x: CX \+ 3\.4, z: CZ - 3\.4, y: platY \+ 0\.3, tier: 'military', inside: false \}\)/.test(world) && /lootSpots\.push\(\{ x: CX - 0\.9, z: CZ \+ 2\.6, y: platY \+ 0\.3, tier: 'mid', inside: false \}\)/.test(world))
  check('башня внутри: 1 mid + 1 common', /lootSpots\.push\(\{ x: CX \+ 1\.9, z: CZ \+ 1\.4, y: gy \+ 0\.7, tier: 'mid', inside: true \}\)/.test(world) && /lootSpots\.push\(\{ x: CX - 1\.9, z: CZ \+ 1\.6, y: gy \+ 0\.7, tier: 'common', inside: true \}\)/.test(world))
  check('весовая: mid на столе + ГАРАНТИРОВАННАЯ аптечка у шкафа', /lootSpots\.push\(\{ x: wx \+ 0\.9, z: wz \+ 0\.4, y: gy \+ 1\.05, tier: 'mid', inside: true \}\)/.test(world) && /lootSpots\.push\(\{ x: wx - 0\.6, z: wz - 0\.9, y: gy \+ 0\.5, tier: 'mid', inside: true, guaranteed: true, forceId: 'medkit' \}\)/.test(world))
  check('горка: 2 common (у мешков/цина)', /lootSpots\.push\(\{ x: hx - 2\.9, z: hz - 1\.4, y: gy \+ 0\.6, tier: 'common', inside: false \}\)/.test(world) && /lootSpots\.push\(\{ x: hx \+ 3\.6, z: hz \+ 0\.8, y: gy \+ 0\.75, tier: 'common', inside: false \}\)/.test(world))
}

// ============================================================
// 6. ЗИПЛАЙН L3 «МАГИСТРАЛЬ» — переадресован на ЭЛЕВАТОР
// ============================================================
{
  const L3 = ZIPLINES[2]
  check('L3 переадресован: to = ЭЛЕВАТОР «КОЛОС»', L3.to === 'ЭЛЕВАТОР «КОЛОС»', L3.to)
  const L = Math.hypot(L3.bx - L3.ax, L3.bz - L3.az)
  check('L3: длина 393 м (крыша ВЫСОТКИ → двор элеватора)', Math.abs(L - 393) <= 1, `${L.toFixed(1)} м`)
  // клиренс над рельефом по телу трассы t 0.02..0.95 (концы —
  // анкер над палубой и финишный брус у столбов: паттерн v67_probe)
  let minClr = Infinity, at = 0
  for (let s = 2; s <= 95; s++) {
    const t = s / 100
    const x = L3.ax + (L3.bx - L3.ax) * t, z = L3.az + (L3.bz - L3.az) * t
    const y = L3.ay + (L3.by - L3.ay) * t - L3.sag * Math.sin(Math.PI * t)
    const clr = y - terrainHeight(x, z)
    if (clr < minClr) { minClr = clr; at = t }
  }
  check('L3: клиренс троса ≥2 м по всей трассе', minClr >= 2, `min=${minClr.toFixed(2)} м при t=${at.toFixed(2)}`)
  const dFin = Math.hypot(L3.bx - 370, L3.bz - 30)
  check('L3: финиш у столбов ЮВ двора элеватора (12–22 м от центра)', dFin >= 12 && dFin <= 22, `${dFin.toFixed(1)} м`)
  check('L3: финиш на флаттене 11.5 (сухо, ровно)', Math.abs(terrainHeight(L3.bx, L3.bz) - 11.5) < 0.35, `h=${terrainHeight(L3.bx, L3.bz).toFixed(2)}`)
  check('столбы/щиты финиша — общий цикл (форич по ZIPLINES)', /for \(const li of ZIPLINES\)/.test(world) && /finishInfo\[li\.name\]/.test(world) && /'МАГИСТРАЛЬ': \['ВЫСОТКА «ДОЛГОСТРОЙ»'/.test(world))
  check('HUD-тост линии: имя + длина (v67-механизм нетронут)', /ТРОС «\$\{/.test(game) || /ПО ЛЕТУ/.test(game))
}

// ============================================================
// 7. МИНИКАРТА + ТИПЫ
// ============================================================
{
  check('пиктограмма: башня со штрихами + 3 силоса-кружка + мостик', /g\.strokeRect\(px - 1\.4, py - 8\.4, 2\.8, 6\.2\)/.test(world) && /ряд силосов — 3 кружка западнее/.test(world) && /мостик башня↔силосы — косой штрих/.test(world))
  check('подпись КОЛОС под точкой (обводка + залив)', /g\.strokeText\('КОЛОС', px, py \+ 6\)/.test(world) && /g\.fillText\('КОЛОС', px, py \+ 6\)/.test(world))
  check('TownKind: elevator в типе (chapel убран)', /'signal' \| 'camp' \| 'elevator' \| 'highrise'/.test(world) && /'chapel'/.test(world) === false)
  check('SKIP_NAMES += elevator (без двойных подписей; v71: +garages)', /'camp', 'elevator', 'highrise', 'garages'\]/.test(world))
  check('кейс раскладки: elevator → shed (buildingCount 0)', /case 'elevator': return 'shed'/.test(world))
}

// ============================================================
// 8. СБРОС МЕЖДУ МАТЧАМИ
// ============================================================
{
  check('ELEVATOR_ANIM.runT/grains сбрасываются (грохот не тянется)', /ELEVATOR_ANIM\.runT = 0/.test(world) && /ELEVATOR_ANIM\.grains\.length = 0/.test(world))
  check('beltTex пересоздаётся (диспоз старого при билде)', /if \(ELEVATOR_ANIM\.beltTex\) ELEVATOR_ANIM\.beltTex\.dispose\(\)/.test(world))
  check('SAFES/HOISTS сброс не тронут (регрессии)', /SAFES\.length = 0/.test(world) && /HOISTS\.length = 0/.test(world))
}

console.log(`\n=== test_v68: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
