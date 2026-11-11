// test_v63.ts — юнит-тесты v63 «ФИЛИН»:
//  1. ДРОН «ФИЛИН»: класс DroneSystem (полёт/батарея/метки/радиус),
//     лут-интеграция (kind 'drone', военный тир, меш, промпт),
//     инвентарь игрока (drones/droneCharge/pickup)
//  2. ИНТЕГРАЦИЯ В ИГРУ: [V] запуск/отзыв, мышь оператора, FPV-камера,
//     гейты движения/огня/viewmodel, HUD-панель, смерть/dispose
//  3. КАРТА: ПИОНЕРЛАГЕРЬ «ВЁСНА» — 29-я локация (корпуса/столовая/
//     линейка/кострище/спортплощадка/качели/обелиск/щит), дорога Р-22,
//     ГАРАНТИРОВАННЫЙ дрон у вожатского стола, миникарта
//  4. ЦИФРЫ УРОНА: спрайты с канвас-кэшем, вызовы из путей попаданий
//  5. ИНВАРИАНТЫ: флаттен-изоляция от соседей, деревья чистятся
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const drone = fs.readFileSync('src/lib/game/drone.ts', 'utf8')
const player = fs.readFileSync('src/lib/game/player.ts', 'utf8')
const loot = fs.readFileSync('src/lib/game/loot.ts', 'utf8')
const constants = fs.readFileSync('src/lib/game/constants.ts', 'utf8')
const effects = fs.readFileSync('src/lib/game/effects.ts', 'utf8')
const hud = fs.readFileSync('src/components/game/HUD.tsx', 'utf8')
const shell = fs.readFileSync('src/components/game/GameShell.tsx', 'utf8')
const inv = fs.readFileSync('src/components/game/InventoryUI.tsx', 'utf8')

