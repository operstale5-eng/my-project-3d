// ============================================================
// test_v51.ts — юнит-тесты v51 «ИКАР» (21 багфикс + авиация):
//  1. КОНСТАНТЫ «ИКАРА»: стоянка НА полотне ВПП, ВНЕ чистой зоны
//     Ан-2, разбег до торца «36» достаточен для отрыва
//  2. ФИКСЫ ИСХОДНИКОВ (функционально подтверждены v51_live 19/19,
//     здесь — стражи регресса): молотов dy, броня бота в огне,
//     взрыв→техника (vehDmg/skipVeh), мина-гейт, РПГ shotsHit,
//     кламп pitch, unstuckT Math.max, exitBot защита, лечение вне
//     зоны, труп floorHeight, XZ-дистанции фауны/бабочек, качка
//     чайки, release() в audio, грибы в UI, wheel-гейт, лут-порог
//  3. КАРТА: ветровой конус в meteoAnim, гарантированный лут
//     аэродрома, щит «АЭРОКЛУБ»
// Запуск: bun scripts/test_v51.ts
// ============================================================
import { readFileSync } from 'fs'
import { TRIKE } from '../src/lib/game/ultralight'

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) { pass++; console.log(`✓ ${name}${extra ? ' — ' + extra : ''}`) }
  else { fail++; console.log(`✗ FAIL ${name}${extra ? ' — ' + extra : ''}`) }
}
const src = (p: string) => readFileSync(`src/${p}`, 'utf8')
const game = src('lib/game/game.ts')
const vehicles = src('lib/game/vehicles.ts')
const bots = src('lib/game/bots.ts')
const player = src('lib/game/player.ts')
const fauna = src('lib/game/fauna.ts')
const birds = src('lib/game/birds.ts')
const audio = src('lib/game/audio.ts')
const loot = src('lib/game/loot.ts')
const world = src('lib/game/world.ts')
const hud = src('components/game/HUD.tsx')
const inv = src('components/game/InventoryUI.tsx')
const shell = src('components/game/GameShell.tsx')
const ultralight = src('lib/game/ultralight.ts')

// ---- 1. КОНСТАНТЫ «ИКАРА» ----
{
  const onRunway = Math.abs(TRIKE.spawnX - 655) < 24 && Math.abs(TRIKE.spawnZ + 80) < 98
  check('СТОЯНКА: на полотне ВПП «БЕРЁЗА»', onRunway, `(${TRIKE.spawnX}, ${TRIKE.spawnZ})`)
  const inKeepOut = Math.abs(TRIKE.spawnX - 650) < 26 && Math.abs(TRIKE.spawnZ + 22) < 18
  check('СТОЯНКА: ВНЕ чистой зоны Ан-2 (разбег чист)', !inKeepOut, `|z+22|=${Math.abs(TRIKE.spawnZ + 22)} > 18`)
  const rollDist = 165 - Math.abs(TRIKE.spawnZ - (-80)) + 85 - 85 // до северного торца
  const need = (TRIKE.vRotate ** 2) / (2 * TRIKE.accel * 0.72) // средн. фактор тяги
  check('РАЗБЕГ: до торца «36» хватает на отрыв', rollDist > need, `${rollDist} м > ~${need.toFixed(0)} м`)
  check('ФИЗИКА: сваливание < отрыва < максимум', TRIKE.vStall < TRIKE.vRotate && TRIKE.vRotate < TRIKE.maxSpeed,
    `${TRIKE.vStall} < ${TRIKE.vRotate} < ${TRIKE.maxSpeed}`)
}

