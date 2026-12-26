#!/usr/bin/env python3
"""v249_3_texcut.py — урезание текстур докачанных моделей v249.3.
Аудит (v249_3_texmem.py): 39 моделей несут ~4.9 ГБ декодированных
текстур (2048² на КАЖДЫЙ материал: у скамейки 9 штук, у ножа 6) —
это тот же «вылет в любой момент», что чинили в v249.2 (переполнение
видеопамяти). Политика: близкие к игроку — 1024, остальное — 512.
Пайплайн на уже обработанных GLB: resize → optimize (draco для статики,
только webp для анимированных). python -I scripts/v249_3_texcut.py [key ...]"""
import json
import os
import struct
import subprocess
import sys
import time

G = '/home/z/my-project/node_modules/.bin/gltf-transform'
M = '/home/z/my-project/public/models'
TMP = '/tmp/v249_3t'
os.makedirs(TMP, exist_ok=True)

# key: (каталог, макс. сторона текстуры)
SPEC = {
    # 1024 — рассматриваются вблизи
    'residential_old': ('buildings', 1024), 'gas_station_soviet': ('buildings', 1024),
    'shop_soviet': ('buildings', 1024), 'carousel_xmas': ('buildings', 1024),
    'garages_soviet': ('buildings', 1024), 'vault_door': ('buildings', 512),
    'bus_stop_soviet': ('props', 512), 'ski_gondola_station': ('buildings', 1024),
    'furniture_soviet': ('props', 1024), 'dnepr_sidecar': ('vehicles', 1024),
    'an2': ('vehicles', 1024), 'fisher_boat': ('vehicles', 512),
    'fire_lookout': ('buildings', 1024), 'park_bench': ('props', 512),
    'industrial_set': ('props', 512),
    # 512 — дальние/мелкие
    'xmas_tree_decorated': ('nature', 512), 'icicles': ('nature', 512), 'snow_pile': ('nature', 512),
    'rock_snow': ('nature', 512), 'amanita': ('nature', 512), 'snow_bush': ('nature', 512),
    'grain_elevator': ('buildings', 512), 'old_pier': ('buildings', 512),
    'substation_soviet': ('buildings', 512), 'farm_set': ('props', 512), 'snowman': ('props', 512),
    'traffic_cones': ('props', 512), 'paramotor': ('vehicles', 512),
    'raven': ('fauna', 512), 'seagull': ('fauna', 512), 'fox_standing': ('fauna', 512),
    'backpack_soviet': ('items', 512), 'flashlight_soviet': ('items', 512), 'knife_hunting': ('items', 512),
    'landmine': ('items', 512), 'fishing_rod': ('items', 512), 'drone': ('fauna', 512),
    # v249.3: СТАРЫЕ мировые модели с текстурами 2048² (аудит
    # v249_3_texmem_props.py: 16 моделей = 2.6 ГБ из 3.5 ГБ бюджета кита)
    'lighthouse': ('buildings', 1024), 'water_tower': ('buildings', 1024),
    'radio_tower': ('buildings', 1024), 'watch_tower': ('buildings', 1024),
    'pumpjack': ('buildings', 1024), 'hangar': ('buildings', 1024),
    'log_cabin': ('buildings', 1024), 'soviet_dacha': ('buildings', 1024),
    'excavator': ('vehicles', 1024), 'snowmobile': ('vehicles', 1024), 'handcar': ('vehicles', 1024),
    'container': ('props', 1024), 'fence_po2': ('props', 1024), 'beach_kit': ('props', 1024),
    'oil_barrel': ('props', 1024), 'pike': ('fauna', 1024),
}


def animated(path):
    d = open(path, 'rb').read()
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl].decode('utf-8'))
    return bool(j.get('animations')) or bool(j.get('skins'))


def run(*args):
    r = subprocess.run(args, capture_output=True, text=True)
    return r.returncode == 0, (r.stderr or r.stdout)[-300:]


keys = sys.argv[1:] or sorted(SPEC)
t0 = time.time()
for k in keys:
    d, mx = SPEC[k]
    src = f'{M}/{d}/{k}.glb'
    if not os.path.exists(src):
        print('[нет]', k)
        continue
    done = open(src + '.done').read().strip() if os.path.exists(src + '.done') else ''
    if f'tex={mx}' in done:
        print('[готово]', k)
        continue
    anim = animated(src)
    before = os.path.getsize(src)
    tmp = f'{TMP}/{k}.glb'
    ok, err = run(G, 'resize', src, tmp, '--width', str(mx), '--height', str(mx))
    if not ok:
        print(f'[RESIZE FAIL] {k}: {err[:120]}')
        continue
    out = f'{TMP}/{k}.out.glb'
    args = [G, 'optimize', tmp, out, '--texture-compress', 'webp']
    if not anim:
        args += ['--compress', 'draco']
    ok, err = run(*args)
    if not ok and not anim:
        ok, err = run(G, 'optimize', tmp, out, '--texture-compress', 'webp')
    if not ok:
        print(f'[OPTIMIZE FAIL] {k}: {err[:120]}')
        continue
    os.replace(out, src)
    open(src + '.done', 'w').write(f'{done} tex={mx}')
    print(f'[ok{"-anim" if anim else ""}] {k:22} {mx:4d}  {before / 1048576:6.2f} → {os.path.getsize(src) / 1048576:6.2f} МБ', flush=True)
print(f'=== {time.time() - t0:.0f} с ===')
