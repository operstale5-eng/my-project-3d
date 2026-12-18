#!/usr/bin/env python3
"""v249_3_sfview_build.py — сборка лёгкой страницы проверки расстановки
(scripts/sfview/). Полный рендер игры под swiftshader в песочнице 4 ГБ
падает по OOM (main-процесс chromium 2.6 ГБ на 25-й секунде), поэтому
страница грузит ТОЛЬКО мир (buildWorld) и кит мировых моделей, а код
расстановки берётся ИЗ game.ts ДОСЛОВНО (кусок от «const ENTERABLE» до
регистрации коллайдеров) — тот же putW, те же координаты, тот же паспорт.
  python -I scripts/v249_3_sfview_build.py   → scripts/sfview/dist/"""
import os
import re
import subprocess

R = '/home/z/my-project'
G = open(f'{R}/src/lib/game/game.ts', encoding='utf-8').read().split('\n')
i0 = next(i for i, l in enumerate(G) if "const ENTERABLE = new Set(['dacha_sf'" in l)
i1 = next(i for i, l in enumerate(G) if 'if (lateCols.length) {' in l and i > i0)
block = '\n'.join(G[i0:i1])
assert ').__sf249_3 = sfList' not in block
block = re.sub(r'\bthis\.', 'host.', block)
m0 = next(i for i, l in enumerate(G) if l.startswith('function mulberryRandom(seed: number)'))
m1 = next(i for i in range(m0 + 1, len(G)) if G[i] == '}')
mulberry = '\n'.join(G[m0:m1 + 1])

head = """// АВТОГЕНЕРИРОВАНО scripts/v249_3_sfview_build.py из game.ts — не править руками
import * as THREE from 'three'
import { terrainHeight, NATURE_SPOTS, BUSH_SPOTS, FISHING_SPOTS, ICICLE_HOMES, collidersNear, waterSurfaceAt, ROAD_AXES, distToSeg2D, TOWNS_LAYOUT, type WorldData } from '../../src/lib/game/world'
import { isWinter } from '../../src/lib/game/winter'
import { addCollidersToGrid } from '../../src/lib/game/physics'
import { buildWorldProp, getWorldPropClip } from '../../src/lib/game/props'

export type Host = {
  scene: THREE.Scene
  world: WorldData
  xmasTrees: { x: number; z: number; h: number; g: THREE.Group }[]
  pumpjackMixer: THREE.AnimationMixer | null
  sfMixers: THREE.AnimationMixer[]
  sfFlyers: { obj: THREE.Object3D; cx: number; cz: number; y: number; r: number; w: number; ph: number; face: number }[]
  sfT: number
  rand: () => number
}

"""
tail = """
  return sfList
}
"""
os.makedirs(f'{R}/scripts/sfview', exist_ok=True)
open(f'{R}/scripts/sfview/block.ts', 'w', encoding='utf-8').write(head + mulberry + '\n\nexport function placeAll(host: Host) {\n  const meshY = host.world.meshHeight\n' + block + tail)
print(f'block.ts: строки game.ts {i0 + 1}–{i1}, {i1 - i0} строк')

os.makedirs(f'{R}/scripts/sfview/dist', exist_ok=True)
r = subprocess.run([f'{R}/node_modules/.bin/esbuild', f'{R}/scripts/sfview/main.ts', '--bundle', '--format=esm',
                    '--platform=browser', '--target=es2022', f'--outfile={R}/scripts/sfview/dist/main.js',
                    '--log-level=warning', '--define:process.env.NODE_ENV="production"'], capture_output=True, text=True)
print('esbuild', r.returncode, (r.stderr or '')[-1500:])
link = f'{R}/scripts/sfview/dist/models'
if not os.path.islink(link):
    os.symlink(f'{R}/public/models', link)
print('dist:', os.listdir(f'{R}/scripts/sfview/dist'), os.path.getsize(f'{R}/scripts/sfview/dist/main.js') // 1024, 'КБ')
