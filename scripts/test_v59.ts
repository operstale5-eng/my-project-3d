// v59 «СТРЕЛА-2»: юнит-тесты — 30 багфиксов + ВЕЛОСИПЕД «СТРЕЛА» +
// СВАЛКА «ОТВАЛ» (27-я локация). Проверки: исходники (гейты/формулы),
// рельеф новой локации, изоляция, габариты велосипеда, зона на суше
import * as fs from 'fs'
import * as THREE from 'three'
import { terrainHeight, waterSurfaceAt, TOWNS_LAYOUT, BICYCLE_SPOTS } from '../src/lib/game/world'
import { vehHalfExtents, isWatercraft } from '../src/lib/game/vehicles'
import { buildColliderGrid, resolveCollisions, floorHeight, type Collider } from '../src/lib/game/physics'
import { snapToDryLand as snapToDryTest } from './v59_helpers'
import { PlayerController } from '../src/lib/game/player'
import { audio } from '../src/lib/game/audio'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : '')))
}
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')
const playerSrc = fs.readFileSync('src/lib/game/player.ts', 'utf8')
const botsSrc = fs.readFileSync('src/lib/game/bots.ts', 'utf8')
const zoneSrc = fs.readFileSync('src/lib/game/zone.ts', 'utf8')
const vehSrc = fs.readFileSync('src/lib/game/vehicles.ts', 'utf8')
const worldSrc = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const bridgesSrc = fs.readFileSync('src/lib/game/bridges.ts', 'utf8')
const physicsSrc = fs.readFileSync('src/lib/game/physics.ts', 'utf8')
const ultraSrc = fs.readFileSync('src/lib/game/ultralight.ts', 'utf8')
const zipSrc = fs.readFileSync('src/lib/game/zipline.ts', 'utf8')
const tirSrc = fs.readFileSync('src/lib/game/tir.ts', 'utf8')
const faunaSrc = fs.readFileSync('src/lib/game/fauna.ts', 'utf8')
const effectsSrc = fs.readFileSync('src/lib/game/effects.ts', 'utf8')
const drezSrc = fs.readFileSync('src/lib/game/drezina.ts', 'utf8')

// ============================================================
// 1. СВАЛКА «ОТВАЛ» — 27-я локация
// ============================================================
{
  const j = TOWNS_LAYOUT.find(t => t.kind === 'junkyard')
  check('СВАЛКА «ОТВАЛ» в TOWNS_LAYOUT — 28 записей (v62: +ФАКЕЛ)', TOWNS_LAYOUT.length === 31 && !!j, TOWNS_LAYOUT.length + ' записей')
  check('свалка: центр сухой, плато ~5.5', j !== undefined && waterSurfaceAt(j.x, j.z) === null && Math.abs(terrainHeight(j.x, j.z) - 5.5) < 0.4, j ? terrainHeight(j.x, j.z).toFixed(2) : '—')
  // флаттен-изоляция: зазоры до чужих дисков
  let minGap = 1e9, who = ''
  for (const t of TOWNS_LAYOUT) {
    if (t === j) continue
    const g = Math.hypot(t.x - j!.x, t.z - j!.z) - t.flat - j!.flat
    if (g < minGap) { minGap = g; who = t.name }
  }
  check('изоляция флаттена ≥ 20 м', minGap >= 20, `мин. зазор ${minGap.toFixed(0)} м (${who})`)
  // двор свалки сухой по сетке (ворота/кран/пресс/мастерская)
  const dryPts: [number, number][] = [[-578, 95], [-605, 95], [-601, 95], [-626, 108], [-614, 75], [-610, 120], [-590, 78]]
  check('двор свалки сухой (7 точек)', dryPts.every(([x, z]) => waterSurfaceAt(x, z) === null && terrainHeight(x, z) > 3))
  // берег НЕ осушён флаттеном: вода западнее забора
  let seaX = -700
  while (waterSurfaceAt(seaX, 95) === null && seaX > -760) seaX -= 5
  check('берег за забором — вода не дальше −660', seaX <= -655, `вода с x=${seaX}`)
}