// ---- 2. ФИКСЫ v51 (стражи исходников) ----
{
  // A1/A3: молотов — вертикальный фильтр + броня бота
  check('МОЛОТОВ: dy-фильтр у игрока', /d < f\.r \+ 0\.4 && dy < 2\.2/.test(game))
  check('МОЛОТОВ: dy-фильтр у ботов', /d < f\.r \+ 0\.4 && dy < 2\.2\)/.test(game))
  check('МОЛОТОВ: бот за рулём ×0.35 (bv)', /const bv = b\.drivingVehicle \? 0\.35 : 1/.test(game))
  // B4: взрыв бьёт технику
  check('ВЗРЫВ: цикл по технике в explosion()', /for \(const v of this\.vehicles\.vehicles\) \{\n      if \(v\.destroyed \|\| v === opts\?\.skipVeh\) continue/.test(game))
  check('ВЗРЫВ: vehDmg мины 190 (без двойного с циклом detonateMine)', /vehDmg: MINE\.vehDamage/.test(game) && !/for \(const v of this\.vehicles\.vehicles\) \{\n      if \(v\.destroyed\) continue\n      const d = Math\.hypot\(v\.pos\.x - m\.pos\.x/.test(game))
  check('ВЗРЫВ: skipVeh у прямого попадания РПГ', /skipVeh: v /.test(game))
  // A6: РПГ shotsHit
  check('РПГ: shotsHit при прямом попадании', /if \(r\.fromPlayer\) this\.player\.stats\.shotsHit\+\+/.test(game))
  // A7: суицид РПГ/ИКАР — честные подписи
  check('КИЛЛ-ФИД: ветки РПГ-7 и ИКАР', /weaponLabel === 'РПГ-7' \? `\$\{this\.pn\(\)\} \(РПГ\)`/.test(game) && /weaponLabel === 'ИКАР'/.test(game))
  // A5: мина-гейт по факту машины
  check('МИНА: гейт vehicles.current() вместо driving', /!this\.vehicles\.current\(\) && !this\.player\.manning/.test(game))
  // A8: кламп pitch
  check('ОТДАЧА: pitch клампится сразу после сложения', /this\.pitch = Math\.max\(-1\.45, Math\.min\(1\.45, this\.pitch\)\)/.test(player))
  // B2: усики unstuck
  check('УСИКИ: unstuckT не уходит в минус', /v\.unstuckT = Math\.max\(0, v\.unstuckT - dt\)/.test(vehicles))
  // B1: exitBot защита
  check('ВЫСАДКА БОТА: кулдаун наезда + шаг 2.2 + резолвер', /v\.runHitCd = 1\.2/.test(vehicles) && /side\.x \* 2\.2/.test(vehicles) && /resolveCollisions\(bot\.pos, 0\.4, 1\.8, bot\.pos\.y\)/.test(vehicles))
  // B3: лечение вне зоны
  check('ЛЕЧЕНИЕ БОТА: только в круге и вне красной', /!this\.zone\.outside\(bot\.pos\.x, bot\.pos\.z\)/.test(bots) && /this\.zone\.redActive && this\.zone\.inRed\(bot\.pos\.x, bot\.pos\.z\)/.test(bots))
  // B6: труп на перекрытии
  check('ТРУП: floorHeight в анимации смерти', /const floorY = floorHeight\(bot\.pos\.x, bot\.pos\.z, bot\.pos\.y\)/.test(bots))
  // B5: кулдаун тарана фауны
  check('ТАРАН ФАУНЫ: hitCd + резолвер после толчка', /if \(a\.hitCd > 0\) continue/.test(game) && /a\.hitCd = 0\.9/.test(game) && /resolveCollisions\(a\.pos, 0\.4, 1\.0, a\.pos\.y\)/.test(game))
  check('ТАРАН ФАУНЫ: поле hitCd + декремент', /hitCd: number/.test(fauna) && /hitCd: 0,/.test(fauna) && /if \(a\.hitCd > 0\) a\.hitCd -= dt/.test(fauna))
  // B7: XZ-дистанции
  check('ФАУНА: выход из wander по XZ', /Math\.hypot\(a\.pos\.x - a\.target\.x, a\.pos\.z - a\.target\.z\) < 2/.test(fauna))
  check('БАБОЧКИ: перевыбор цели по XZ', /Math\.hypot\(bf\.pos\.x - bf\.target\.x, bf\.pos\.z - bf\.target\.z\) < 0\.5/.test(birds))
  // B8: качка чайки не затирается
  check('ЧАЙКИ: качку на воде не обнуляет else-ветка', /else if \(b\.state !== 'ground'\) \{/.test(birds))
  // C6: audio release
  const releases = (audio.match(/this\.release\(/g) || []).length
  const onendeds = (audio.match(/onended/g) || []).length
  check('АУДИО: release() ≥ 18 вызовов', releases >= 18, `${releases}`)
  check('АУДИО: onended-разрывы ≥ 14', onendeds >= 14, `${onendeds}`)
  // A2: грибы в UI
  check('ИНВЕНТАРЬ: гриб в HEAL_ORDER + хоткей Y', /'mushroom'\]/.test(inv) && /mushroom: 'Y'/.test(inv))
  check('HUD: чип «Y грибы»', /Y грибы/.test(hud))
  // A4/C1: фантомный спидометр
  check('HUD: спидометр гейтится по наличию машины', /!hud\.riding && !!hud\.vehicleName/.test(hud))
  // C3: wheel-гейт
  check('СКРОЛЛ: гейт паузы/итога в onWheel', /st\.inventoryOpen \|\| st\.mapOpen \|\| st\.paused/.test(shell) && /st\.result !== null && !st\.spectating/.test(shell))
  // C4: промпт мины/ПНВ
  check('ПРОМПТ: case мины в interactLabel', /case 'mine': label = 'Мина «ЛЕПЕСТОК»'/.test(game))
  // C5: подбор грибов на склоне
  check('ПОДБОР: мягкая вертикаль для грибов (2.4)', /dy > \(isShroom \? 2\.4 : 1\.2\)/.test(loot))
  // A9: envRT
  check('УТЕЧКА IBL: envRT хранится и диспозится', /this\.envRT = envRT/.test(game) && /this\.envRT\.dispose\(\)/.test(game))
}

// ---- 3. КАРТА ----
{
  check('КАРТА: ветровой конус в meteoAnim (живой)', /windsock: THREE\.Group/.test(world) && /meteoAnim\.windsock = windsock/.test(world))
  // v52: провис на hinge-группе у топа столба — только −sag (без −π/2)
  check('КАРТА: конус анимируется в game.ts', /ma\.windsockCone\.rotation\.z = -sag/.test(game))
  check('КАРТА: щит «АЭРОКЛУБ» на стоянке', /АЭРОКЛУБ/.test(world) && /МОТОДЕЛЬТАПЛАН «ИКАР»/.test(world))
  check('КАРТА: гарантированный лут аэродрома (energy + medkit)', /forceId: 'energy'/.test(world) && /forceId: 'medkit'/.test(world))
  check('КАРТА: разметка-уголки стоянки', /corner\(651\.5, -51, 1, 1\)/.test(world))
  check('СИСТЕМА: TrikeSystem в game.ts (полёт + панель + dispose)', /this\.trike\.update\(dt, this\.player\)/.test(game) && /this\.trike\.dispose\(\)/.test(game) && /trike: this\.trike\.riding/.test(game))
  check('СИСТЕМА: прыжок с парашютом из «ИКАРА»', /player\.setState\('freefall'\)/.test(ultralight))
}

console.log(`\n=== test_v51: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
