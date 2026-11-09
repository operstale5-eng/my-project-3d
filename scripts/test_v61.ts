// test_v61.ts — юнит-тесты v61 «ЗАРНИЦА» (сигнальный пистолет РСП +
// вызывной аирдроп) и v61 «ПУСК» (броня запуска: error boundary /
// WebGL context-lost / resize-guard / try-catch движка):
//  1. ОРУЖИЕ: деф, патроны 26,5 мм, лут-таблица military, цвет в луте
//  2. МОДЕЛЬ: buildFlare в реестре, длина, звук flareShot
//  3. ИГРОК: радиус слуха 140, масштаб 1.0, свой звук, ammo-record
//  4. МЕХАНИКА: баллистика звезды, маяк, квота 1 вызов, санитизация
//     точки, транспортник №2, ящик №2 (спуск/посадка/вскрытие/лут)
//  5. БРОНЯ ПУСКА: context-lost слушатели + флаг + пропуск рендера,
//     resize 0×0, try/catch создания движка + панель сбоя + RAF-guard,
//     error.tsx / global-error.tsx
//  6. UI: ромб №2 + маркеры ракет на миникарте, AMMO_ORDER + лейбл
//  7. МИР: forceKind-патроны, гарантированный спавн на вышке «ПРЫЖОК»
//  8. БЕЗ РЕГРЕССОВ: фазовый аирдроп/cargoPlane/pendingDrop не тронуты,
//     боты не получают «ЗАРНИЦУ» (weaponPool), dispose чистит v61-объекты
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const read = (p: string) => fs.readFileSync(p, 'utf8')
const cons = read('src/lib/game/constants.ts')
const w3d = read('src/lib/game/weapons3d.ts')
const aud = read('src/lib/game/audio.ts')
const player = read('src/lib/game/player.ts')
const game = read('src/lib/game/game.ts')
const world = read('src/lib/game/world.ts')
const loot = read('src/lib/game/loot.ts')
const bots = read('src/lib/game/bots.ts')
const shell = read('src/components/game/GameShell.tsx')
const hud = read('src/components/game/HUD.tsx')
const inv = read('src/components/game/InventoryUI.tsx')
const appErr = fs.existsSync('src/app/error.tsx') ? read('src/app/error.tsx') : ''
const appGlob = fs.existsSync('src/app/global-error.tsx') ? read('src/app/global-error.tsx') : ''