// ============================================================
// 2. ВЕЛОСИПЕД «СТРЕЛА» — класс транспорта
// ============================================================
{
  check('bike в VehicleKind + не плавсредство', /'rowboat' \| 'bike'/.test(vehSrc) && !isWatercraft('bike' as never))
  const ext = vehHalfExtents('bike')
  check('габариты велосипеда узкие (0.45×1.0)', ext.hx === 0.45 && ext.hz === 1.0, `${ext.hx}×${ext.hz}`)
  check('HP 40 / 12.5 м/с / разгон 3 / руль 2.4', /isBike \? 40 : 75/.test(vehSrc) && /isBike \? 12\.5 : 29/.test(vehSrc) && /isBike \? 3\.0 : 8\.6/.test(vehSrc) && /isBike \? 2\.4 : 2\.15/.test(vehSrc))
  check('тихий: без engineStart/engineUpdate', /v\.kind !== 'rowboat' && v\.kind !== 'bike'/.test(vehSrc) && vehSrc.includes("if (v.kind !== 'rowboat' && v.kind !== 'bike') this.audio.engineUpdate"))
  check('не взрывается: ветка «ломается» с креном', /if \(v\.kind !== 'bike'\) this\.explode\(v\)/.test(vehSrc) && /v\.mesh\.rotation\.z = 1\.35/.test(vehSrc))
  check('боты не садятся (freeVehicleNear/enterBot)', /v\.kind === 'pickup' \|\| v\.kind === 'bike'\) continue/.test(vehSrc) && /v\.kind === 'truck' \|\| v\.kind === 'pickup' \|\| v\.kind === 'bike'\) return false/.test(vehSrc))
  check('реверс ограничен (−3.2)', /v\.kind === 'bike' \? -3\.2 : -9/.test(vehSrc))
  check('8 стоянок BICYCLE_SPOTS — все сухие', BICYCLE_SPOTS.length === 8 && BICYCLE_SPOTS.every(b => waterSurfaceAt(b.x, b.z) === null && terrainHeight(b.x, b.z) > 1.5), BICYCLE_SPOTS.length + ' точек')
  check('спавн в game.ts', /for \(const bs of BICYCLE_SPOTS\) this\.vehicles\.spawnAt\('bike'/.test(game))
  check('HUD: ВЕЛОСИПЕД «СТРЕЛА»', /'ВЕЛОСИПЕД «СТРЕЛА»'/.test(game))
}

// ============================================================
// 3. МОСТЫ × ТРАНСПОРТ (критический v54-регресс)
// ============================================================
{
  check('флаг deck на коллайдерах палубы', /deck: true/.test(bridgesSrc) && /v59: deck:true/.test(bridgesSrc))
  check('physics: настил не стена (≤ ног+0.35)', /c\.deck && c\.y1 <= feetY \+ 0\.35\) return false/.test(physicsSrc))
  // живой мини-тест резолвера: плита палубы не выталкивает «машину».
  // Точка (250,250) — дно залива −20.69: «машина под мостом» честно на дне
  const colliders: Collider[] = [
    { kind: 'box', cx: 250, cz: 250, y0: 4.38, y1: 5.06, hx: 1.9, hz: 1.9, deck: true },
  ]
  buildColliderGrid(colliders)
  const pos = new THREE.Vector3(250, 5.0, 250)   // «колёса» на палубе
  const res = resolveCollisions(pos, 1.3, 1.6, 5.0)
  check('резолвер: джип на палубе не выталкивает', !res.hit, res.hit ? 'hit!' : 'чисто')
  // машина ПОД мостом: вертикального пересечения с плитой нет — не толкает,
  // и пол для неё — ДНО (палуба не «подсасывает», v12-семантика feetY)
  const pos2 = new THREE.Vector3(250, -16.5, 250)
  const res2 = resolveCollisions(pos2, 1.3, 1.6, -16.5)
  check('резолвер: под мостом плиту не задевает (нет пересечения)', !res2.hit, res2.hit ? 'hit!' : 'чисто')
  const fhUnder = floorHeight(250, 250, -16.5)
  check('пол под мостом — дно (не палуба)', Math.abs(fhUnder + 20.69) < 0.3, fhUnder.toFixed(2))
  const fhOn = floorHeight(250, 250, 5.0)
  check('пол с палубы — палуба 5.06', Math.abs(fhOn - 5.06) < 0.06, fhOn.toFixed(2))
}

