// ============================================================
// v75 «ДЕРЕВО + СВОБОДНЫЙ МИР»: юнит-тесты.
// Headless (bun/tsx), БЕЗ DOM — canvas-текстуры проверяются
// по исходнику (паттерн test_v74), материалы оружия — реально
// импортом (ветка typeof document === 'undefined').
//
// Проверяет:
//  A. ДЕРЕВО: makeGunWoodTexture — волокно вдоль U (ложе), сучки,
//     поры, кэш light/dark; НИКАКОГО bumpMap/roughnessMap
//  B. weapons3d: MAT.wood/woodDark — Standard c map (в браузере),
//     Node-фолбэк без карты; количество материалов не выросло
//  C. СВОБОДНЫЙ МИР: settings.mode, кнопка меню, конструктор
//     (боты 0, стены зоны скрыты, самолёта нет), гейты зоны/
//     checkMatchEnd, перехват endMatch -> возрождение, HUD
// ============================================================

import * as fs from 'fs'
import * as THREE from 'three'
import { buildWeaponModel } from '../src/lib/game/weapons3d'

const read = (p: string) => fs.readFileSync(p, 'utf8')
const tex = read('src/lib/game/textures.ts')
const w3d = read('src/lib/game/weapons3d.ts')
const game = read('src/lib/game/game.ts')
const hud = read('src/components/game/HUD.tsx')
const menu = read('src/components/game/MainMenu.tsx')
const shell = read('src/components/game/GameShell.tsx')
const store = read('src/store/gameStore.ts')

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) pass++; else fail++
  console.log(`${ok ? '✓' : '✗ FAIL'} ${name}${extra ? ' — ' + extra : ''}`)
  if (!ok && extra) console.log(`   ${extra}`)
}

// ============================================================
// A. ДЕРЕВО — текстура
// ============================================================
{
  // v76: slice теперь от «export function» — раньше срез начинался
  // с имени и «export function» в проверку не попадал (ложный FAIL)
  const fn = tex.slice(
    tex.indexOf('// v75 «ДЕРЕВО»'), tex.indexOf('makePlasterTexture'))

  check('A1 makeGunWoodTexture экспортируется с кэшем двух вариантов',
    /export function makeGunWoodTexture\(dark: boolean\)/.test(tex)
      && /gunWoodTexLight/.test(fn) && /gunWoodTexDark/.test(fn))

  check('A2 волокно ВДОЛЬ ОСИ U: безье из (0,y) в (256,·) — на боковых'
    + ' гранях боксов оружие лежит вдоль ложа',
    /moveTo\(0, y\)/.test(fn) && /bezierCurveTo\(64,/.test(fn)
      && /, 256, y \+/.test(fn))

  check('A3 сучки с кольцами (ellipse ×5 радиусов) и поры-чёрточки',
    /ellipse\(kx, ky, r \* 2\.4/.test(fn) && /поры/.test(fn))

  check('A4 тёплый множитель (не полный цвет): база rgb с R>G>B —'
    + ' сочетается с MAT.wood цветом, палитра оружия та же',
    /Math\.round\(base \* 0\.96\)/.test(fn) && /Math\.round\(base \* 0\.9\)/.test(fn))

  check('A5 НИКАКОГО bumpMap/roughnessMap/metalnessMap (урок v72)',
    !/bumpMap|roughnessMap|metalnessMap|normalMap/.test(fn))

  check('A6 анизотропия 8 + RepeatWrapping (через toTexture(cv, 8))',
    /toTexture\(cv, 8\)/.test(fn))
}

// ============================================================
// B. weapons3d — материалы дерева
// ============================================================
{
  check('B1 MAT.wood/MAT.woodDark — ленивые геттеры (модуль импортируется'
    + ' в Node-тестах оружия без DOM)',
    /get wood\(\) \{ return _woodM \?\?= mkWoodMat\(false\) \}/.test(w3d)
      && /get woodDark\(\) \{ return _woodDarkM \?\?= mkWoodMat\(true\) \}/.test(w3d))

  check('B2 mkWoodMat: в браузере map из makeGunWoodTexture, в Node — цвет',
    /typeof document === 'undefined'/.test(w3d)
      && /map: makeGunWoodTexture\(dark\)/.test(w3d))

  const stdCount = (w3d.match(/new THREE\.MeshStandardMaterial/g) ?? []).length
  check('B3 материалов Standard не прибавилось сверх минимума (M() + 2 дерева = 3 конструктора)',
    stdCount === 3, `найдено ${stdCount}`)

  // реальный импорт: Node-ветка — материал без карты, геометрия жива
  const akm = buildWeaponModel('akm')
  const meshes: THREE.Mesh[] = []
  akm.traverse(o => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh) })
  check('B4 buildWeaponModel(\'akm\') в Node жив (мердж не падает без DOM)',
    meshes.length > 0, `мешей: ${meshes.length}`)

  // v76: mergeWeaponMeshes вешает на слитый меш МАССИВ материалов —
  // разворачиваем массивы (раньше фильтр их выкидывал: ложный FAIL)
  const flatMats = meshes.flatMap(m =>
    Array.isArray(m.material) ? m.material : [m.material])
  const woodMats = new Set(flatMats.filter(m =>
    m instanceof THREE.MeshStandardMaterial && (m.color.getHex() === 0x7a4a26 || m.color.getHex() === 0x5c3a1e)))
  check('B5 у АКМ есть деревянные части (материалы 0x7a4a26/0x5c3a1e)',
    woodMats.size >= 1, `вариантов: ${woodMats.size}`)
  check('B6 в Node деревянные материалы БЕЗ карты (фолбэк),карта только в браузере',
    [...woodMats].every(m => !(m as THREE.MeshStandardMaterial).map))

  const woodUses = (w3d.match(/MAT\.wood(Dark)?[,)]/g) ?? []).length
  check('B7 дерево по-прежнему массово используется (≥20 деталей)',
    woodUses >= 20, `упоминаний: ${woodUses}`)
}

