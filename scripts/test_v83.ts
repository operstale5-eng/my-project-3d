// test_v83.ts — «ПЕРСОНАЖ + РАЗМЕР В КАДРЕ + НЕ ПРОСВЕЧИВАЮТСЯ».
// Жалоба игрока (дословно): «походу некоторые оружие все еще большие
// и приближены к лицу вот почему некоторые просвечиваются исправь
// это и добавь моего персонажа как эти боты».
//
// A. РАЗМЕР ПО ОРУЖИЮ: vmScaleForId — масштаб КОНКРЕТНОГО ствола
//    (дуло на одинаковом удалении в кадре, пол/потолок 0.62/1.08);
//    винтовки одного класса — одинаково в кадре; «гиганты» v82
//    (М-416/РПК/АВМ/АК-М/Сайга) ужаты на 20–30%
// B. НЕ ПРОСВЕЧИВАЮТСЯ: вьюмодель — ОТДЕЛЬНЫМ проходом поверх мира
//    (слой 1, clearDepth, near 0.01): не клипается в стены/углы
// C. ПЕРСОНАЖ: тело игрока — SWAT из кита ботов (loadSoldierKit →
//    createSoldierVisual), вид [X] от третьего лица, вьюмодель
//    в TP скрыта, огонь → клип Firing, смена ствола в руках
// D. Проводка: клавиша X в GameShell, подсказка в HUD
import * as fs from 'fs'
import * as THREE from 'three'
import {
  buildRealGunFromData, weaponLength, realGunIds,
} from '../src/lib/game/weapons3d'
import { WEAPONS } from '../src/lib/game/constants'
import { vmScaleForId } from '../src/lib/game/player'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'OK' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)
}

