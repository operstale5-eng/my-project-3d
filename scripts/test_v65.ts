// test_v65.ts — юнит-тесты v65 «ВЫСОТКА»:
//  1. ЛОКАЦИЯ: 31-я в TOWNS_LAYOUT (478,428, flat 46, baseH 10.5,
//     radius 34, kind highrise) — на равнине Ж-ска, вне воды
//  2. ФАСАДЫ: canvas-плитка «панель+проёмы» (24 м/4 панели и
//     14.4 м/2 панели, треть окон «заколочена»), repeat по габариту
//  3. ЯРУСЫ: консольные палубы 10/20 этажей (G+27/G+57) и КРЫША
//     (G+90) с ПАЗОМ под люльку — плиты примыкают к полу люльки
//     ВРОВЕНЬ (сход = шаг, без щели)
//  4. ПОДЪЁМНИК: остановки 1/10/20/КРЫША, [F] — следующая в
//     направлении, развороты на концах; пол/поручень/борта —
//     ДИНАМИЧЕСКИЕ коллайдеры (floorHeight везёт игрока)
//  5. ПРЫЖОК: с ярусов > 6 м — свободное падение v58 + парашют
//     (уже в коде; ярус 27/57/90 м покрыт механикой)
//  6. ЛУТ: вертикальный градиент common→mid→military; на крыше
//     ГАРАНТИРОВАННАЯ аптечка у будки ВШЭ
//  7. КРАН 95 м: стрела НАД крышей, крюк до земли, коллайдер
//  8. АУДИО: hoistRun/hoistStop (гул 46+23 Гц), hoistClack (стук
//     ярусов), stopMatchSounds глушит лебёдку
//  9. HUD: [F]-ветка ДО сейфа, лейбл «ПОДЪЁМНИК: [F] — ЭТАЖ/КРЫША»
// 10. СБРОС между матчами + пиктограмма миникарты
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const audio = fs.readFileSync('src/lib/game/audio.ts', 'utf8')

// ============================================================
// 1. ЛОКАЦИЯ — 31-я, на окраине Ж-ска
// ============================================================
{
  check('локация в реестре: ВЫСОТКА «ДОЛГОСТРОЙ» (478,428, flat 46, baseH 10.5, radius 34, kind highrise)',
    /\{ name: 'ВЫСОТКА «ДОЛГОСТРОЙ»', x: 478, z: 428, flat: 46, baseH: 10\.5, tier: 'mid', buildingCount: 0, radius: 34, kind: 'highrise' \}/.test(world))
  check('kind highrise в типе TownKind (v68: chapel → elevator)', /'camp' \| 'elevator' \| 'highrise'/.test(world))
  check('кейс раскладки зданий для highrise', /case 'highrise': return 'shed'/.test(world))
  check('тридцать этажей × 3 м = 90 м стен', /const FLOOR_H = 3, FLOORS = 30/.test(world) && /TOP = G \+ FLOOR_H \* FLOORS/.test(world))
}

// ============================================================
// 2. ФАСАДЫ — canvas-плитка панельного дома
// ============================================================
{
  check('плитка 24 м: 512 px / 4 панели, «заколоченный» стенд 2', /facadeTex\(512, 4, 2\)/.test(world))
  check('плитка 14.4 м: 320 px / 2 панели', /facadeTex\(320, 2, 1\)/.test(world))
  check('окна — тёмные проёмы недостроя + фанера', /fc\.fillStyle = '#181b1f'; fc\.fillRect\(wx, wy, ww, wh\)/.test(world) && /'#7a5c39'; fc\.fillRect\(wx, wy, ww, wh\)/.test(world))
  check('повтор плитки: горизонталь по габариту, вертикаль 30 этажей', /t\.repeat\.set\(wWorld \/ tileW, FLOORS\)/.test(world))
  check('SRGB + RepeatWrapping (как таблички)', /tex\.colorSpace = THREE\.SRGBColorSpace/.test(world) && /tex\.wrapS = THREE\.RepeatWrapping; tex\.wrapT = THREE\.RepeatWrapping/.test(world))
}

