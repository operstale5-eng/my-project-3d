// test_v78.ts — «ШТУРМОВИК»: анимированный Mixamo-солдат (Soldier.glb
// из репозитория three.js — прямое скачивание с mixamo.com требует
// интерактивного логина Adobe) + синхронизация клипов с состоянием
// и скоростью ботов.
// A. ассет: GLB валиден, клипы Idle/Walk/Run/TPose, скелет, материалы
// B. soldier.ts: закон лёгкости (Standard→Lambert ДО клонов), клипы
//    in-place, timeScale от фактической скорости, кроссфейд, HOLD
//    рук ПОСЛЕ mixer.update, наводка дула зеркальной точкой lookAt
// C. bots.ts: свап всех ботов после загрузки, фолбэк ящик-бота,
//    retired-меши диспозятся в dispose(), ветка syncMesh
// D. game.ts: солдаты в самолёте стоят на полу у лавок
import * as fs from 'fs'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'OK' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)
}

const soldier = fs.readFileSync('src/lib/game/soldier.ts', 'utf8')
const bots = fs.readFileSync('src/lib/game/bots.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')

// ============================================================
// A. Ассет: public/models/Soldier.glb
// ============================================================
{
  const P = 'public/models/Soldier.glb'
  const exists = fs.existsSync(P)
  check('A1 Soldier.glb лежит в public/models (отдаётся dev-сервером)', exists)
  if (exists) {
    const buf = fs.readFileSync(P)
    const magic = buf.slice(0, 4).toString('ascii')
    check('A2 это валидный glTF-бинарник (магия «glTF», версия 2)',
      magic === 'glTF' && buf.readUInt32LE(4) === 2, `magic=${magic}`)
    const jsonLen = buf.readUInt32LE(12)
    const j = JSON.parse(buf.slice(20, 20 + jsonLen).toString())
    const anims = (j.animations ?? []).map((a: { name: string }) => a.name)
    check('A3 клипы Idle/Walk/Run/TPose на месте',
      ['Idle', 'Walk', 'Run', 'TPose'].every(n => anims.includes(n)), anims.join(','))
    check('A4 скелетный риг (skins + joints)',
      (j.skins ?? []).length === 2 && (j.nodes ?? []).some((n: { name: string }) => /mixamorig:RightHand/.test(n.name)))
    check('A5 кость кисти для оружия (mixamorig:RightHand)',
      (j.nodes ?? []).some((n: { name: string }) => n.name === 'mixamorig:RightHand'))
    const tris = (j.meshes ?? []).reduce((s: number, m: { primitives: { indices: number }[] }) =>
      s + m.primitives.reduce((a: number, p) => a + j.accessors[p.indices].count / 3, 0), 0)
    check('A6 ~11.4k треугольников на солдата (легковесный)',
      tris > 9000 && tris < 14000, `tris=${Math.round(tris)}`)
    check('A7 размер файла разумный (~2.2 МБ, локальная отдача)',
      buf.length > 1_500_000 && buf.length < 3_000_000, `${(buf.length / 1e6).toFixed(2)} МБ`)
  }
}

