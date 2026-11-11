// ============================================================
// test_v52.ts — юнит-тесты v52 «СТРЕЛА» (13 багфиксов + тросовый
// спуск):
//  1. ФИКСЫ УЛЬТРАЛЕГКОГО (критичные): отрыв при 90+ Гц, выброс
//     через палубу, катастрофа 85 в обеих ветках, потолок,
//     бес-пилотный краш, вечный каток
//  2. ЖИВЫЕ ПРИБОРЫ: конус/анемометр/флюгер в scene (не в
//     staticRoot), провис на hinge-группе
//  3. ПРОЧИЕ ФИКСЫ: фонарик-фантом, спринт за турелью, перевязка
//     vs турель, утечка снастей, отключение аудио-цепей, утки ТИРа
//     к стрелку, коллайдеры щита АЭРОКЛУБ, поплавок мимо катера
//  4. «СТРЕЛА»: константы трассы (клиренс по зонду, посадка вне
//     зданий/дорог), гейты физики, интеграция (interact/update/
//     HUD/dispose), панель HUD, миникарта
// Запуск: npx tsx scripts/test_v52.ts
// ============================================================
import { readFileSync } from 'fs'
import { ZIPLINE, METEO, TOWNS_LAYOUT, ROAD_LINKS, terrainHeight, generateTowns } from '../src/lib/game/world'
import { TRIKE } from '../src/lib/game/ultralight'

let pass = 0, fail = 0
function check(name: string, ok: boolean, extra = '') {
  if (ok) { pass++; console.log(`✓ ${name}${extra ? ' — ' + extra : ''}`) }
  else { fail++; console.log(`✗ FAIL ${name}${extra ? ' — ' + extra : ''}`) }
}
const src = (p: string) => readFileSync(`src/${p}`, 'utf8')
const game = src('lib/game/game.ts')
const world = src('lib/game/world.ts')
const ultralight = src('lib/game/ultralight.ts')
const ziplineSrc = src('lib/game/zipline.ts')
const playerSrc = src('lib/game/player.ts')
const fishingSrc = src('lib/game/fishing.ts')
const audioSrc = src('lib/game/audio.ts')
const tirSrc = src('lib/game/tir.ts')
const hudSrc = src('components/game/HUD.tsx')

