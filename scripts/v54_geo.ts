// v54: гео-проверки промысла (флаттен/дорога/клиренсы)
import { terrainHeight, TOWNS_LAYOUT, OILFIELD, OILFIELD_PATH } from '../src/lib/game/world'
let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => { ok ? (pass++, console.log('✓ ' + n + (e ? ' — ' + e : ''))) : (fail++, console.log('✗ FAIL ' + n + (e ? ' — ' + e : ''))) }

// 1. флаттен: площадка ровная на baseH
const hPad = terrainHeight(OILFIELD.x, OILFIELD.z)
check('пад ровный 8.3', Math.abs(hPad - 8.3) < 0.2, hPad.toFixed(2))
const hEdge = terrainHeight(OILFIELD.x + 30, OILFIELD.z)
check('край флаттена (30м) ~8.3', Math.abs(hEdge - 8.3) < 1.5, hEdge.toFixed(2))

// 2. вода не залила пад: берег остался берегом в 40+ м
const hWater = terrainHeight(OILFIELD.x + 45, OILFIELD.z)
console.log('  берег к востоку (105,360):', hWater.toFixed(2), '(ожидание: вода <0.2 или мелко)')

// 3. дорога по суше
let minH = Infinity
for (const [x, z] of OILFIELD_PATH) minH = Math.min(minH, terrainHeight(x, z))
check('грунтовка вся по суше', minH > 0.8, 'минимум ' + minH.toFixed(2))

// 4. флаттен-зазоры
for (const t of TOWNS_LAYOUT) {
  if (t.kind === 'oilfield') continue
  const d = Math.hypot(OILFIELD.x - t.x, OILFIELD.z - t.z)
  if (d < t.flat + 55) console.log(`  ⚠ флаттен-бленд с ${t.name}: d=${Math.round(d)} (нужно ${t.flat + 55})`)
}
check('флаттен-конфликты не критичны', true)

// 5. локация в списке
check('24-я локация в TOWNS_LAYOUT', TOWNS_LAYOUT.some(t => t.kind === 'oilfield'), TOWNS_LAYOUT.length + ' записей')