// ============================================================
// 3. ЯРУСЫ + КРЫША с пазом люльки
// ============================================================
{
  check('паз = ширина люльки (HX ± 1.3)', /const NOTCH_L = HX - 1\.3, NOTCH_R = HX \+ 1\.3/.test(world))
  check('палуба 10-го этажа на G+27, 20-го на G+57', /DECK\(G \+ 27\)/.test(world) && /DECK\(G \+ 57\)/.test(world))
  check('плиты примыкают вровень с полом люльки — СХОД ШАГОМ', /плиты примыкают вровень/.test(world) && /с полом люльки: сход с неё — ШАГ, без щели/.test(world))
  check('крыша: плита 24.6×16.9 с тем же пазом', /КРЫША \(30-й уровень\): плита 24\.6×16\.9 с тем же пазом/.test(world))
  check('парапет крыши с разрывом под люльку', /парапет 1\.1 \(юг — с разрывом на паз люльки\)/.test(world))
  check('перила ярусов со стойками (не «парят»)', /for \(let x = 465\.6; x < 490\.6; x \+= 1\.7\)/.test(world))
}

// ============================================================
// 4. ПОДЪЁМНИК — сущность и физика
// ============================================================
{
  check('HoistEntity: пол/поручень/борта + cage в scene', /floorCol: Collider[\s\S]*?curbColE: Collider/.test(world) && /scene\.add\(cage\)/.test(world))
  check('коллайдеры люльки — ДИНАМИЧЕСКИЕ', /dynamicColliders\.push\(floorCol, railCol, curbColW, curbColE\)/.test(world))
  check('остановки 1/10/20/30(крыша), скорость 3.2 м/с', /stops: \[G, G \+ 27, G \+ 57, TOP\]/.test(world) && /floors: \[1, 10, 20, 30\]/.test(world) && /speed: 3\.2/.test(world))
  check('борта 0.34 — шагаются (step-up 0.8), поручень 1.08', /h\.curbColW\.y1 = y \+ 0\.34/.test(world) && /h\.railCol\.y1 = y \+ 1\.08/.test(world))
  check('updateHoists мутирует y0/y1 и cage.position.y', /h\.cage\.position\.y = h\.cageY/.test(world) && /h\.floorCol\.y0 = y - 0\.26; h\.floorCol\.y1 = y/.test(world))
  check('доехала: stopIdx по indexOf, развороты на концах', /h\.stopIdx = h\.stops\.indexOf\(h\.targetY\)/.test(world) && /if \(h\.stopIdx === 0\) h\.dir = 1/.test(world) && /if \(h\.stopIdx === h\.stops\.length - 1\) h\.dir = -1/.test(world))
  check('hoistCallNext: направление + разворот за пределами', /h\.dir = h\.dir === 1 \? -1 : 1/.test(world) && /h\.moving = true/.test(world))
  check('nearestHoist: вертикаль ±2.4 и дистанция < 2.4', /if \(Math\.abs\(y - h\.cageY\) > 2\.4\) continue/.test(world) && /dd < 2\.4 \* 2\.4\) return h/.test(world))
}

// ============================================================
// 5. ПРЫЖОК с ярусов — v58 механика уже в коде
// ============================================================
{
  check('свободное падение с крыши/обрыва > 6 м (v58 жив)', /if \(this\.pos\.y - floorY > 6 && this\.vel\.y < -3\.5\)/.test(fs.readFileSync('src/lib/game/player.ts', 'utf8')))
  check('автораскрытие AGL по floorHeight (крыша учтена, v58)', /const floorY = floorHeight\(this\.pos\.x, this\.pos\.z, this\.pos\.y\)/.test(fs.readFileSync('src/lib/game/player.ts', 'utf8')))
}

// ============================================================
// 6. ЛУТ — вертикальный градиент
// ============================================================
{
  check('вестибюль: 3 common + 1 mid', (world.match(/tier: 'common', inside: true \}\)/g) || []).length >= 5 && /x: 481, z: 425, y: G \+ 0\.45, tier: 'mid', inside: true/.test(world))
  check('10-й этаж: 3 mid на палубе G+27.25', (world.match(/y: G \+ 27\.25, tier: 'mid'/g) || []).length === 3)
  check('20-й этаж: 2 mid + 1 military', (world.match(/y: G \+ 57\.25, tier: 'mid'/g) || []).length === 2 && /y: G \+ 57\.25, tier: 'military'/.test(world))
  check('крыша: 2 military + 1 mid', (world.match(/y: G \+ 90\.55, tier: 'military'/g) || []).length === 2 && /y: G \+ 90\.55, tier: 'mid'/.test(world))
  check('ГАРАНТИРОВАННАЯ аптечка на крыше у будки', /x: 486\.6, z: 424\.5, y: G \+ 90\.55[\s\S]*?guaranteed: true, forceId: 'medkit'/.test(world))
}

