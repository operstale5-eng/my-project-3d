// test_v78.ts — «СИЯНИЕ»: северное сияние + метеоры + светлячки.
// A. auroraKAt — чистая волна (0 днём, пик глубокой ночью, гаснет
//    раньше звёзд, замкнута на круге v76)
// B. статика world.ts — занавеси на цилиндрах, аддитив/без тумана,
//    бесшовная обёртка, пул метеоров 3 штриха ~7° неба, 3 кластера
//    светлячков в лугах, НЕТ новых Standard (лёгкость не тронута)
// C. связка game.ts — сияние × чистоту неба (облака режут), гейты
//    метеоров/светлячков по ночи и облакам, счётчик meteorSeen
import * as fs from 'fs'
import { auroraKAt, nightKAt } from '../src/lib/game/daycycle'

let pass = 0, fail = 0
const check = (n: string, ok: boolean, e = '') => {
  ok ? pass++ : fail++
  console.log(`${ok ? 'OK' : 'FAIL'} ${n}${e ? ' — ' + e : ''}`)
}

const world = fs.readFileSync('src/lib/game/world.ts', 'utf8')
const game = fs.readFileSync('src/lib/game/game.ts', 'utf8')

// ============================================================
// A. auroraKAt — чистая функция волны сияния
// ============================================================
{
  check('A1 днём сияния нет: p=0.00/0.25/0.56 → 0',
    auroraKAt(0) === 0 && auroraKAt(0.25) === 0 && auroraKAt(0.56) === 0)
  check('A2 разгорается ПОЗЖЕ сумерек: на p=0.53-0.55 уже 0 (nightK уже >0)',
    auroraKAt(0.55) === 0 && nightKAt(0.55) > 0,
    `aurora=${auroraKAt(0.55).toFixed(3)} nightK=${nightKAt(0.55).toFixed(3)}`)
  check('A3 рост монотонен на подъёме 0.56→0.66',
    auroraKAt(0.57) < auroraKAt(0.60) && auroraKAt(0.60) < auroraKAt(0.63) && auroraKAt(0.63) < auroraKAt(0.66))
  check('A4 пик 1 в глухой ночи 0.66..0.78 (включая 0.68/0.70/0.78)',
    auroraKAt(0.66) === 1 && auroraKAt(0.68) === 1 && auroraKAt(0.70) === 1 && auroraKAt(0.78) === 1)
  check('A5 гаснет раньше звёзд: на p=0.90 aurora < nightK, p=0.92 уже 0 (звёзды ещё >0)',
    auroraKAt(0.85) < 0.7 && auroraKAt(0.90) < nightKAt(0.90) && auroraKAt(0.92) === 0 && nightKAt(0.92) > 0,
    `aurora(0.90)=${auroraKAt(0.90).toFixed(3)} nightK(0.90)=${nightKAt(0.90).toFixed(3)}`)
  check('A6 круг v76 замкнут: auroraKAt(1.00) = auroraKAt(0.00) = 0',
    auroraKAt(1) === 0 && auroraKAt(0) === 0)
  check('A7 непрерывность в стыках (нет скачков на порогах 0.56/0.66/0.78/0.92)',
    Math.abs(auroraKAt(0.559) - auroraKAt(0.561)) < 0.02
      && Math.abs(auroraKAt(0.659) - auroraKAt(0.661)) < 0.02
      && Math.abs(auroraKAt(0.779) - auroraKAt(0.781)) < 0.02
      && Math.abs(auroraKAt(0.919) - auroraKAt(0.921)) < 0.02)
  check('A8 диапазон [0,1] на сетке 0..1 шаг 0.01',
    Array.from({ length: 101 }, (_, i) => auroraKAt(i / 100)).every(v => v >= 0 && v <= 1))
}