// ============================================================
// 1. ДРОН «ФИЛИН» — ядро (drone.ts)
// ============================================================
{
  check('класс DroneSystem существует', /export class DroneSystem/.test(drone))
  check('константы: батарея 75 с / скорость 14 / радиус 300 / метки 48 м·10 с', /batterySec: 75/.test(drone) && /maxSpeed: 14/.test(drone) && /maxRange: 300/.test(drone) && /markRadius: 48/.test(drone) && /markT: 10/.test(drone))
  check('запуск: launch от оператора (вперёд 1,6 м, +1,1 м)', /launch\(fromX: number, fromZ: number, yaw: number, charge: number\)/.test(drone) && /fromX \+ fx \* 1\.6/.test(drone))
  check('отзыв возвращает остаток батареи', /recall\(\): number/.test(drone) && /const rest = this\.active \? Math\.max\(0, this\.battery\)/.test(drone))
  check('полёт: WASD в плоскости по курсу + SPACE/SHIFT вертикаль', /keys\['KeyW'\]/.test(drone) && /keys\['Space'\]/.test(drone) && /keys\['ShiftLeft'\]/.test(drone))
  check('кламп скорости 14 м/с (экспоненциальное торможение)', /Math\.hypot\(this\.vel\.x, this\.vel\.z\)/.test(drone) && /DRONE\.maxSpeed \/ sp/.test(drone))
  check('радиосвязь: жёсткий кламп 300 м от оператора', /if \(rod > DRONE\.maxRange\) \{/.test(drone) && /const k = DRONE\.maxRange \/ rod/.test(drone))
  check('флаг потери радиосвязи (HUD)', /outOfRange = rod > DRONE\.maxRange \* 0\.97/.test(drone))
  check('пол/потолок: floorHeight видит крыши (посадка на них)', /floorHeight\(this\.pos\.x, this\.pos\.z, this\.pos\.y\)/.test(drone) && /g \+ DRONE\.maxY/.test(drone))
  check('батарея тает; 0 → despawn (борт потерян)', /this\.battery -= dt/.test(drone) && /if \(this\.battery <= 0\) \{/.test(drone))
  check('метки: старение + дедупликация (10 м, t>2)', /for \(const mk of this\.marks\) mk\.t -= dt/.test(drone) && /m\.t > 2 && Math\.hypot\(x - m\.x, z - m\.z\) < 10/.test(drone))
  check('сканер: опрос раз в 0,5 с', /scanDue\(\): boolean/.test(drone) && /this\.scanT = 0\.5/.test(drone))
  check('FPV-камера: чуть перед корпусом (винты в кадре)', /cameraPos\(out: THREE\.Vector3\)/.test(drone) && /0\.34,/.test(drone))
  check('мышь оператора: курс + наклон камеры', /onMouse\(dx: number, dy: number\)/.test(drone))
  check('меш: 4 винта крутятся, LED мигает при разряде', /r\.rotation\.y \+= dt \* 95/.test(drone) && /this\.battery < 15/.test(drone))
  check('dispose освобождает геометрию', /m\.geometry\.dispose\(\)/.test(drone))
}

// ============================================================
// 2. ЛУТ-ИНТЕГРАЦИЯ
// ============================================================
{
  check('LootEntry kind += drone (constants)', /'attach' \| 'drone'/.test(constants))
  check('военный тир: дрон с весом 3', /\{ kind: 'drone', id: 'drone', weight: 3 \}/.test(constants))
  check('makeLootItem: борт в упаковке', /case 'drone': return \{ kind: 'drone', id: 'drone', amount: 1 \}/.test(loot))
  check('лейбл лута', /Дрон-разведчик «ФИЛИН»/.test(loot))
  check('цвет лута: тёмный авиапластик', /case 'drone': return 0x2a3a4a/.test(loot))
  check('меш лута: корпус/руки/диски-винты/LED', /item\.kind === 'drone'/.test(loot) && /CylinderGeometry\(0\.115, 0\.115, 0\.014/.test(loot))
  check('фирменный спавн: forceId drone', /s\.forceId === 'drone'/.test(loot))
}

// ============================================================
// 3. ИГРОК: инвентарь и подбор
// ============================================================
{
  check('inv.drones + inv.droneCharge', /drones: number\s+\/\/ v63 «ФИЛИН»/.test(player) && /droneCharge: number/.test(player))
  check('подбор: борт + полная батарея + подсказка [V]', /case 'drone': \{/.test(player) && /this\.inv\.droneCharge = DRONE\.batterySec/.test(player) && /\[V\]`/.test(player))
}

// ============================================================
// 4. ИНТЕГРАЦИЯ В ИГРУ (game.ts / GameShell.tsx / HUD.tsx)
// ============================================================
{
  check('импорт DroneSystem', /import \{ DroneSystem, DRONE \} from '\.\/drone'/.test(game))
  check('поле drone + конструктор', /drone: DroneSystem/.test(game) && /this\.drone = new DroneSystem\(this\.scene, settings\.quality !== 'low', audio\)/.test(game))
  check('toggleDrone(): запуск/отзыв с тостом', /toggleDrone\(\): string/.test(game) && /«ФИЛИН» ПРИЗЕМЛИЛСЯ/.test(game) && /«ФИЛИН» В ВОЗДУХЕ/.test(game))
  check('гейты запуска: не в машине/пулемёте/удочке/полёте', /this\.drezina\.riding \|\| this\.zipline\.riding \|\| this\.trike\.riding \|\| this\.fishing\.active/.test(game))
  check('droneMouse: мышь оператора', /droneMouse\(dx: number, dy: number\)/.test(game))
  check('update: полёт + сканер 48 м → addMark', /this\.drone\.update\(dt, this\.player\.keys, this\.player\.pos\.x, this\.player\.pos\.z\)/.test(game) && /DRONE\.markRadius\)/.test(game) && /this\.drone\.addMark\(b\.pos\.x, b\.pos\.z\)/.test(game))
  check('батарея села: борт списан + тост', /БАТАРЕЯ СЕЛА — БОРТ НЕ ВЕРНУЛСЯ/.test(game) && /this\.player\.inv\.drones--/.test(game))
  check('оператор не ходит (canMove гейт)', /this\.player\.update\(dt, \(this\.phase === 'playing' \|\| this\.phase === 'plane'\) && !this\.drone\.active\)/.test(game))
  check('оператор не стреляет (auto-fire гейт)', /this\.player\.firing && this\.phase === 'playing' && !this\.drone\.active/.test(game))
  check('FPV-камера в render', /d\.cameraPos\(this\.camera\.position\)/.test(game) && /this\.camera\.rotation\.set\(d\.pitch, d\.yaw, 0, 'YXZ'\)/.test(game))
  check('FOV: широкоугольная линза борта', /Math\.min\(this\.settings\.fov \+ 6, 86\)/.test(game))
  check('viewmodel скрыт за пультом', /&& !this\.player\.manning && !this\.fishing\.active && !this\.drone\.active/.test(game))
  check('HUDState: панель дрона + рюкзак', /drone: \{ battery: number; alt: number; dist: number; marks: number; out: boolean \} \| null/.test(game) && /droneHas: number/.test(game))
  check('hudState: значения панели', /drone: this\.drone\.active/.test(game) && /marks: this\.drone\.marks\.length/.test(game))
  check('промпт подбора: [V — запуск]', /case 'drone': label = 'Дрон «ФИЛИН» \[V — запуск\]'; break/.test(game))
  check('смерть игрока: борт приземляется', /this\.player\.inv\.droneCharge = this\.drone\.recall\(\)/.test(game))
  check('dispose: дрон освобождается', /this\.drone\.dispose\(\)/.test(game))
  // GameShell
  check('клавиша [V] — запуск/отзыв (тост 2,6 с)', /if \(e\.code === 'KeyV'\) \{/.test(shell) && /setTimeout\(\(\) => setPickupToast\(null\), 2600\)/.test(shell))
  check('мышь: FPV борта при активном дроне', /if \(g\.drone\?\.active\) g\.droneMouse\(e\.movementX, e\.movementY\)/.test(shell))
  check('ЛКМ: оператор без оружия', /if \(g\.drone\?\.active\) return/.test(shell))
  check('подсказка управления: + V — дрон', /V — дрон «ФИЛИН»/.test(shell))
  // HUD
  check('панель оператора: батарея-полоса/высота/дальность/метки', /hud\.drone && \(/.test(hud) && /КРАЙ РАДИОСВЯЗИ/.test(hud) && /дальность \{hud\.drone\.dist\} м · метки/.test(hud))
  check('FPV-рамка: уголки + ЗАПИСЬ', /ФИЛИН-1 · ЗАПИСЬ/.test(hud))
  check('миникарта: метки врагов (красные, тают) + пиктограмма борта', /for \(const mk of dr\.marks\)/.test(hud) && /mk\.t \/ 4/.test(hud) && /rgba\(140,220,255/.test(hud))
  check('круг сканера 48 м на большой карте', /48 \/ viewM \* size/.test(hud))
  // Инвентарь
  check('инвентарь: строка дрона с зарядом', /Дрон «ФИЛИН»/.test(inv) && /inv\.drones > 0 \? `\$\{inv\.drones\} · \$\{inv\.droneCharge\} с`/.test(inv))
}

// ============================================================
// 5. КАРТА: ПИОНЕРЛАГЕРЬ «ВЁСНА» (29-я локация)
// ============================================================
{
  check('TownKind += camp', /'signal' \| 'camp'/.test(world))
  check('TOWNS_LAYOUT: 29 записей, ВЁСНА (-330,-180, flat 95, baseH 22)', /ПИОНЕРЛАГЕРЬ «ВЁСНА»', x: -330, z: -180, flat: 95, baseH: 22, tier: 'mid', buildingCount: 0, radius: 58, kind: 'camp'/.test(world) && (world.match(/name: '/g) || []).length >= 29)
  check('дорога Р-22 от ЛУГОВОГО (индексы 28→7)', /\[28, 7\], \/\/ v63: Р-22/.test(world))
  check('ROUTE_NUMS += Р-22', /'Р-22'\]/.test(world))
  check('buildingCount 0 — корпуса вручную', /case 'camp': return 'shed' \/\/ v63 «ВЁСНА»/.test(world))
  check('случайные пропсы скипаются', /if \(t\.kind === 'camp'\) continue/.test(world))
  // реквизит
  check('3 корпуса (mkCabin ×3: таблички 1/2/3)', /mkCabin\(-30, -26, '1', 'mid'\)/.test(world) && /mkCabin\(-30, -8, '2', 'common'\)/.test(world) && /mkCabin\(-30, 10, '3', 'common'\)/.test(world))
  check('корпус: 3 стены addWall + двускатная крыша + крыльцо', /addWall\(bx - w \/ 2, gy \+ h \/ 2, bz, 0\.34, h, d, 0, logM\)/.test(world) && /porchRoof/.test(world))
  check('столовая: труба + веранда + вывеска', /СТОЛОВАЯ/.test(world) && /chimney/.test(world) && /vroof/.test(world))
  check('ГАРАНТИРОВАННЫЙ дрон у вожатского стола', /forceId: 'drone'/.test(world) && /wtable/.test(world))
  check('линейка: флагшток 8 м + флаг «ВЁСНА» + трибуна', /пионерлагерь/.test(world) && /podium/.test(world))
  check('кострище: кольцо камней + пеньки + поленница', /поленница/.test(world) && /stump/.test(world))
  check('спортплощадка: 2 пары ворот + разметка', /mkGoal\(gx - 11, gz, 0\)/.test(world) && /mkGoal\(gx \+ 11, gz, 0\)/.test(world))
  check('качели: А-стойки + перекладина + сиденья', /КАЧЕЛИ/.test(world) && /beam/.test(world))
  check('обелиск «Аллея героев» со звездой', /ОБЕЛИСК «Аллея героев»/.test(world) && /OctahedronGeometry/.test(world))
  check('щит у входа Р-22', /ПИОНЕРЛАГЕРЬ «ВЁСНА»', w2 \/ 2, 38\)/.test(world))
  check('миникарта: пиктограмма-костёр + подпись ВЁСНА', /g\.fillText\('ВЁСНА', px, py \+ 5\)/.test(world) && /пламя — остроконечный треугольник/.test(world))
  check('SKIP_NAMES += camp (без двойных подписей; v68: chapel → elevator; v71: +garages)', /'signal', 'camp', 'elevator', 'highrise', 'garages'\]/.test(world))
  // изоляция флаттена от соседей (новая площадка -330,-180)
  const LUG = [-180, -160], OBS = [-150, -420], PRI = [-430, -380], MET = [-265, -296], KAR = [-455, -75], CAMP = [-330, -180]
  const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1])
  check('изоляция: ЛУГОВОЕ 151 ≥ 80+58', d(CAMP, LUG) >= 138, Math.round(d(CAMP, LUG)) + ' м')
  check('изоляция: ОБСЕРВАТОРИЯ 300 ≥ 46+58', d(CAMP, OBS) >= 104, Math.round(d(CAMP, OBS)) + ' м')
  check('изоляция: ПРИМОРСК 224 ≥ 105+58', d(CAMP, PRI) >= 163, Math.round(d(CAMP, PRI)) + ' м')
  check('изоляция: МЕТЕО 133 ≥ 30+58 (пик «ВЕЕРА» цел)', d(CAMP, MET) >= 88, Math.round(d(CAMP, MET)) + ' м')
  check('изоляция: КАРЬЕР 163 ≥ 55+58', d(CAMP, KAR) >= 113, Math.round(d(CAMP, KAR)) + ' м')
  // деревья чистятся
  check('деревья: чистка onRoadOrTown radius 58+12 (camp в towns)', /onRoadOrTown\(x, z, 12\)/.test(world))
}

// ============================================================
// 6. ЦИФРЫ УРОНА
// ============================================================
{
  check('effects: spawnDmgNum (спрайт + канвас-кэш по значению)', /spawnDmgNum\(pos: THREE\.Vector3, dmg: number, killed: boolean, headshot: boolean\)/.test(effects) && /dmgTexCache\.get\(key\)/.test(effects))
  check('типы: белый / янтарный В ГОЛОВУ / алая ЛИКВИДАЦИЯ', /В ГОЛОВУ/.test(effects) && /ЛИКВИДАЦИЯ/.test(effects))
  check('всплытие: 0,85 с, вверх, фейд + лимит 28', /life: 0\.85/.test(effects) && /this\.dmgNums\.length > 28/.test(effects))
  check('update: движение/фейд/высветка масштаба', /n\.sprite\.position\.y \+= n\.vy \* dt/.test(effects))
  check('dispose: чистка спрайтов и кэша текстур', /this\.dmgTexCache\.forEach\(t => t\.dispose\(\)\)/.test(effects))
  check('вызов: hitscan игрока (по боту)', /this\.effects\.spawnDmgNum\(hitPoint, res\.actual, res\.killed, head\)/.test(game))
  check('вызов: ракета/взрыв', /spawnDmgNum\(new THREE\.Vector3\(b\.pos\.x, b\.pos\.y \+ 1\.4, b\.pos\.z\)/.test(game))
  check('вызов: болт арбалета', /spawnDmgNum\(hitP, res\.actual, res\.killed, head\)/.test(game))
}

console.log(`\n=== test_v63: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