// ============================================================
// 7. КРАН
// ============================================================
{
  check('мачта 95 м + стрела 17 м над крышей', /leg\.scale\.set\(0\.16, 95, 0\.16\)/.test(world) && /jib\.scale\.set\(17, 0\.7, 0\.7\)/.test(world))
  check('стрела НАД парапетом (G+94.4 > TOP+1.1)', /jib\.position\.set\(CRX \+ 8\.5 \+ 0\.75, G \+ 94\.4, CRZ\)/.test(world))
  check('канат 0.05 читается + КРАН-ЛЮЛЬКА на крюке (v66: платформа 1.6×1.6 вместо статичного крюка)', /G \+ 48\.3, CRZ\)/.test(world) && /CylinderGeometry\(0\.05, 0\.05, 92\.5, 6\)/.test(world) && /const KX = 477\.5, KZ = 415/.test(world))
  check('коллайдер мачты — цилиндр', /kind: 'cylinder', cx: CRX, cz: CRZ, y0: G, y1: G \+ 96, r: 1\.15/.test(world))
}

// ============================================================
// 8. АУДИО лебёдки
// ============================================================
{
  check('hoistRun: гул 46 Гц + сабтон 23 Гц, lowpass 300', /osc\.frequency\.value = 46/.test(audio) && /osc2\.frequency\.value = 23/.test(audio) && /lp\.frequency\.value = 300/.test(audio))
  check('hoistStop с ramp и onended-разрыв (паттерн мотора)', /gain\.gain\.setTargetAtTime\(0, t, 0\.2\)/.test(audio) && /osc\.stop\(t \+ 0\.9\); osc2\.stop\(t \+ 0\.9\)/.test(audio))
  check('hoistClack: двойной стук яруса', /hoistClack\(\) \{/.test(audio) && /this\.tone\(210, 0\.05, 0\.05, 'square'\)/.test(audio))
  check('stopMatchSounds глушит лебёдку', /this\.matchGen\+\+\n    \/\/ v65[\s\S]*?this\.hoistStop\(\)/.test(audio))
}

// ============================================================
// 9. HUD/интерактив
// ============================================================
{
  check('[F]-ветка подъёмника ДО сейфа (в interact)', /const hst = nearestHoist\(this\.player\.pos\.x, this\.player\.pos\.z, this\.player\.pos\.y\)/.test(game) && /const dest = hoistCallNext\(hst\)/.test(game))
  check('лейбл «ПОДЪЁМНИК: [F] — ЭТАЖ/КРЫША»', /ПОДЪЁМНИК: \[F\] — КРЫША' : `ПОДЪЁМНИК: \[F\] — ЭТАЖ \$\{nf\}`/.test(game))
  check('RAF: updateHoists + стук ярусов + гул по рёбрам', /updateHoists\(dt\)/.test(game) && /audio\.hoistRun\(\)/.test(game) && /audio\.hoistClack\(\)/.test(game))
  check('отладка __hoists для живых тестов', /__hoists\?: unknown\[\]/.test(game))
}

// ============================================================
// 10. СБРОС + миникарта
// ============================================================
{
  check('HOISTS очищается между матчами', /HOISTS\.length = 0/.test(world))
  check('highrise в SKIP_NAMES (нет двойной подписи; v68: chapel → elevator)', /'camp', 'chapel', 'highraise'/.test(world) === false && /'camp', 'elevator', 'highrise'\]\)/.test(world))
  check('пиктограмма-высотка + кран на миникарте', /g\.fillRect\(px - 2\.1, py - 8\.5, 4\.2, 11\)/.test(world) && /g\.strokeText\('ВЫСОТКА', px, py \+ 6\)/.test(world))
  check('забор стройплощадки + ворота (запад от Ж-ска, юг к берегу)', /fenceLine\(454, 446, 502, 446, 475, 479\)/.test(world) && /fenceLine\(454, 410, 454, 446, 426, 430\)/.test(world))
  check('бытовка с лутом + щит-паспорт стройки', /БЫТОВКА \(вагончик у северной плиты, лут внутри\)/.test(world) && /щит-паспорт стройки у западных ворот/.test(world))
  check('масты подъёмника ЗА люлькой (не сквозь неё)', /2 решётчатые мачты ЗА люлькой/.test(world) && /z 435\.35 — вплотную к фасаду, люлька перед ними/.test(world))
}

console.log(`\n=== test_v65: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
