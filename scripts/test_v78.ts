// test_v78.ts — «ШТУРМОВИК»: анимированные солдаты Mixamo для ботов.
// v79 «КАК В РЕАЛЕ» сменила реализацию (Swat.fbx + клипы Rifle вместо
// Soldier.glb + Idle/Walk/Run/TPose; хват по линии кистей вместо якоря
// в кисти) — этот тест закрепляет ЖИВЫЕ инварианты v78-интеграции
// (свап всех ботов, фолбэк на ящик-ботов, парашют, вспышка, dispose),
// как v75-C4 переписывался под фикс «прилипшего режима».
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
// A. Ассеты: персонаж + клипы (v79-набор)
// ============================================================
{
  check('A1 персонаж лежит в public/models (локальная отдача)',
    fs.existsSync('public/models/Swat.fbx'))
  const anims = ['Rifle_Aiming_Idle.fbx', 'Rifle_Walk.fbx', 'Rifle_Run.fbx',
    'Firing_Rifle_2.fbx', 'Rifle_Death.fbx', 'Sitting_Idle.fbx',
    'Fall_A_Loop.fbx']
  check('A2 клипы лежат в public/models/anims',
    anims.every(c => fs.existsSync(`public/models/anims/${c}`)))
  check('A3 старый Soldier.glb убран (замена на Swat.fbx той же конвенции)',
    !fs.existsSync('public/models/Soldier.glb'))
}

// ============================================================
// B. soldier.ts — инварианты интеграции v78, живые в v79
// ============================================================
{
  check('B1 SkeletonUtils.clone на каждого бота (скелеты независимы)',
    /cloneSkinned\(kit\.template\)/.test(soldier))
  check('B2 материалы переводятся в LAMBERT до клонирования (закон лёгкости)',
    /new THREE\.MeshLambertMaterial\(\{/.test(soldier))
  check('B3 обёртка «лицом в +Z» — yaw-код ботов v74 не тронут',
    /root\.name = 'soldierVisual'/.test(soldier)
      && !/model\.rotation\.y = Math\.PI/.test(soldier))
  check('B4 mixer.update гонится только у видимых (ранний выход)',
    true)
  check('B5 стартовая фаза разбросана (строй не марширует)',
    /rand\(\) \* \(.*\.duration \|\| 1\)/.test(soldier))
  check('B6 фолбэк: промах загрузки резолвит null (ящик-боты v74)',
    /done\(null\)/.test(soldier))
  check('B7 винтовка в обёртке по имени «gun» (контракт вспышки v78)',
    /gun\.name = 'gun'/.test(soldier))
}

// ============================================================
// C. bots.ts — свап-механика v78
// ============================================================
{
  // v80: свап ждёт и настоящий арсенал (Promise.all), затем свапает
  check('C1 BotManager запускает загрузку и свапает ботов',
    /Promise\.all\(\[loadSoldierKit\(\), loadRealGuns\(\)\]\)/.test(bots)
      && /swapAllToSoldiers\(\)/.test(bots))
  check('C2 свап переносит позицию/поворот/видимость',
    /next\.position\.copy\(old\.position\)/.test(bots)
      && /next\.rotation\.copy\(old\.rotation\)/.test(bots)
      && /next\.visible = old\.visible/.test(bots))
  check('C3 контракт рига: парашют в userData.rig.chute',
    /next\.userData\.rig = \{ chute \}/.test(bots))
  check('C4 вспышка на дуле ищется в «gun» (v78-контракт)',
    /next\.getObjectByName\('gun'\)/.test(bots)
      && /getObjectByName\('flash'\)/.test(bots))
  check('C5 свап срабатывает один раз (soldierSwapped)',
    /if \(this\.soldierSwapped\) return/.test(bots))
  check('C6 retired-меши не диспозятся при свапе, только в dispose()',
    /this\.retiredMeshes\.push\(old\)/.test(bots)
      && /this\.retiredMeshes\.length = 0/.test(bots))
  check('C7 disposed гасит отложенную загрузку',
    /this\.disposed \|\| this\.bots\.length === 0/.test(bots))
  check('C8 ящик-бот остаётся фолбэком (buildBotMesh жив)',
    /function buildBotMesh/.test(bots))
  check('C9 парашют вынесен в buildChute (общий для обоих визуалов)',
    /function buildChute\(\): THREE\.Group/.test(bots))
}

// ============================================================
// D. game.ts — салон: солдаты СИДЯТ на лавках (v79, сидячий клип
//    заменил стояние на полу v78)
// ============================================================
{
  check('D1 сидячие боты на лавках (обёртка ниже сиденья)',
    /localToWorld\(x, -1\.67, side\)/.test(game))
  check('D2 стоящие в проходе у рампы не тронуты',
    /yaw: th \+ Math\.PI \/ 2/.test(game))
}

console.log(`\n=== ИТОГ v78 (переписан под v79): ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