async function main() {
  const srcGame = fs.readFileSync('src/lib/game/game.ts', 'utf8')
  const srcPlayer = fs.readFileSync('src/lib/game/player.ts', 'utf8')
  const srcShell = fs.readFileSync('src/components/game/GameShell.tsx', 'utf8')
  const srcHud = fs.readFileSync('src/components/game/HUD.tsx', 'utf8')

  // ============================================================
  // A. РАЗМЕР ПО ОРУЖИЮ (нормировка дула, а не только класс)
  // ============================================================
  // A1: все 19 настоящих стволов — в границах пола/потолка
  const ids = realGunIds()
  check(`A1 vmScaleForId: ${ids.length} стволов в [0.62, 1.08]`,
    ids.every(id => {
      const s = vmScaleForId(id, WEAPONS[id].cls)
      return s >= 0.62 - 1e-9 && s <= 1.08 + 1e-9
    }))
  // A2: «дуло от рукояти в кадре» (0.72·L·s) — у ОДНОГО класса в узком
  // коридоре (винтовки AR: 0.40–0.65 м; снайперы/ДМР: 0.44–0.72)
  const fwd = (id: string) => 0.72 * weaponLength(id) * vmScaleForId(id, WEAPONS[id].cls)
  const ars = ids.filter(id => WEAPONS[id].cls === 'ar')
  const arF = ars.map(fwd)
  check(`A2 AR-винтовки одинаково в кадре (${ars.map(a => a + '=' + fwd(a).toFixed(2)).join(', ')})`,
    arF.every(f => f >= 0.40 && f <= 0.65))
  const lrs = ids.filter(id => ['sniper', 'dmr'].includes(WEAPONS[id].cls))
  const lrF = lrs.map(fwd)
  check(`A2' снайперы/ДМР в кадре 0.44–0.72 (${lrs.map(a => fwd(a).toFixed(2)).join(', ')})`,
    lrF.every(f => f >= 0.44 && f <= 0.72))
  // A3: «большие» v82 ужаты: М-416/РПК/АВМ ≤ 0.72 м до дула (было
  // 0.92/0.90/0.87 — «ствол в носу камеры»)
  for (const id of ['m416', 'rpk', 'awm', 'kar98', 'svd', 'saiga12', 'akm']) {
    check(`A3 [${id}] дуло ближе 0.75 м (${fwd(id).toFixed(2)} м; v82 было ${(0.72 * weaponLength(id) * (WEAPONS[id].cls === 'ar' ? 0.88 : 0.78)).toFixed(2)})`,
      fwd(id) <= 0.75)
  }
  // A4: маленькие НЕ раздуты: АКС-74У/УЗИ/пистолеты ≤ 0.47 м
  for (const id of ['aks74u', 'uzi', 'p92', 'voron', 'nagant', 'ump']) {
    check(`A4 [${id}] компактный в кадре (${fwd(id).toFixed(2)} м)`,
      fwd(id) <= 0.47)
  }
  // A5: процедурные — прежний КЛАССОВЫЙ масштаб (не задеты)
  check('A5 процедурные (РПГ/арбалет/мачете/бинокль) — классовый масштаб',
    vmScaleForId('rpg7', 'launcher') === 0.72
      && vmScaleForId('crossbow', 'crossbow') === 0.95
      && vmScaleForId('binoc', 'binocular') === 1.7)
  // A6: рукоять на фикс. глубине — модель уводится назад по ЭТОЙ же
  // шкале (масштаб и глубина из одного источника vmScaleForId)
  check('A6 глубина рукояти считается от vmScaleForId (не классового)',
    /const sc = vmScaleForId\(id, wd\.cls\)/.test(srcPlayer)
      && /model\.userData\.vmS = sc/.test(srcPlayer))
  // A7: вьюмодель применяет масштаб ЭТОГО ствола (vmS, не только класс)
  check('A7 updateViewModel: масштаб конкретного ствола (userData.vmS)',
    /\?\? vmScaleFor\(w\.cls\)/.test(srcPlayer))
  // A8: числовой контракт: сечение по-прежнему не толще класса (V2 v82
  // остаётся), а испечённые прототипы — те же 1 меш/Lambert (не тронуты)
  let mergedOk = true
  for (const id of ids.slice(0, 6)) {
    const buf = fs.readFileSync(`public/models/weapons/${id}.glb`)
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    const proto = await buildRealGunFromData(id, ab)
    const meshes: THREE.Mesh[] = []
    proto!.traverse(o => { const m = o as THREE.Mesh; if ((m as unknown as { isMesh?: boolean }).isMesh) meshes.push(m) })
    // контракт v80: ЕДИНСТВЕННЫЙ меш 'merged' + вспышка 'flash' на дуле
    if (meshes.length !== 2 || meshes.some(m => !['merged', 'flash'].includes(m.name))) mergedOk = false
    if (!(proto!.userData.realGun === true)) mergedOk = false
  }
  check('A8 прототипы не тронуты (меш merged + flash, userData.realGun)', mergedOk)

  // ============================================================
  // B. НЕ ПРОСВЕЧИВАЮТСЯ — отдельный проход вьюмодели
  // ============================================================
  check('B1 двухпроходный рендер: мир без вьюмодели → вьюмодель на слое 1',
    /vm\.visible = false/.test(srcGame) && /this\.camera\.layers\.set\(1\)/.test(srcGame)
      && /this\.camera\.layers\.set\(0\)/.test(srcGame))
  check('B2 глубина чистая + near вплотную (clearDepth, near 0.01, восстановить)',
    /this\.renderer\.clearDepth\(\)/.test(srcGame)
      && /this\.camera\.near = 0\.01/.test(srcGame)
      && /this\.camera\.near = nearWas/.test(srcGame))
  check('B3 вьюмодель на слое 1 каждый кадр (traverse, вкл. модули/руки)',
    /o\.layers\.set\(1\)/.test(srcGame))
  check('B4 полусфера света — и на слое 1 (ствол не силуэт во 2-м проходе)',
    /this\.ambientLight\.layers\.enable\(1\)/.test(srcGame))
  check('B5 солнце НЕ на слое 1 — теневая карта не рендерится дважды',
    !/sunLight[\s\S]{0,80}layers\.enable\(1\)/.test(srcGame))
  check('B6 статистика честная: autoReset=false + один reset на кадр',
    /info\.autoReset = false/.test(srcGame) && /info\.reset\(\)/.test(srcGame))

  // ============================================================
  // C. ПЕРСОНАЖ игрока — SWAT как у ботов + вид [X]
  // ============================================================
  check('C1 тело из того же кита (loadSoldierKit → createSoldierVisual)',
    /loadSoldierKit\(\)\.then\(kit =>/.test(srcGame)
      && /createSoldierVisual\(kit, 'fists'/.test(srcGame))
  check('C2 ноги на позиции игрока, «лицом в +Z» по курсу (+180°)',
    /ch\.position\.copy\(this\.player\.pos\)/.test(srcGame)
      && /ch\.rotation\.y = this\.player\.yaw \+ Math\.PI/.test(srcGame))
  check('C3 ствол в руках меняется по активному слоту (setPlayerCharWeapon)',
    /private setPlayerCharWeapon/.test(srcGame)
      && /buildWeaponModel\(wid\)/.test(srcGame)
      && /anim\.gunLen = weaponLength\(wid\)/.test(srcGame))
  check('C4 настоящие стволы подгрузились → у тела тоже настоящий',
    /onRealGunsLoaded\(\(\) => \{ if \(this\.playerCharAnim\) this\.setPlayerCharWeapon/.test(srcGame))
  check('C5 клип Firing по окну «стреляет» (SOLDIER_FIRE_T из onShot)',
    /this\.playerCharFireT = SOLDIER_FIRE_T/.test(srcGame))
  check('C6 в TP вьюмодель скрыта (ствол — в руках тела), в FP тело скрыто',
    /&& this\.camMode === 'fp'/.test(srcGame)
      && /ch\.visible = inTp/.test(srcGame))
  check('C7 камера TP: за правым плечом, не в стены (луч) и не в грунт',
    /addScaledVector\(this\._tpFwd, -1\.9\)/.test(srcGame)
      && /raycastColliders\(this\._tpHead\.copy\(eye\)/.test(srcGame)
      && /gy \+ 0\.3/.test(srcGame))
  check('C8 toggleCamera: только пешком на земле, с тостом',
    /toggleCamera\(\): string/.test(srcGame)
      && /ВИД ОТ ТРЕТЬЕГО ЛИЦА/.test(srcGame))
  check('C9 позы через updateSoldierAnim (тот же конвейер, что у ботов)',
    /updateSoldierAnim\(\{\s*\n\s*state: 'ground'/.test(srcGame))
  // C10: смерть — клип Rifle_Death (контракт кита, не тронут)
  check('C10 soldier.ts не тронут (контракты v79/v82 живы)',
    /Rifle_Death\.fbx/.test(fs.readFileSync('src/lib/game/soldier.ts', 'utf8')))
  // C11: скорость — по перемещению ног (наземное движение двигает pos
  // напрямую, player.vel на земле 0 — персонаж «стоял» в беге)
  check('C11 скорость шага — по перемещению ног (_tpPrev), не по vel '
    + '(v84: компоненты vx/vz сначала, гипотенуза после — смысл тот же)',
    /_tpPrev\.copy\(this\.player\.pos\)/.test(srcGame)
      && /Math\.hypot\(vx, vz\)/.test(srcGame)
      && /\(this\.player\.pos\.x - this\._tpPrev\.x\) \/ dts/.test(srcGame))

  // ============================================================
  // D. Проводка: клавиша [X] + HUD
  // ============================================================
  check('D1 GameShell: KeyX → toggleCamera с тостом',
    /e\.code === 'KeyX'/.test(srcShell) && /g\.toggleCamera\(\)/.test(srcShell))
  check('D2 HUD: чип «X вид» в панели клавиш',
    />X вид</.test(srcHud))

  console.log(`\n=== test_v83: ${pass} OK, ${fail} FAIL ===`)
  if (fail > 0) process.exitCode = 1
}

main().catch(e => { console.error('CRASH', e); process.exitCode = 1 })
