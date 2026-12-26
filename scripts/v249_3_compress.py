#!/usr/bin/env python3
"""v249_3_compress.py — сжатие докачанных SF-моделей sf_raw/v249_3 →
public/models/{nature,props,items,fauna,buildings,vehicles}.
Пайплайн v179/v249: текстуры >2048 → resize; статика с >60К трис →
simplify; статика → optimize (draco + webp); анимированные (есть
animations/skins) → ТОЛЬКО webp (Draco не дружит с morph/skin).
Повторный запуск пропускает уже обработанные (файл .done).
python -I scripts/v249_3_compress.py [key ...]"""
import json
import os
import struct
import subprocess
import sys
import time

G = '/home/z/my-project/node_modules/.bin/gltf-transform'
SRC = '/home/z/my-project/sf_raw/v249_3'
M = '/home/z/my-project/public/models'
TMP = '/tmp/v249_3c'
os.makedirs(TMP, exist_ok=True)

# key: каталог:коэффициент simplify ('' = авто по трисам, 'no' = без simplify)
SPEC = {
    'xmas_tree_decorated': 'nature:0.5',
    'icicles': 'nature:no',
    'snow_pile': 'nature:0.12',
    'rock_snow': 'nature:0.15',
    'amanita': 'nature:no',
    'snow_bush': 'nature:0.15',
    'residential_old': 'buildings:0.5',
    'fire_lookout': 'buildings:0.1',
    'carousel_xmas': 'buildings:no',      # анимированная — simplify нельзя
    'grain_elevator': 'buildings:0.4',
    'observatory': 'buildings:',
    'gas_station_soviet': 'buildings:',
    'garages_soviet': 'buildings:',
    'old_pier': 'buildings:no',
    'substation_soviet': 'buildings:',
    'shop_soviet': 'buildings:',
    'meteo_station': 'buildings:no',
    'ski_gondola_station': 'buildings:no',
    'vault_door': 'buildings:no',          # анимированная
    'bus_stop_soviet': 'props:no',
    'park_bench': 'props:no',
    'furniture_soviet': 'props:no',
    'industrial_set': 'props:no',
    'farm_set': 'props:no',
    'snowman': 'props:no',
    'traffic_cones': 'props:no',
    'dnepr_sidecar': 'vehicles:',
    'fisher_boat': 'vehicles:',
    'an2': 'vehicles:0.5',
    'paramotor': 'vehicles:no',
    'raven': 'fauna:no',
    'seagull': 'fauna:no',
    'fox_standing': 'fauna:',
    'boar_anim': 'fauna:no',               # 73 анимации
    'drone': 'fauna:no',
    'backpack_soviet': 'items:',
    'flashlight_soviet': 'items:no',
    'knife_hunting': 'items:no',
    'landmine': 'items:no',
    'fishing_rod': 'items:no',             # риггинг+анимация
}


def glb_json(path):
    d = open(path, 'rb').read()
    off = 0
    if d[16:20] == b'glTF':
        d = d[16:]
        off = 16
    jl = struct.unpack('<I', d[12:16])[0]
    return json.loads(d[20:20 + jl]), d, off


def run(*args):
    r = subprocess.run(args, capture_output=True, text=True)
    return r.returncode == 0, (r.stderr or r.stdout)[-300:]