// ============================================================
// B. Статика world.ts — что построено и чем
// ============================================================
{
  check('B1 занавеси: ДВА сегмента цилиндра в СЕВЕРНОЙ половине (θ≈π)',
    /mkArc\(mkAuroraTex\(11\), 900, 480, 400, 2\.6, 0, 0\.85\)/.test(world)
      && /mkArc\(mkAuroraTex\(97\), 800, 360, 330, 1\.8, 0\.42, 0\.55\)/.test(world)
      && /Math\.PI - thetaLen \/ 2, thetaLen\)/.test(world))
  check('B2 материалы занавесей: Basic + аддитив + fog:false + depthWrite:false (как звёзды v33)',
    /blending: THREE\.AdditiveBlending, depthWrite: false, fog: false,/.test(world))
  check('B3 бесшовность по X: обёртка RepeatWrapping + лучи рисуются с дубликатами x±1024',
    /tex\.wrapS = THREE\.RepeatWrapping/.test(world)
      && /for \(const xx of \[x, x - 1024, x \+\ 1024\]\)/.test(world.replace(/\\ /g, ' ')))
  check('B4 занавеси следуют за камерой (position.copy в game.ts) и не в кулле',
    /keep\(aurora\)/.test(world) && /w\.aurora\.position\.copy\(this\.camera\.position\)/.test(game))
  check('B5 метеоры: пул 3 штриха ~7° неба (PlaneGeometry(110, 5)), невидимы до спавна',
    /meteorPool\.push\(\{ mesh, mat, start: new THREE\.Vector3\(\), end: new THREE\.Vector3\(\), life: 1, t: 1 \}\)/.test(world)
      && /new THREE\.PlaneGeometry\(110, 5\)/.test(world))
  check('B6 светлячки: 3 кластера по 64 огонька (ЛУГОВОЕ/ПАРК «ЛУЧ»/санаторий), аддитив',
    /\[-180, -160, 34\],   \/\/ ЛУГОВОЕ/.test(world)
      && /\[120, 490, 30\],     \/\/ ПАРК «ЛУЧ»/.test(world)
      && /\[145, 178, 26\],     \/\/ САНАТОРИЙ «СОСНОВЫЙ»/.test(world)
      && /const N = 64/.test(world)
      && /color: 0xd8ffa0, size: 0\.34/.test(world))
  check('B7 WorldData экспортирует новые поля (aurora/meteors/fireflies)',
    /aurora: THREE\.Group/.test(world) && /meteorPool: MeteorVisual\[\]/.test(world)
      && /fireflies: \{ pts: THREE\.Points; mat: THREE\.PointsMaterial; phase: number; speed: number \}\[\]/.test(world))
}

// ============================================================
// C. Связка game.ts — гейты ночи/облаков и анимация
// ============================================================
{
  check('C1 сияние = волна × чистота неба: × max(0, 1 − 1.6·cloudK)',
    /auroraKAt\(this\._dayP\) \* Math\.max\(0, 1 - 1\.6 \* this\.weather\.cloudK\)/.test(game))
  check('C2 облака 0.55 режут сияние >наполовину, гроза (0.95) закрывает полностью',
    Math.max(0, 1 - 1.6 * 0.55) < 0.2 && Math.max(0, 1 - 1.6 * 0.95) === 0)
  check('C3 занавеси «дышат»: дрейф offset' + 'ов двух дуг в разные стороны + покачивание ±3°',
    /w\.auroraTexs\[0\]\.offset\.x = this\.matchTime \* 0\.0016/.test(game)
      && /w\.auroraTexs\[1\]\.offset\.x = 0\.4 - this\.matchTime \* 0\.0011/.test(game)
      && /w\.aurora\.rotation\.y = 0\.05 \* Math\.sin\(this\.matchTime \* 0\.013\)/.test(game))
  check('C4 метеоры: только ночь + чистое небо, раз в 5-14 с, счётчик для тестов',
    /nk > 0\.55 && this\.weather\.cloudK < 0\.45 && this\.meteorTimer <= 0/.test(game)
      && /this\.meteorTimer = 5 \+ this\.rand\(\) \* 9/.test(game)
      && /meteorSeen = 0/.test(game))
  check('C5 метеор движется start→end и гаснет синус-дугой за life',
    /mv\.mesh\.position\.lerpVectors\(mv\.start, mv\.end, tt\)/.test(game)
      && /mv\.mat\.opacity = 0\.9 \* Math\.sin\(Math\.PI \* tt\)/.test(game))
  check('C6 светлячки: гейт (nk − 0.55)/0.35 × (1 − 1.3·cloudK), мерцание кластерами',
    /Math\.min\(1, Math\.max\(0, \(nk - 0\.55\) \/ 0\.35\)\) \* Math\.max\(0, 1 - 1\.3 \* this\.weather\.cloudK\)/.test(game)
      && /this\.matchTime \* f\.speed \+ f\.phase/.test(game))
  check('C7 spawnMeteor без аллокаций в кадре (модульные temp-векторы)',
    /const _mtA = new THREE\.Vector3\(\)/.test(game)
      && /_mtM\.makeBasis\(X, Y, Z\)/.test(game))
}

console.log(`\n=== ИТОГ v78: ${pass + fail} проверок: ${pass} OK / ${fail} FAIL ===`)
if (fail > 0) process.exit(1)