// ============================================================
// 4. ЗОНА НА СУШЕ + КРАСНАЯ ЗОНА + АИРДРОП
// ============================================================
{
  check('zone.ts: snapToDryLand для nextCenter', /const dry = snapToDryLand\(nx, nz\)/.test(zoneSrc))
  check('zone.ts: redCenter — на суше', /const dry = snapToDryLand\(rx, rz\)/.test(zoneSrc))
  check('zone.ts: safePoint — на суше', zoneSrc.includes('const dry = snapToDryLand(\n      this.center.x'))
  // функциональный тест снапа (helper копию логики)
  const w = snapToDryTest(-104, 164)   // центр «ТИХОГО»   // центр «ТИХОГО»
  check('снап из центра «ТИХОГО» — на сушу', w !== null && waterSurfaceAt(w.x, w.z) === null && terrainHeight(w.x, w.z) > 0.6, w ? `(${w.x.toFixed(0)},${w.z.toFixed(0)})` : 'null')
  const w2 = snapToDryTest(700, 700)   // океан
  check('снап из океана — к центру, на сушу', w2 !== null && waterSurfaceAt(w2.x, w2.z) === null, w2 ? `(${w2.x.toFixed(0)},${w2.z.toFixed(0)})` : 'null')
  check('game.ts: аирдроп-фолбэк на сушу (шаги 15 м)', /ФИНАЛЬНЫЙ\n      \/\/ фолбэк|мокрый фолбэк аирдропа/.test(game) && /ax \+= \(cx - ax\) \/ dc \* 15/.test(game))
}

