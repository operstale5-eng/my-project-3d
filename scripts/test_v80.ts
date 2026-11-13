// test_v80.ts — «СТВОЛЫ КАК В РЕАЛЕ»: настоящее оружие (Quaternius,
// CC0) вместо процедурных боксов.
// A. ассеты: 19 GLB в public/models/weapons (глава 'glTF', размеры)
// B. конверсия: испечённый прототип = 1 меш + 1 Lambert(vertexColors),
//    дуло в -Z, длина = weaponLength(id), цвета материалов в вершинах
// C. контракт buildWeaponModel: клон делит геометрию, флеш-материал
//    клонируется на экземпляр, userData.realGun передаётся
// D. раскладка: каждый REAL id — существующее WEAPONS id
// E. фолбэк: мачете/арбалет/РПГ/бинокль — процедурные (не задеты)
// F. модули: applyAttachments на реальном стволе (якоря от геометрии)
// G. Node: loadRealGuns → false (браузерный путь), играется процедурный
// H. проводка: game.ts запускает, player/loot подписаны, bots ждёт
import * as fs from 'fs'
import * as THREE from 'three'
import {
  buildRealGunFromData, installRealGun, buildWeaponModel, weaponLength,
  realGunIds, realGunsReady, loadRealGuns, applyAttachments, hasFlash,
} from '../src/lib/game/weapons3d'
import { WEAPONS } from '../src/lib/game/constants'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'OK' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)
}