def tex_max(js, d, hdr):
    """макс. сторона текстур (по PNG/JPEG/WebP заголовкам в BIN)"""
    bvs = js.get('bufferViews', [])
    bin_off = 20 + struct.unpack('<I', d[12:16])[0] + 8
    mx = 1
    for im in js.get('images', []):
        bv = bvs[im['bufferView']] if 'bufferView' in im else None
        if not bv:
            continue
        o = bin_off + bv.get('byteOffset', 0) + im.get('byteOffset', 0)
        t = d[o:o + 4096]
        if t[:8] == b'\x89PNG\r\n\x1a\n':
            mx = max(mx, *struct.unpack('>II', t[16:24]))
        elif t[:2] == b'\xff\xd8':
            i = 2
            while i + 9 < len(t):
                if t[i] != 0xff:
                    i += 1
                    continue
                if t[i + 1] in (0xc0, 0xc1, 0xc2):
                    mx = max(mx, *struct.unpack('>HH', t[i + 7:i + 11]))
                    break
                i += 2 + struct.unpack('>H', t[i + 2:i + 4])[0]
        elif t[:4] == b'RIFF' and t[8:12] == b'WEBP':
            k = t[12:16]
            if k == b'VP8X':
                mx = max(mx, int.from_bytes(t[24:27], 'little') + 1, int.from_bytes(t[27:30], 'little') + 1)
            elif k == b'VP8L':
                b = int.from_bytes(t[21:25], 'little')
                mx = max(mx, (b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1)
            elif k == b'VP8 ':
                w, h = struct.unpack('<HH', t[26:30])
                mx = max(mx, w & 0x3fff, h & 0x3fff)
    return mx


def process(key):
    spec = SPEC.get(key)
    if not spec:
        return f'[нет в SPEC] {key}'
    src = f'{SRC}/{key}.glb'
    out_dir, simp = spec.split(':')
    out = f'{M}/{out_dir}/{key}.glb'
    if os.path.exists(out + '.done'):
        return f'[готово] {key}'
    if not os.path.exists(src):
        return f'[нет сырья] {key}'
    os.makedirs(f'{M}/{out_dir}', exist_ok=True)
    try:
        js, d, hdr = glb_json(src)
    except Exception as e:  # noqa: BLE001
        return f'[битый JSON] {key}: {e}'
    if hdr:
        open(src, 'wb').write(d)          #repair двойного заголовка
    animated = bool(js.get('animations')) or bool(js.get('skins'))
    tris = 0
    accs = js.get('accessors', [])
    for m in js.get('meshes', []):
        for p in m.get('primitives', []):
            tris += (accs[p['indices']]['count'] if 'indices' in p else accs[p['attributes']['POSITION']]['count']) // 3
    tmax = tex_max(js, d, hdr)
    tmp = f'{TMP}/{key}.glb'
    open(tmp, 'wb').write(d)
    log = []
    if tmax > 2048:
        ok, err = run(G, 'resize', tmp, tmp, '--width', '2048', '--height', '2048')
        log.append('resize' if ok else f'RESIZE FAIL {err}')
    if simp == '' and not animated:
        simp = 'no' if tris < 60000 else ('0.5' if tris < 150000 else '0.35' if tris < 300000 else '0.2' if tris < 500000 else '0.15' if tris < 800000 else '0.1')
    if simp not in ('', 'no') and not animated:
        ok, err = run(G, 'simplify', tmp, tmp, '--ratio', simp, '--error', '0.001')
        log.append(f'simplify {simp}' if ok else f'SIMPLIFY FAIL {err[:80]}')
    args = [G, 'optimize', tmp, out, '--texture-compress', 'webp']
    if not animated:
        args += ['--compress', 'draco']
    ok, err = run(*args)
    if not ok and not animated:
        log.append(f'DRACO FAIL {err[:80]} → без draco')
        ok, err = run(G, 'optimize', tmp, out, '--texture-compress', 'webp')
    if not ok:
        return f'[FAIL] {key}: {err}'
    open(out + '.done', 'w').write(f'{simp} anim={int(animated)} tris={tris} texmax={tmax}')
    return (f'[ok{"-anim" if animated else ""}] {key:22} {len(d) / 1048576:7.1f} → {os.path.getsize(out) / 1048576:6.2f} МБ '
            f'tris {tris // 1000}К tex≤{tmax} {out_dir}/  {" ".join(log)}')


keys = sys.argv[1:] or sorted(SPEC)
t0 = time.time()
for k in keys:
    print(process(k), flush=True)
print(f'=== {time.time() - t0:.0f} с ===')