// ---- 1. ФИКСЫ УЛЬТРАЛЕГКОГО ----
{
  // критично: отрыв при 90+ Гц
  check('ОТРЫВ 90+Гц: гейт vy≤0.01 в touchdown', /p\.y <= fy \+ 0\.02 && this\.vy <= 0\.01/.test(ultralight),
    'иначе «посадка» гасила vy в тон же кадра при dt≤11 мс')
  // выброс через палубу/плиту
  check('ВЫСАДКА: высота по groundYAt (плита ВПП/крыша)', /player\.pos\.set\(ex, this\.groundYAt\(ex, ez, this\.group\.position\.y\) \+ 0\.02, ez\)/.test(ultralight))
  check('КАТАСТРОФА: выброс по groundYAt + вода (v59: местное зеркало)', /Math\.max\(this\.groundYAt\(ex, ez, this\.group\.position\.y\), wsE \?\? 0\)/.test(ultralight))
  // катастрофа бьёт пилота в обеих ветках
  check('КАТАСТРОФА: onPilotHurt(TRIKE.crashDmg) до ветки воды', /if \(this\.riding && player\) \{\n      this\.hooks\.onPilotHurt\(TRIKE\.crashDmg, 'КАТАСТРОФА «ИКАРА»'\)/.test(ultralight))
  // потолок оседает вниз
  check('ПОТОЛОК: выше 260 м — отрицательный vyT', /vyT = Math\.min\(vyT, -\(this\.group\.position\.y - TRIKE\.ceil\) \* 0\.06\)/.test(ultralight))
  // бес-пилотный касается земли = краш (по спеке)
  check('БЕЗ ПИЛОТА: касание = crash (player===null)', /if \(player === null\) \{ this\.crash\(false, null, false\); return \}/.test(ultralight))
  // вечный каток — гашение скорости
  check('ВЕЧНЫЙ КАТОК: |v|≤1.2 после высадки гасится', /this\.speed = Math\.max\(0, this\.speed - 3\.5 \* dt\)/.test(ultralight))
}

// ---- 2. ЖИВЫЕ ПРИБОРЫ (МЁРТВЫЕ ПРИБОРЫ v49/v51) ----
{
  check('КОНУС: hinge-группа у топа столба (кольца — дети)', /const hinge = new THREE\.Group\(\)\n        hinge\.position\.set\(0\.3, 0, 0\)\n        hinge\.add\(sock\)/.test(world))
  check('КОНУС: в scene (не staticRoot — bake не съест)', /scene\.add\(windsock\)\n        meteoAnim\.windsock = windsock/.test(world))
  check('КОНУС: meteoAnim.windsockCone = hinge', /meteoAnim\.windsockCone = hinge/.test(world))
  check('АНЕМОМЕТР: в scene', /scene\.add\(g\)\n        meteoAnim\.anemometer = g/.test(world))
  check('ФЛЮГЕР: в scene', /scene\.add\(g\)\n        meteoAnim\.vane = g/.test(world))
  check('ПРОВИС: game.ts крутит hinge (только −sag)', /ma\.windsockCone\.rotation\.z = -sag/.test(game))
  // провис не отрывает рот от столба: конус центрируется на 1.3 (широкий конец у hinge 0.3)
  check('КОНУС: широкий конец у шарнира (1.3, не 1.6)', /sock\.position\.set\(1\.3, 0, 0\)/.test(world))
}

// ---- 3. ПРОЧИЕ ФИКСЫ ----
{
  check('ФОНАРЬ-ФАНТОМ: видимость ботов по факту луча', /flashVisMul\(nk0, flashOn\)/.test(game) && /const flashOn = this\.flashlight/.test(game))
  check('СПРИНТ ЗА ТУРЕЛЬЮ: p.sprinting = false в enterTurret', /p\.sprinting = false\n    p\.cancelActions\(\)/.test(game))
  check('ПЕРЕВЯЗКА vs ТУРЕЛЬ: healTimer глушит и турель', /if \(this\.manning\) \{\n      \/\/ v52 БАГФИКС[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n      if \(this\.healTimer > 0\) return false/.test(playerSrc))
  check('УТЕЧКА СНАСТЕЙ: dispose() диспоузит геометрию+материалы', /const free = \(o: THREE\.Object3D\) => \{/.test(fishingSrc) && /mm\?\.dispose\?\.\(\)/.test(fishingSrc))
  check('АУДИО: engineStart рвёт цепь по osc.onended', /osc\.onended = \(\) => \{ try \{ g\.disconnect\(\); lp\.disconnect\(\) \} catch/.test(audioSrc))
  check('АУДИО: enemyEngine рвёт gain/lp/pan (замыкание)', /const \{ osc, osc2, gain, pan, lp \} = this\.enemyEngineNodes/.test(audioSrc))
  check('ТИР: утки клювом к стрелку (rotation.y = 0)', /g\.rotation\.y = 0\n      const body = new THREE\.Mesh\(new THREE\.BoxGeometry\(0\.3, 0\.34, 0\.52\)/.test(tirSrc))
  check('ЩИТ АЭРОКЛУБ: столбы материальны (коллайдеры)', /colliders\.push\(\{ kind: 'cylinder', cx: ax \+ ox, cz: az, y0: ay, y1: ay \+ 1\.9, r: 0\.1 \}\)/.test(world))
  check('ПОПЛАВОК: точка Каменки доворачивается от катера', /yaw: -Math\.PI \/ 2 \+ 0\.5, pier: true/.test(world))
}

// ---- 4. «СТРЕЛА»: КОНСТАНТЫ ТРАССЫ ----
{
  const L = Math.hypot(ZIPLINE.bx - ZIPLINE.ax, ZIPLINE.bz - ZIPLINE.az)
  check('ТРАССА: длина 135–145 м', L > 135 && L < 145, `${L.toFixed(1)} м`)
  const grade = (ZIPLINE.ay - ZIPLINE.by) / L
  check('ТРАССА: уклон 9–13%', grade > 0.09 && grade < 0.13, `${(grade * 100).toFixed(1)}%`)
  // клиренс троса над рельефом ПО ЛЕТУ (t 0.05..0.90; финальный
  // заход 0.9→1.0 намеренно снижается к приёмному брусу)
  const cableY = (t: number) => ZIPLINE.ay + (ZIPLINE.by - ZIPLINE.ay) * t - ZIPLINE.sag * Math.sin(Math.PI * t)
  let minClr = Infinity
  for (let i = 3; i <= 54; i++) {
    const t = i / 60
    const clr = cableY(t) - terrainHeight(ZIPLINE.ax + (ZIPLINE.bx - ZIPLINE.ax) * t, ZIPLINE.az + (ZIPLINE.bz - ZIPLINE.az) * t)
    minClr = Math.min(minClr, clr)
  }
  check('ТРАССА: клиренс по лету ≥ 2.7 м (ноги ≥ 1.2 м над землёй)', minClr >= 2.7, `мин ${minClr.toFixed(1)} м (середина до 9.7 м)`, )
  // башня: основание на плоском плато МЕТЕО (r≤16), анкер — консоль +2.6
  const Lu = Math.hypot(ZIPLINE.bx - ZIPLINE.ax, ZIPLINE.bz - ZIPLINE.az)
  const twx = ZIPLINE.ax - (ZIPLINE.bx - ZIPLINE.ax) / Lu * 2.6
  const twz = ZIPLINE.az - (ZIPLINE.bz - ZIPLINE.az) / Lu * 2.6
  const dTower = Math.hypot(twx - METEO.x, twz - METEO.z)
  check('СТАРТ: башня на плоском плато МЕТЕО (r ≤ 16)', dTower <= 16, `r=${dTower.toFixed(1)} м`)
  // посадка: вне зданий с запасом
  const towns = generateTowns()
  let bDist = Infinity
  for (const t of towns) for (const b of t.buildings) {
    bDist = Math.min(bDist, Math.hypot(b.cx - ZIPLINE.bx, b.cz - ZIPLINE.bz) - Math.max(b.w, b.d) / 2)
  }
  check('ПОСАДКА: до ближайшего здания ≥ 15 м', bDist >= 15, `${bDist.toFixed(0)} м`)
  // посадка: вне дорожных коридоров
  const segDist = (px: number, pz: number) => {
    let best = Infinity
    for (const [ia, ib] of ROAD_LINKS) {
      const a = TOWNS_LAYOUT[ia], b = TOWNS_LAYOUT[ib]
      const abx = b.x - a.x, abz = b.z - a.z
      const L2 = abx * abx + abz * abz
      let t = ((px - a.x) * abx + (pz - a.z) * abz) / L2
      t = Math.max(0, Math.min(1, t))
      best = Math.min(best, Math.hypot(px - (a.x + abx * t), pz - (a.z + abz * t)))
    }
    return best
  }
  check('ПОСАДКА: до оси полотна ≥ 15 м', segDist(ZIPLINE.bx, ZIPLINE.bz) >= 15, `${segDist(ZIPLINE.bx, ZIPLINE.bz).toFixed(0)} м`)
  // посадка ровная
  let spread = 0
  for (let a = 0; a < 8; a++) {
    spread = Math.max(spread, Math.abs(terrainHeight(ZIPLINE.bx + Math.cos(a * Math.PI / 4) * 5, ZIPLINE.bz + Math.sin(a * Math.PI / 4) * 5) - terrainHeight(ZIPLINE.bx, ZIPLINE.bz)))
  }
  check('ПОСАДКА: площадка ровная (≤ 0.5 м на r5)', spread <= 0.5, `${spread.toFixed(2)} м`)
  // провис совпадает в world.ts и zipline.ts (v67 «СЕТЬ»: формулы
  // параметризованы линией — li.*/s.* вместо ZIPLINE.*)
  check('ТРОС: провис одной формулы (world + zipline)', /li\.sag \* Math\.sin\(Math\.PI \* t\)/.test(world) && /s\.sag \* Math\.sin\(Math\.PI \* t\)/.test(ziplineSrc))
}

// ---- 5. «СТРЕЛА»: ФИЗИКА/ГЕЙТЫ ----
{
  check('ФИЗИКА: v-гейт торможения по остатку пути', /vAllow/.test(ziplineSrc) && /Math\.sqrt\(2 \* ZIP\.brakeA \* \(1 - this\.t\) \* this\.L\)/.test(ziplineSrc))
  check('ФИЗИКА: подтяг на пологой середине', /push: 1\.9/.test(ziplineSrc))
  check('ГЕЙТ: прыжок только в пути (0.04..0.82)', /jumpMin: 0\.04/.test(ziplineSrc) && /jumpMax: 0\.82/.test(ziplineSrc))
  check('ГЕЙТ: высадка у финиша сама (t≥0.998)', /this\.t >= 0\.998/.test(ziplineSrc))
  check('СИНХРОН: ноги ниже троса на hangH=1.45', /hangH: 1\.45/.test(ziplineSrc))
  check('ПРЫЖОК: freefall + скорость по курсу (v59: в ffVel)', /player\.setState\('freefall'\)/.test(ziplineSrc) && /player\.ffVel\.set\(this\._dir\.x \* vJump, 0, this\._dir\.z \* vJump\)/.test(ziplineSrc))
  check('DEATH: detachPlayer (конец матча без высадки)', /detachPlayer\(player: PlayerController\) \{\n    if \(!this\.riding\) return/.test(ziplineSrc))
}

// ---- 6. «СТРЕЛА»: ИНТЕГРАЦИЯ ----
{
  check('GAME: import + поле + конструктор', /import \{ ZiplineSystem \} from '\.\/zipline'/.test(game) && /this\.zipline = new ZiplineSystem/.test(game))
  check('GAME: interact — выход с троса ДО лута/дверей', /if \(this\.zipline\.riding\) \{\n      return this\.zipline\.exit\(this\.player\)\n    \}/.test(game))
  check('GAME: interact — посадка у анкера (не за рулём)', /const zl = this\.zipline\.boardable\(this\.player\.pos\)\n      if \(zl >= 0\) \{\n        return this\.zipline\.board\(this\.player, zl\)/.test(game))
  check('GAME: update — физика троса каждый кадр', /this\.zipline\.update\(dt, this\.player\)/.test(game))
  check('GAME: endMatch — detachPlayer с троса', /this\.zipline\.detachPlayer\(this\.player\)/.test(game))
  check('GAME: dispose — тележка убирается', /this\.zipline\.dispose\(\)/.test(game))
  check('GAME: HUD-состояние (скорость/до финиша)', /zipline: this\.zipline\.riding/.test(game))
  check('HUD: панель троса с ИМЕНЕМ линии + коралловый прогресс (v67)', /hud\.zipline\.name/.test(hudSrc) && /#e88c5a/.test(hudSrc))
  check('МИНИКАРТА: штриховая линия + подписи имён линий (v67)', /g\.strokeText\(zs\.name, mx, mz - 5\)/.test(world) && /for \(const zs of ZIPLINES\)/.test(world))
  check('КАРТА: башня-винт у МЕТЕО — ХАБ сети (v67)', /v52 «СТРЕЛА»\/v67 «СЕТЬ»: СМОТРОВАЯ БАШНЯ-ХАБ/.test(world) && /armY = gy \+ DECK \+ 0\.75/.test(world))
  check('КАРТА: финиш — столбы/брус/скамейка/щит', /приёмные столбы с тормозным брусом/.test(world) && /'СТРЕЛА': \['МЕТЕО «ВЕЕР»'/.test(world))
  check('ЛУТ: палуба башни (mid) + привал у финиша (common)', /y: platY \+ 0\.25, tier: 'mid'/.test(world))
}

console.log(`\n=== test_v52: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