// ============================================================
// 5. ДЕСАНТ/ПАРАШЮТ v59
// ============================================================
{
  check('наследованный ход: сгорание 8 м/с² ДО ускорения (лимит кадра)', /const allowed = Math\.max\(capH, hSpd0 - 8 \* dt\)/.test(playerSrc) && /if \(hSpd > allowed\) \{/.test(playerSrc))
  // регрессия «тек [W] сверх капа»: 10 с трека не должны превышать кап+запас
  const pTrack = new PlayerController(audio)
  pTrack.setState('freefall')
  pTrack.pos.set(0, 900, 0)
  pTrack.pitch = 0
  pTrack.keys['KeyW'] = true
  let hMax = 0
  for (let i = 0; i < 200 && pTrack.state === 'freefall'; i++) {
    pTrack.pos.set(0, 900 - i * 0.001, 0)
    pTrack.update(0.05, false)
    hMax = Math.max(hMax, Math.hypot(pTrack.ffVel.x, pTrack.ffVel.z))
  }
  check('трек [W] 10 с: НЕ сверх капа (≤19)', hMax <= 19, `hMax=${hMax.toFixed(1)} м/с`)
  // и наследованные 52 гаснут с управлением (не мгновенно, не вечно)
  const pInh = new PlayerController(audio)
  pInh.setState('freefall')
  pInh.pos.set(0, 900, 0)
  pInh.ffVel.set(52, 0, 0)
  pInh.keys['KeyW'] = true
  let h3 = 0
  for (let i = 0; i < 60 && pInh.state === 'freefall'; i++) { // 3 с
    pInh.pos.set(0, 900 - i * 0.001, 0)
    pInh.update(0.05, false)
    h3 = Math.hypot(pInh.ffVel.x, pInh.ffVel.z)
  }
  check('наследованные 52: за 3 с трека сгорели до <30', h3 < 30, `через 3 с=${h3.toFixed(1)} м/с`)
  check('горизонтальные коллизии в freefall', /const rcFf = resolveCollisions\(this\.pos, 0\.4, 1\.8, this\.pos\.y\)/.test(playerSrc))
  check('горизонтальные коллизии под куполом', /const rcCh = resolveCollisions\(this\.pos, 0\.4, 1\.8, this\.pos\.y\)/.test(playerSrc))
  check('landOn: vy честный в фазах наполнения', /underCanopy && this\.chutePhase === 'flying' \? this\.chVy : this\.ffVel\.y/.test(playerSrc))
  check('мелководье < 0.55 м — твёрдое (×2 ветки)', (playerSrc.match(/depthF < 0\.55/g) ?? []).length === 1 && (playerSrc.match(/depthP < 0\.55/g) ?? []).length === 1)
  check('flare HUD 10 м (синхронно с вводом)', /this\.player\.agl\(\) <= 10,/.test(game))
  check('viewmodel скрыт под куполом', /viewModel\.visible = this\.player\.state === 'ground'/.test(game))
  check('зона тикает в воздухе (hp>0 вместо ground)', /this\.player\.hp > 0 && this\.zone\.outside/.test(game))
  check('взрывы бьют в воздухе', /pd < radius && this\.player\.hp > 0\)/.test(game))
  check('осколки: рельеф гасит (×0.25)', /py < terrainHeight\(px, pz\) \+ 0\.12 && !inTunnelVoid\(px, py, pz\)\) \{ mul = 0\.25/.test(game))
  check('вспышка: рельеф гасит', /v59: рельеф и для вспышки/.test(game))
  check('ветер: старт при любом выходе в падение', /if \(!this\.windOn\) \{ this\.windOn = true; audio\.wind\(\) \}/.test(game))
  check('зип-лайн: импульс в ffVel', /player\.ffVel\.set\(this\._dir\.x \* vJump/.test(zipSrc))
  check('ИКАР: прыжок наследует ход (ffVel)', /player\.ffVel\.set\(Math\.sin\(this\.yaw\) \* jf/.test(ultraSrc))
}

// ============================================================
// 6. БОТЫ
// ============================================================
{
  check('deckReachable: настилы НЕ только мостов', /floorHeight\(x, z, y \+ 0\.7\) > ws \+ 0\.3\) return true/.test(botsSrc))
  check('заплыв: swimTo + dryT в интерфейсе', /swimTo: THREE\.Vector3 \| null/.test(botsSrc) && /dryT: number/.test(botsSrc))
  check('заплыв: мокрые подшаги разрешены', /&& bot\.swimTo === null\) \{/.test(botsSrc))
  check('redflee: побег на сухую точку (8×45°)', /for \(let k = 1; k < 8; k\+\+\)/.test(botsSrc))
  check('остров исключён из десанта', /filter\(t => t\.kind !== 'island'\)/.test(game))
  check('приводнившийся бот: отцепил купол (state roam)', /v59 БАГФИКС «бот плывёт под куполом»/.test(botsSrc) && /bot\.state = 'roam'/.test(botsSrc))
  check('урон от падения (обрыв > 7 м)', /dropY > 7/.test(botsSrc) && /killBot\(bot, 'ПАДЕНИЕ'/.test(botsSrc))
  check('глаз бота — scratch-вектор', /const _eyeBot = new THREE\.Vector3\(\)/.test(botsSrc))
}

// ============================================================
// 7. ЭФФЕКТЫ/ОРУЖИЕ/ПРЕДМЕТЫ
// ============================================================
{
  check('хитскан: трассер гаснет у зеркала', /waterHitPoint \?\? hitPoint/.test(game) && /waterHitPoint\)/.test(game))
  check('граната: зеркало = пол (не дно)', /const groundY = wsG !== null && groundY0 < wsG \? wsG : groundY0/.test(game))
  check('ТИР: лимит призов 6', /prizesLeft = 6/.test(tirSrc) && /this\.prizesLeft--/.test(tirSrc))
  check('ИКАР: остов на местном зеркале', /this\.group\.position\.y = \(wsW \?\? 0\) \+ 0\.25/.test(ultraSrc))
  check('ИКАР-призрак: вода = катастрофа', /wsC !== null && p\.y < wsC \+ 0\.3\)/.test(ultraSrc))
  check('дымы: FIFO-лимит 80', /this\.smokes\.length >= 80/.test(effectsSrc))
  check('навигатор: мост только у палубы (±2.5)', /brRaw && Math\.abs\(this\.player\.pos\.y - bridgeDeckY/.test(game))
}

// ============================================================
// 8. ПУТЬ/ДРЕЗИНА/ИЗГОРОДЬ
// ============================================================
{
  check('вагоны на запасном пути (offset 4.6)', /mkFlatcar\(38, 4\.6, false\)/.test(worldSrc) && /mkFlatcar\(46\.8, 4\.6, true\)/.test(worldSrc))
  check('рельсы до берега + упор-брус', /RAIL_END_S = 195/.test(worldSrc) && /const bs = 194\.2/.test(worldSrc))
  check('дрезина maxS 192', /minS: 7, maxS: 192/.test(drezSrc))
  check('изгородь: 6 коллайдеров на хорду', /\[-0\.4, -0\.24, -0\.08, 0\.08, 0\.24, 0\.4\]/.test(worldSrc))
  check('фавна: кабан не в свалке (сдвиг точки)', /x: -558, z: 138/.test(faunaSrc))
  check('фавна: толчок не в воду', /aWet \|\| waterSurfaceAt\(nx2, nz2\) === null/.test(faunaSrc))
  check('карта: кран-пиктограмма свалки', /v59 «ОТВАЛ»: свалка на карте/.test(worldSrc))
  check('знак свалки: ПРИЁМ ЛОМА', /kind === 'junkyard' \? 'ПРИЁМ ЛОМА/.test(worldSrc))
}

console.log(`\n=== test_v59: ${pass}/${pass + fail} ===`)
if (fail > 0) process.exit(1)