// ============================================================
// C. СВОБОДНЫЙ МИР — статические проверки контракта
// ============================================================
{
  check('C1 GameSettings.mode?: \'br\' | \'free\' (опционально — старые'
    + ' сохранения настроек совместимы)',
    /mode\?: 'br' \| 'free'/.test(game))

  check('C2 стор: mode: \'br\' по умолчанию',
    /mode: 'br',/.test(store))

  check('C3 меню: кнопка ▲ СВОБОДНЫЙ МИР зовёт onStart(\'free\'),'
    + ' большая — onStart() (без event-утечки в mode)',
    /onClick=\{\(\) => onStart\('free'\)\}/.test(menu)
      && /onClick=\{\(\) => onStart\(\)\}/.test(menu)
      && /СВОБОДНЫЙ МИР: без зоны, ботов и самолёта/.test(menu))

  check('C4 GameShell.startMatch(mode) пишет режим в стор ДО смены экрана'
    + ' (v77: ВСЕГДА явно — mode ?? \'br\'; прилипание «free» после одного'
    + ' захода в свободный мир убивало классический БР)',
    /startMatch = useCallback\(\(mode\?: 'br' \| 'free'\)/.test(shell)
      && /useGameStore\.getState\(\)\.setSettings\(\{ mode: mode \?\? 'br' \}\)/.test(shell))

  check('C5 конструктор: freeMode = settings.mode === \'free\'',
    /this\.freeMode = settings\.mode === 'free'/.test(game))

  check('C6 боты: freeMode ? 0 : botCount',
    /this\.freeMode \? 0 : settings\.botCount/.test(game))

  check('C7 стены зоны скрыты в свободном мире',
    /this\.zone\.wallMesh\.visible = false/.test(game)
      && /this\.zone\.nextWallMesh\.visible = false/.test(game))

  check('C8 самолёта нет: ветка freeMode — phase=\'playing\','
    + ' planeJumped=true, pickFreeSpawn+applyFreeSpawn',
    /if \(this\.freeMode\) \{/.test(game)
      && /this\.phase = 'playing'/.test(game)
      && /this\.pickFreeSpawn\(\)/.test(game)
      && /this\.applyFreeSpawn\(false\)/.test(game))

  check('C9 зона не тикает: гейт !this.freeMode на zone.update',
    /this\.phase !== 'plane' && !this\.freeMode\) \{\s*\n\s*this\.zone\.update/.test(game))

  check('C10 победа не срабатывает мгновенно (0 ботов ≠ последний выживший)',
    /if \(!this\.freeMode && alive <= 1 && this\.player\.state !== 'dead'\)/.test(game))

  check('C11 гибель = возрождение: endMatch перехвачен, detachPlayerFromAll'
    + ' + applyFreeSpawn(true), снаряжение сохраняется (нет сброса inv)',
    /if \(this\.freeMode && !win\) \{/.test(game)
      && /this\.applyFreeSpawn\(true\)/.test(game)
      && !/respawn[\s\S]{0,400}inv\.slots = /.test(game))

  check('C12 возрождение восстанавливает HP/стамину/таймеры и чистит'
    + ' киллера/директы урона',
    /p\.hp = 100/.test(game) && /p\.stamina = 100/.test(game)
      && /p\.reloadTimer = 0/.test(game) && /this\.playerKiller = ''/.test(game)
      && /this\.damageDirs\.length = 0/.test(game))

  check('C13 спавн-поиск: суша (не вода), вне зданий, лицом к центру',
    /waterSurfaceAt\(x, z\) !== null/.test(game)
      && /Math\.hypot\(x - b\.cx, z - b\.cz\) < rr/.test(game)
      && /Math\.atan2\(t\.x - x, t\.z - z\)/.test(game))

  check('C14 HUD: zoneLabel = \'СВОБОДНЫЙ МИР\', поле freeMode,'
    + ' zoneRel = null (компас без ромба)',
    /zoneLabel: this\.freeMode \? 'СВОБОДНЫЙ МИР' : this\.zone\.label\(\)/.test(game)
      && /freeMode: this\.freeMode,/.test(game)
      && /this\.freeMode \? null : Math\.atan2\(/.test(game))

  check('C15 HUD.tsx: круги зоны на миникарте скрыты, счётчик «В ЖИВЫХ»'
    + ' заменён плашкой режима',
    /if \(!game\.freeMode\) \{/.test(hud)
      && /!hud\.freeMode && \(\s*\n\s*<div className="bg-black\/50 px-4 py-1 rounded border/.test(hud.replace(/' /g, "' "))
      && /СВОБОДНЫЙ МИР<\/span>/.test(hud) && /БЕЗ ЗОНЫ И БОТОВ/.test(hud))

  check('C16 компас принимает zoneRel: number | null',
    /zoneRel: number \| null; redRel: number \| null/.test(hud))
}

console.log(`\n=== ИТОГ: ${pass + fail > 0 ? '' : ''}${(pass + fail)} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
