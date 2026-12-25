// v235_logic_test.mjs — проверка ИСПРАВЛЕННОЙ логики lootglb.ts (v235.1) в Node:
// бандлится настоящий src/lib/game/lootglb.ts (esbuild, three настоящий),
// загрузчик GLB подменён заглушкой — «загрузку» завершает тест.
// Запуск: node scripts/v235_logic_test.mjs   (exit 0 — все проверки прошли)
import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = '/home/z/my-project'
const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(ROOT, '.tools', 'logic_test.mjs')

await build({
  entryPoints: [path.join(HERE, 'v235_logic_entry.ts')],
  bundle: true, platform: 'node', format: 'esm', outfile: OUT, logLevel: 'error',
  plugins: [{
    name: 'stub-gltf-loaders',
    setup(b) {
      b.onResolve({ filter: /\/gltfLoaders$/ }, () => ({ path: path.join(HERE, 'v235_logic_stub.ts') }))
    },
  }],
})

const { THREE, pending, lootGlbModel, onLootGlbsLoaded, refreshLootGlb } = await import(OUT)
const lines = []
let failed = 0
const check = (name, ok, info = '') => {
  if (!ok) failed++
  const s = (ok ? 'OK   ' : 'FAIL ') + name + (info ? '   [' + info + ']' : '')
  lines.push(s); console.log(s)
}
const f = n => n.toFixed(3)
const boxScene = (w, h, d) => {
  const g = new THREE.Group()
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d)))
  return g
}
const finish = (url, scene) => {
  const p = pending.find(x => x.url === url)
  if (!p) throw new Error('не было запроса ' + url)
  p.ok({ scene })
}

// --- 1. ленивая загрузка, один запрос на ключ ---
let calls = 0
onLootGlbsLoaded(() => { calls++ })
check('до загрузки lootGlbModel → null (звавший рисует фолбэк)', lootGlbModel('vest') === null)
check('запрошен ровно один файл', pending.length === 1 && pending[0].url === '/models/items/vest.glb', pending.map(p => p.url).join())
lootGlbModel('vest')
check('повторный вызов не дублирует запрос', pending.length === 1)

// --- 2. оповещение после КАЖДОЙ загрузки (в v235 — только после первой) ---
finish('/models/items/vest.glb', boxScene(2, 3, 1))
check('после 1-й загрузки слушатель вызван 1 раз', calls === 1, 'calls=' + calls)
lootGlbModel('helmet')
finish('/models/items/helmet.glb', boxScene(1, 1, 1))
check('после 2-й загрузки слушатель вызван ЕЩЁ раз (итого 2)', calls === 2, 'calls=' + calls)
let late = 0
onLootGlbsLoaded(() => { late++ })
check('слушатель, подписанный после загрузок, вызывается сразу', late === 1)

// --- 3. клон на каждый предмет (в v235 возвращался общий узел кэша) ---
const a = lootGlbModel('vest'), b = lootGlbModel('vest')
check('после загрузки модель не null', !!a && !!b)
check('каждый вызов даёт НОВЫЙ узел (a !== b)', a !== b)
check('служебное имя lootglb_vest', a.name === 'lootglb_vest' && b.name === 'lootglb_vest', a.name)
a.position.x = 5
check('сдвиг одного клона не двигает другой', b.position.x === 0 && a.position.x === 5)

// --- 4. нормировка: наибольшая сторона = h, низ на y=0 (+lift) ---
lootGlbModel('firstaid')
finish('/models/items/first_aid_box.glb', boxScene(2, 3, 1))
const fa = lootGlbModel('firstaid')
const bb = new THREE.Box3().setFromObject(fa)
const sz = bb.getSize(new THREE.Vector3())
check('аптечка: наибольшая сторона = 0.30 м', Math.abs(Math.max(sz.x, sz.y, sz.z) - 0.30) < 1e-6, [sz.x, sz.y, sz.z].map(f).join(' × '))
check('аптечка: низ модели на y=0', Math.abs(bb.min.y) < 1e-6, 'min.y=' + f(bb.min.y))
const vb = new THREE.Box3().setFromObject(b)
check('жилет (rot + lift): низ модели на y=0.02', Math.abs(vb.min.y - 0.02) < 1e-6, 'min.y=' + f(vb.min.y))
const vs = vb.getSize(new THREE.Vector3())
check('жилет: габарит в пределах 0.38–0.46 м', Math.max(vs.x, vs.y, vs.z) > 0.37 && Math.max(vs.x, vs.y, vs.z) < 0.47, [vs.x, vs.y, vs.z].map(f).join(' × '))

// --- 5. замена фолбэка в держателе (как refreshMassLoot в loot.ts) ---
const holder = new THREE.Group()
const fb = new THREE.Group(); fb.name = 'lootfb'
holder.add(fb)
const nm = refreshLootGlb('vest', holder)
check('refresh вернул GLB-узел', !!nm)
holder.add(nm)
check('фолбэк удалён из держателя', !holder.children.includes(fb))
check('в держателе ровно один ребёнок — GLB', holder.children.length === 1 && holder.children[0].name === 'lootglb_vest', holder.children.map(c => c.name).join())
check('повторный refresh → null и без дублей', refreshLootGlb('vest', holder) === null && holder.children.length === 1)
const h2 = new THREE.Group()
const fb2 = new THREE.Group(); fb2.name = 'lootfb'
h2.add(fb2)
check('refresh незагруженного ключа → null, фолбэк на месте', refreshLootGlb('grenade', h2) === null && h2.children.length === 1)

// --- 6. 300 предметов одного вида: 300 разных узлов, кэш не расходится ---
const many = Array.from({ length: 300 }, () => lootGlbModel('vest'))
check('300 вызовов → 300 разных узлов', new Set(many).size === 300)
check('кэш не выдаёт сам себя наружу', lootGlbModel('vest') !== lootGlbModel('vest'))

const verdict = failed === 0 ? `ВСЕ ${lines.length} ПРОВЕРОК ПРОЙДЕНЫ` : `ПРОВАЛОВ: ${failed} из ${lines.length}`
console.log(verdict)
;(await import('node:fs')).writeFileSync(path.join(ROOT, 'download', 'v235_тест_логики.txt'),
  'ТЕСТ ЛОГИКИ lootglb.ts (v235.1) — настоящий модуль, Node + three\n' + lines.join('\n') + '\n\n' + verdict + '\n')
process.exit(failed === 0 ? 0 : 1)