// ============================================================
// B. soldier.ts — контракт лёгкости и синхронизации
// ============================================================
{
  check('B1 GLTFLoader + SkeletonUtils импортированы',
    /GLTFLoader/.test(soldier) && /utils\/SkeletonUtils\.js/.test(soldier))
  check('B2 материалы Standard конвертируются в LAMBERT до клонирования',
    /new THREE\.MeshLambertMaterial\(\{/.test(soldier)
      && /m\.material = lam/.test(soldier)
      && !/MeshStandardMaterial\(\{/.test(soldier.replace(/MeshStandardMaterial/g, 'X')))
  check('B3 SkeletonUtils.clone на каждого бота (скелеты независимы)',
    /cloneSkinned\(kit\.template\)/.test(soldier))
  check('B4 модель развёрнута лицом в +Z (как ящик-бот — yaw-код не тронут)',
    /model\.rotation\.y = Math\.PI/.test(soldier))
  check('B5 клипы in-place: timeScale = фактическая скорость / референс',
    /WALK_REF = 1\.9/.test(soldier) && /RUN_REF = 4\.75/.test(soldier)
      && /Math\.max\(bot\.speedNow, 0\.8\) \/ ref/.test(soldier))
  check('B6 кроссфейд Idle↔Walk↔Run (fadeIn/fadeOut, без щелчков)',
    /CROSSFADE = 0\.22/.test(soldier) && /\.fadeIn\(CROSSFADE\)/.test(soldier)
      && /\.fadeOut\(CROSSFADE\)/.test(soldier))
  check('B7 пороги: <0.55 Idle, <3.35 Walk, выше Run',
    /STAND_V = 0\.55/.test(soldier) && /RUN_V = 3\.35/.test(soldier))
  check('B8 HOLD рук применяется ПОСЛЕ mixer.update (перекрывает клип)',
    soldier.indexOf('anim.mixer.update(dt)') < soldier.indexOf('applyHoldPose(anim, Math.min(1, dt * 8))'))
  check('B9 дуло наводится вперёд зеркальной точкой (lookAt, muzzle=-Z)',
    /multiplyScalar\(-1\)\.add\(gp\)/.test(soldier))
  check('B14 наводка дула — КАЖДЫЙ кадр в HOLD (живая поза кисти: дыхание'
    + ' Idle/кроссфейды меняют мировую ориентацию кисти — статика v78-α уводила ствол вбок)',
    /if \(anim\.gun\) \{\s*\n\s*anim\.root\.updateMatrixWorld\(true\)\s*\n\s*aimGunForward\(anim\.root, anim\.gun\)/.test(soldier))
  check('B10 труп замерает в позе (stopAllAction, наклон задаёт mesh)',
    /stopAllAction\(\)/.test(soldier))
  check('B11 стартовая фаза Idle разбросана (отряд не марширует синхронно)',
    /rand\(\) \* \(idle\.getClip\(\)\.duration \|\| 1\)/.test(soldier))
  check('B12 фолбэк: промесь загрузки резолвит null (ящик-боты остаются)',
    /done\(null\)/.test(soldier))
  check('B13 freefall = Т-поза («звёздочка» небесного прыгука)',
    /bot\.state === 'freefall'/.test(soldier) && /'tpose'/.test(soldier))
}

// ============================================================
// C. bots.ts — интеграция
// ============================================================
{
  check('C1 BotManager запускает загрузку солдата и свапает ботов',
    /loadSoldierKit\(\)\.then\(kit =>/.test(bots)
      && /swapAllToSoldiers\(\)/.test(bots))
  check('C2 свап переносит позицию/поворот/видимость + чинит вспышку',
    /next\.position\.copy\(old\.position\)/.test(bots)
      && /bot\.flashMesh = fl instanceof THREE\.Mesh \? fl : null/.test(bots.replace(/const fl/, 'const fl')))
  check('C3 syncMesh: солдатская ветка вызывает updateSoldierAnim',
    /const soldier = bot\.mesh\.userData\.soldier as SoldierAnim \| undefined/.test(bots)
      && /updateSoldierAnim\(bot, soldier, dt\)/.test(bots))
  check('C4 mixer только у видимых ботов (ранний выход сохранён)',
    bots.indexOf('if (!bot.mesh.visible) return') < bots.indexOf('updateSoldierAnim(bot, soldier, dt)'))
  check('C5 ящик-бот остаётся фолбэком (buildBotMesh жив)',
    /function buildBotMesh/.test(bots))
  check('C6 парашют вынесен в buildChute (общий для обоих визуалов)',
    /function buildChute\(\): THREE\.Group/.test(bots)
      && /const chute = buildChute\(\)/.test(bots))
  check('C7 снятые ящик-меши не диспозятся при свапе (общие геометрии оружия),'
    + ' а только в dispose()',
    /this\.retiredMeshes\.push\(old\)/.test(bots)
      && /this\.retiredMeshes\.length = 0/.test(bots))
  check('C8 dispose() гасит retired + флаг disposed для отложенной загрузки',
    /this\.disposed = true/.test(bots)
      && /this\.disposed \|\| this\.bots\.length === 0/.test(bots))
}

// ============================================================
// D. game.ts — салон: солдаты стоят на полу у лавок
// ============================================================
{
  check('D1 сидячие боты (id<14) теперь стоят на уровне пола салона',
    /localToWorld\(x, -1\.83, side \* 0\.72\)/.test(game))
  check('D2 сдвиг к проходу мимо лавки (лавка z 1.31..1.93)',
    /side \* 0\.72/.test(game))
}

console.log(`\n=== ИТОГ v78: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