// ============================================================
// 1. ОРУЖИЕ «РСП «ЗАРНИЦА»»
// ============================================================
{
  check('типы: AmmoType/WeaponClass знают flare', /'bolt' \| 'flare'/.test(cons) && /'crossbow' \| 'flare'/.test(cons))
  check('деф оружия: урон 45, магазин 1, перезарядка 2,6 с', /flare: \{\s*\n\s*id: 'flare', name: 'РСП «ЗАРНИЦА»'/.test(cons) && /damage: 45, headMul: 1, rof: 2\.0, magSize: 1, reloadTime: 2\.6/.test(cons))
  check('деф оружия: не боевое, а тактическое (tier mid, зум 1.15)', /bulletSpeed: 68, adsZoom: 1\.15, spread: 0\.01, recoil: 0\.045, range: 40, tier: 'mid'/.test(cons))
  check('патроны: имя/цвет/пачка 26,5 мм', /'flare': 'Сигнальные патроны 26,5мм'/.test(cons) && /'flare': 0xff5a30/.test(cons) && /'flare': \[1, 2\]/.test(cons))
  check('лут-таблица military: оружие (вес 5) + патроны (вес 4)', /\{ kind: 'weapon', id: 'flare', weight: 5 \}/.test(cons) && /\{ kind: 'ammo', id: 'flare', weight: 4 \}/.test(cons))
  check('цвет в луте: фирменная алая рукоять', /flare: 0xb03418/.test(cons))
}

// ============================================================
// 2. МОДЕЛЬ + ЗВУК
// ============================================================
{
  check('модель: buildFlare существует и в реестре BUILDERS', /function buildFlare\(\): THREE\.Group/.test(w3d) && /flare: buildFlare/.test(w3d))
  check('модель: длина ствола в weaponLength', /case 'flare': return 0\.26/.test(w3d))
  check('звук: свой выстрел flareShot (хлопок + свист)', /flareShot\(\) \{/.test(aud) && game.includes('audio.flareShot()'))
}

// ============================================================
// 3. ИГРОК
// ============================================================
{
  check('слух ботов: 140 м (полкарты демаскирует)', /w\.cls === 'flare' \? 140/.test(player))
  check('инвентарь: ammo-record включает flare', /'bolt': 0, 'flare': 0/.test(player))
  check('viewmodel: масштаб 1.0 (компактный пистолет)', /w\.cls === 'flare' \? 1\.0/.test(player))
  check('звук: обычный gunshot НЕ играется для flare', /w\.cls !== 'launcher' && w\.cls !== 'flare'/.test(player))
  check('диспетчер onShot: ветка flare вызывает fireFlare', /if \(w\.cls === 'flare'\) \{\s*\n\s*this\.fireFlare\(origin, dir\)/.test(game) && /v61 «ЗАРНИЦА»: сигнальный пистолет — тоже не хитскан/.test(game))
}

// ============================================================
// 4. МЕХАНИКА РАКЕТЫ + ВЫЗЫВНОГО АИРДРОПА
// ============================================================
{
  check('FlareEntity: экспорт (HUD-миникарта рисует маяки)', /export interface FlareEntity/.test(game) && /mesh: THREE\.Group.*\n\s*light: THREE\.PointLight/.test(game))
  check('поля: flares (public), airdrop2, airdrop2box, квота', /flares: FlareEntity\[\] = \[\]/.test(game) && /private airdrop2: CargoFlyover61 \| null = null/.test(game) && /airdrop2box: Airdrop \| null = null/.test(game) && /private flareAirdropUsed = false/.test(game))
  check('fireFlare: звезда + PointLight + 68 м/с + жизнь 9 с', /private fireFlare\(origin: THREE\.Vector3, dir: THREE\.Vector3\)/.test(game) && /new THREE\.PointLight\(0xff7a40, 90, 150, 1\.8\)/.test(game) && /vel: dir\.clone\(\)\.multiplyScalar\(68\)/.test(game) && /life: 9, fromPlayer: true, burnT: -1, burnMax: 10/.test(game))
  check('баллистика: гравитация 9.8, поворот по vel', /fl\.vel\.y -= 9\.8 \* dt/.test(game))
  check('полёт: шлейф оранжево-белый + искры дрожат', /this\.spawnParticles\(prev\.clone\(\), 0xffd8a0, 1, 0\.35\)/.test(game) && /s\.scale\.setScalar\(0\.85 \+ Math\.random\(\) \* 0\.35\)/.test(game))
  check('маяк: горит burnMax 10 с, свет мерцает, столб дыма', /fl\.light\.intensity = 60 \+ 40 \* Math\.sin\(this\.matchTime \* 23\)/.test(game) && /столб дыма над маяком/.test(game))
  check('маяк: звезда встаёт стоймя (нос вверх, ×2.2 — видна днём)', /fl\.mesh\.rotation\.set\(-Math\.PI \/ 2, 0, 0\)/.test(game) && /fl\.mesh\.scale\.setScalar\(2\.2\)/.test(game))
  check('падение: рельеф/крыша → маяк + вызов снабжения', /const nextGroundY = terrainHeight\(next\.x, next\.z\)/.test(game) && /fl\.burnT = fl\.burnMax/.test(game) && /this\.triggerSupplyDrop\(hitP, fl\.fromPlayer\)/.test(game))
  check('вода: звезда гаснет, снабжение идёт на берег', /wsF !== null && next\.y < wsF \+ 0\.05/.test(game) && /this\.triggerSupplyDrop\(new THREE\.Vector3\(next\.x, wsF, next\.z\), fl\.fromPlayer\)/.test(game))
  check('сгорела в воздухе: сигнал всё равно срабатывает', /сгорела в воздухе высоко/.test(game) && /this\.triggerSupplyDrop\(fl\.mesh\.position\.clone\(\), fl\.fromPlayer\)/.test(game))
  check('каскад урона: ожог 45 бота при касании звезды', /this\.bots\.damageBot\(b, WEAPONS\.flare\.damage, false, this\.pn\(\), WEAPONS\.flare\.name\)/.test(game))
  check('квота: 1 вызов за матч + не после конца матча', /if \(this\.flareAirdropUsed \|\| this\.phase === 'over'\) return/.test(game) && /this\.flareAirdropUsed = true/.test(game))
  check('санитизация: вода/крутизна → шаги по 15 м к центру (≤90)', /for \(let s = 0; s < 90; s\+\+\)/.test(game) && /ax \+= \(cx - ax\) \/ dc \* 15/.test(game))
  check('борт №2: CargoFlyover + тост + бас транспортника', /this\.airdrop2 = \{ fly: new CargoFlyover\(this\.scene, ax, az, this\.rand\), spawned: false \}/.test(game) && /«ЗАРНИЦА»/.test(game) && /audio\.airdropCue\(\)/.test(game))
  check('борт №2: дроп на пролёте + страховка dt-скачка (dropTarget)', /\(res\.dropped \|\| res\.done\) && !this\.airdrop2\.spawned/.test(game) && /this\.airdrop2\.fly\.dropTarget\(\)/.test(game))
  check('ящик №2: посадка по floorHeight + приманка ботов 380 м', /this\.airdrop2box\.update\(dt, floorHeight\(this\.airdrop2box\.pos\.x/.test(game) && /this\.bots\.alertAirdrop\(this\.airdrop2box\.pos, 380\)/.test(game))
  check('вскрытие: тот же ритуал, отдельная метка F', /'ВЫЗЫВНОЙ ЯЩИК ОТКРЫТ'/.test(game) && /'ОТКРЫТЬ ВЫЗЫВНОЙ ЯЩИК'/.test(game))
  check('вскрытие: содержимое рассыпается, бокс убирается', /for \(const item of this\.airdrop2box\.contents\)/.test(game) && /this\.airdrop2box\.dispose\(this\.scene\)/.test(game))
  check('dispose: ракеты/борт/ящик/квота вычищаются', /while \(this\.flares\.length > 0\) this\.removeFlare\(0\)/.test(game) && /this\.airdrop2\?\.fly\.dispose\(this\.scene\)/.test(game) && /this\.airdrop2box\?\.dispose\(this\.scene\)/.test(game) && /this\.flareAirdropUsed = false/.test(game))
}

// ============================================================
// 5. БРОНЯ ПУСКА (багфиксы «игра не запускается»)
// ============================================================
{
  check('context-lost: слушатели вешаются на канвас', /canvas\.addEventListener\('webglcontextlost', this\.onCtxLost\)/.test(game) && /canvas\.addEventListener\('webglcontextrestored', this\.onCtxRestored\)/.test(game))
  check('context-lost: preventDefault + флаг public', /e\.preventDefault\(\) \/\/ по спецификации/.test(game) && /contextLost = false/.test(game))
  check('context-lost: восстановление пересчитывает размеры', /private onCtxRestored = \(\) => \{\s*\n\s*this\.contextLost = false\s*\n\s*\/\/ размеры\/аспект могли «протухнуть» за время потери — пересчёт\s*\n\s*this\.onResize\(\)/.test(game))
  check('рендер: без контекста кадры НЕ рисуются (RAF жив)', /if \(!this\.debugSkipRender && !this\.contextLost\) \{/.test(game))
  check('resize: окно 0×0/NaN игнорируется (aspect не ломается)', /if \(!Number\.isFinite\(w\) \|\| !Number\.isFinite\(h\) \|\| w <= 0 \|\| h <= 0\) return/.test(game) && /v61 «ПУСК»: окно 0×0/.test(game))
  check('запуск: try/catch вокруг new Game', /let game: Game \| null = null/.test(shell) && /} catch \(err\) \{\s*\n\s*console\.error\('\[СТАЛЬНОЙ РЕВЕРС\] не удалось создать движок:'/.test(shell))
  check('запуск: панель сбоя с повтором/меню', /СБОЙ ДВИЖКА/.test(shell) && /ПОВТОРИТЬ ЗАПУСК/.test(shell) && /setEngineError\(String\(\(err as Error\)\?\.message/.test(shell))
  check('RAF-guard: кадр падает — логируем и живём; лавина 120 → стоп', /try \{\s*\n\s*g\.update\(\)\s*\n\s*frameErrors = 0\s*\n\s*\} catch \(err\) \{/.test(shell) && /if \(\+\+frameErrors > 120\)/.test(shell))
  check('error boundary маршрута: src/app/error.tsx', /СБОЙ СТРАНИЦЫ/.test(appErr) && /ПЕРЕЗАПУСТИТЬ/.test(appErr) && appErr.includes("'use client'"))
  check('global-error: собственные html/body + полный reload', /КРИТИЧЕСКИЙ СБОЙ/.test(appGlob) && /<html lang="ru">/.test(appGlob) && /window\.location\.reload\(\)/.test(appGlob))
}

// ============================================================
// 6. UI: миникарта + инвентарь
// ============================================================
{
  check('миникарта: алый ромб вызывного ящика №2', /game\.airdrop2box && !game\.airdrop2box\.opened/.test(hud) && /'rgba\(255,90,48,0\.98\)'/.test(hud))
  check('миникарта: маркеры горящих ракет (пульс + хвост в полёте)', /game\.flares && game\.flares\.length > 0/.test(hud) && /const flying = fl\.burnT < 0/.test(hud))
  check('инвентарь: AMMO_ORDER включает flare', /'rocket', 'bolt', 'flare'/.test(inv))
  check('инвентарь: лейбл калибра «сигн.» + тактическая строка оружия', /w\.ammo === 'flare' \? 'сигн\.'/.test(inv) && /вызывает снабжение · 1 вызов за матч/.test(inv))
}

// ============================================================
// 7. МИР: гарантированный спавн на вышке «ПРЫЖОК»
// ============================================================
{
  check('LootSpot: forceKind для форса именно патронов', /forceKind\?: 'ammo'/.test(world) && /if \(s\.forceKind === 'ammo'\)/.test(loot))
  check('вышка «ПРЫЖОК»: оружие + пачка патронов на боевой площадке', /forceId: 'flare' \}\)/.test(world) && /forceId: 'flare', forceKind: 'ammo' \}\)/.test(world))
  check('вышка: споты на плато P2 (gy2 + H2)', /y: gy2 \+ H2 \+ 0\.12, tier: 'mid', inside: false, guaranteed: true, forceId: 'flare'/.test(world))
}

// ============================================================
// 8. БЕЗ РЕГРЕССОВ
// ============================================================
{
  check('фазовый аирдроп: cargoPlane/pendingDrop/Airdrop №1 не тронуты', /this\.cargoPlane = new CargoFlyover\(this\.scene, ax, az, this\.rand\)/.test(game) && /this\.pendingDrop = \{ x: ax, z: az \}/.test(game) && /this\.airdrop = new Airdrop\(this\.scene, x, z, terrainHeight\(x, z\), this\.rand, 240\)/.test(game))
  check('боты: «ЗАРНИЦА» не попадает в их пул оружия', !/flare/.test(bots.split('weaponPool')[1]?.split('\n').slice(0, 20).join('\n') ?? ''))
  check('инвентарь-строка «1 / N» для flare работает (ammo record)', /inv\.ammo\[w\.ammo \?\? '9mm'\]/.test(inv))
  check('dispose: слушатели context-lost снимаются (нет утечки)', /removeEventListener\('webglcontextlost', this\.onCtxLost\)/.test(game) && /removeEventListener\('webglcontextrestored', this\.onCtxRestored\)/.test(game))
}

console.log(`\n=== test_v61: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