async function main() {
  const srcW = fs.readFileSync('src/lib/game/weapons3d.ts', 'utf8')
  const srcPlayer = fs.readFileSync('src/lib/game/player.ts', 'utf8')
  const srcLoot = fs.readFileSync('src/lib/game/loot.ts', 'utf8')
  const srcBots = fs.readFileSync('src/lib/game/bots.ts', 'utf8')
  const srcGame = fs.readFileSync('src/lib/game/game.ts', 'utf8')

  // ============================================================
  // A. Ассеты: 19 стволов Quaternius (CC0)
  // ============================================================
  const ids = realGunIds()
  check('A1 раскладка ровно на 19 стволов', ids.length === 19, `${ids.length}`)
  check('A2 каждый id — существующее оружие игры',
    ids.every(i => WEAPONS[i] != null))
  let totalKB = 0, allOk = true
  for (const id of ids) {
    const p = `public/models/weapons/${id}.glb`
    if (!fs.existsSync(p)) { allOk = false; continue }
    const buf = fs.readFileSync(p)
    totalKB += buf.length / 1024
    if (buf.slice(0, 4).toString('ascii') !== 'glTF') allOk = false
    if (buf.length < 20_000 || buf.length > 400_000) allOk = false
  }
  check('A3 все 19 GLB на месте, валидные, по 20-400 КБ', allOk)
  check('A4 весь арсенал ~1.6 МБ (локальная отдача, быстрее Swat.fbx)',
    totalKB > 800 && totalKB < 3000, `${totalKB.toFixed(0)} КБ`)

  // ============================================================
  // B. Конверсия GLB → игровой прототип (репрезентативные 6)
  // ============================================================
  const probeIds = ['akm', 'm416', 'awm', 'p92', 's686', 'uzi']
  const protos = new Map<string, THREE.Group>()
  for (const id of probeIds) {
    const buf = fs.readFileSync(`public/models/weapons/${id}.glb`)
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
    const proto = await buildRealGunFromData(id, ab)
    const tag = `B[${id}]`
    if (!proto) { check(`${tag} прототип собрался`, false); continue }
    protos.set(id, proto)
    check(`${tag} прототип собрался (GLTFLoader.parse в Node)`, true)
    check(`${tag} метка realGun`, proto.userData.realGun === true)
    const mesh = proto.getObjectByName('merged') as THREE.Mesh | null
    check(`${tag} один меш 'merged' (1 draw call на ствол)`,
      !!mesh && mesh.parent === proto
      && proto.children.filter(c => (c as THREE.Mesh).isMesh && c.name !== 'flash').length === 1)
    const mat = mesh?.material as THREE.Material | THREE.Material[] | undefined
    const m0 = Array.isArray(mat) ? mat[0] : mat
    check(`${tag} ЕДИНЫЙ Lambert(vertexColors) — цензус Standard не растёт`,
      !!m0 && (m0 as THREE.MeshLambertMaterial).isMeshLambertMaterial === true
      && (m0 as THREE.MeshLambertMaterial).vertexColors === true
      && !Array.isArray(mat))
    // геометрия: контракт дула/длины/центра
    const g = mesh?.geometry as THREE.BufferGeometry | undefined
    if (g) {
      g.computeBoundingBox()
      const bb = g.boundingBox!
      const L = weaponLength(id)
      const spanZ = bb.max.z - bb.min.z
      check(`${tag} длина = weaponLength(${L} м)`,
        Math.abs(spanZ - L) < 0.05, `${spanZ.toFixed(3)}`)
      check(`${tag} дуло в -Z (приклад в +Z)`,
        Math.abs(bb.min.z + L / 2) < 0.04 && bb.min.z < 0,
        `zmin=${bb.min.z.toFixed(3)}`)
      check(`${tag} центрирован по X/Y (в руках бота — ось на кистях)`,
        Math.abs((bb.max.x + bb.min.x) / 2) < 0.03
        && Math.abs((bb.max.y + bb.min.y) / 2) < 0.03)
      check(`${tag} габарит по высоте/ширине разумный`,
        (bb.max.y - bb.min.y) > 0.04 && (bb.max.y - bb.min.y) < 0.6
        && (bb.max.x - bb.min.x) < 0.5,
        `y=${(bb.max.y - bb.min.y).toFixed(3)} x=${(bb.max.x - bb.min.x).toFixed(3)}`)
      const tris = (g.index ? g.index.count : g.attributes.position.count) / 3
      check(`${tag} лёгкий: трис в рамках (замер Quaternius ~0.5к)`,
        tris > 100 && tris < 2500, `${Math.round(tris)}`)
      // цвета материалов запечены в вершины
      const col = g.attributes.color as THREE.BufferAttribute | undefined
      let distinct = 0
      if (col) {
        const set = new Set<string>()
        for (let i = 0; i < col.count; i += 7) {
          set.add(`${col.getX(i).toFixed(2)},${col.getY(i).toFixed(2)},${col.getZ(i).toFixed(2)}`)
          if (set.size > 30) break
        }
        distinct = set.size
      }
      check(`${tag} цвета материалов запечены (>=3 разных)`,
        distinct >= 3, `${distinct} цветов`)
    }
    check(`${tag} вспышка на дуле (контракт v74)`,
      proto.getObjectByName('flash') != null && hasFlash(id))
  }

  // ============================================================
  // C. Контракт buildWeaponModel с реальным прототипом в кэше
  // ============================================================
  const akmProto = protos.get('akm')
  if (akmProto) {
    installRealGun('akm', akmProto)
    const m = buildWeaponModel('akm')
    check('C1 buildWeaponModel отдаёт реальный ствол', m.userData.realGun === true)
    const pm = akmProto.getObjectByName('merged') as THREE.Mesh
    const cm = m.getObjectByName('merged') as THREE.Mesh
    check('C2 клон ДЕЛИТ геометрию (29 ботов = 1 буфер)',
      cm.geometry === pm.geometry)
    const pf = akmProto.getObjectByName('flash') as THREE.Mesh
    const cf = m.getObjectByName('flash') as THREE.Mesh
    check('C3 флеш-материал клонируется на экземпляр (opacity свой)',
      cf.material !== pf.material)
    check('C4 имя модели weapon_akm (лут/боты ищут по имени)',
      m.name === 'weapon_akm')
    // модули на реальном стволе: якоря от геометрии
    applyAttachments(m, ['reddot', 'suppressor'])
    const atts = m.getObjectByName('atts')
    check('C5 модули садятся на настоящий ствол (якоря от bbox)',
      !!atts && atts.children.length >= 3, `${atts?.children.length ?? 0} мешей`)
    const bb = cm.geometry.boundingBox ?? (cm.geometry.computeBoundingBox(), cm.geometry.boundingBox!)
    const reddotTop = atts ? Math.max(...atts.children.map(c => c.position.y)) : 0
    check('C6 коллиматор НАД ресивером (не в теле)',
      reddotTop > bb.max.y - 0.02, `rail>${bb.max.y.toFixed(3)}`)
  } else {
    check('C-блок пропущен (прототип akm не собрался)', false)
  }

  // ============================================================
  // D/E. Фолбэк: процедурные не задеты
  // ============================================================
  for (const id of ['machete', 'crossbow', 'rpg7', 'binoc', 'flare']) {
    const m = buildWeaponModel(id)
    check(`D1 [${id}] остался процедурным (аналога в паке нет)`,
      !m.userData.realGun && m.children.length > 0)
  }
  check('D2 fists жив (базовый viewmodel)',
    !buildWeaponModel('fists').userData.realGun)
  const uk = buildWeaponModel('nosuchgun')
  check('D3 неизвестный id → фолбэк m416, игра не падает',
    !!uk && !uk.userData.realGun)

  // ============================================================
  // G. Node: браузерная загрузка выключена
  // ============================================================
  const nodeNo = await loadRealGuns()
  check('G1 loadRealGuns в Node → false (процедурный путь юнит-тестов)',
    nodeNo === false && realGunsReady() === false)
  let fired = false
  const { onRealGunsLoaded } = await import('../src/lib/game/weapons3d')
  onRealGunsLoaded(() => { fired = true })
  check('G2 onRealGunsLoaded в Node не стреляет (не кидает колбэки)',
    fired === false)

  // ============================================================
  // H. Проводка: запуск/подписки/свап
  // ============================================================
  check('H1 game.ts запускает loadRealGuns() при создании игрока',
    /loadRealGuns\(\)/.test(srcGame) && /import \{ loadRealGuns \}/.test(srcGame))
  check('H2 player.ts: подписка onRealGunsLoaded + сброс кэша вьюмодели',
    /onRealGunsLoaded\(\(\) => this\.refreshWeaponModels\(\)\)/.test(srcPlayer)
    && /private refreshWeaponModels\(\)/.test(srcPlayer))
  check('H3 loot.ts: подписка + пересборка лежащего оружия',
    /onRealGunsLoaded\(\(\) => this\.refreshWeaponLoot\(\)\)/.test(srcLoot)
    && /private refreshWeaponLoot\(\)/.test(srcLoot))
  check('H4 bots.ts: свап солдат ждёт настоящий арсенал (Promise.all)',
    /Promise\.all\(\[loadSoldierKit\(\), loadRealGuns\(\)\]\)/.test(srcBots))
  check('H5 weapons3d: фолбэк-структура — fetch только в браузере',
    /typeof window === 'undefined'/.test(srcW))
  check('H6 один Lambert на весь арсенал (не Standard)',
    /new THREE\.MeshLambertMaterial\(\{ vertexColors: true/.test(srcW))

  console.log(`\n=== test_v80: ${pass} OK, ${fail} FAIL ===`)
  if (fail > 0) process.exitCode = 1
}

main().catch(e => { console.error('CRASH', e); process.exitCode = 1 })
