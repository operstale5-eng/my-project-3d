#!/usr/bin/env python3
"""Извлечение Sketchfab-метаданных для всех 8 моделей игры из кэша."""
import json, gzip, glob, hashlib, struct, os, sys

CACHE = '/home/z/my-project/cache'

# --- 1. Загружаем все мета-чанки в единый индекс hash -> (chunk_file, meta) ---
meta_index = {}
files = sorted(glob.glob(f'{CACHE}/v150meta/*.json.gz') + glob.glob(f'{CACHE}/v150work/meta/*.json.gz'))
# чанки дублируются в двух папках — берём только одну (v150work/meta полнее: 000-000..000-159)
files = sorted(glob.glob(f'{CACHE}/v150work/meta/*.json.gz'))
for f in files:
    with gzip.open(f, 'rt', encoding='utf-8') as fh:
        d = json.load(fh)
    it = d.items() if isinstance(d, dict) else [(x.get('uid') or x.get('sha256') or x.get('id'), x) for x in d]
    for h, v in it:
        if h:
            meta_index[h] = (os.path.basename(f), v)
print(f'meta chunks loaded: {len(files)}, total hashes: {len(meta_index)}', file=sys.stderr)

# --- 2. boat_meta.json: hash -> {name, lvisCats, viewerUrl, thumb} ---
boat_meta = json.load(open(f'{CACHE}/boat_meta.json'))
print(f'boat_meta entries: {len(boat_meta)}', file=sys.stderr)

# --- 3. rowq_lvis_matches.json ---
rowq = json.load(open(f'{CACHE}/v150work/rowq_lvis_matches.json'))
print('rowq_lvis_matches type:', type(rowq).__name__, file=sys.stderr)
if isinstance(rowq, dict):
    for k in list(rowq)[:5]:
        print('  key:', k, '->', json.dumps(rowq[k], ensure_ascii=False)[:200], file=sys.stderr)
elif isinstance(rowq, list):
    for x in rowq[:5]:
        print('  item:', json.dumps(x, ensure_ascii=False)[:200], file=sys.stderr)

# --- 4. Читаем JSON-чанки GLB (asset.extras.source) для всех файлов моделей ---
def glb_json_chunk(path):
    with open(path, 'rb') as fh:
        data = fh.read(12)
        magic, ver, length = struct.unpack('<III', data)
        if magic != 0x46546C67:
            return None
        pos = 12
        while pos < length:
            clen, ctype = struct.unpack('<II', fh.read(8))
            pos += 8
            chunk = fh.read(clen)
            pos += clen
            if ctype == 0x4E4F534A:  # JSON
                return json.loads(chunk.decode('utf-8', 'replace'))
    return None

models = {}
for name in ['jeep', 'buggy', 'moto', 'pickup', 'truck', 'bike', 'boat', 'rowboat']:
    paths = [f'{CACHE}/v145raw/{name}.glb', f'{CACHE}/v150raw/{name}.glb',
             f'{CACHE}/vault/glb/{name}.glb', f'/home/z/my-project/public/models/vehicles/{name}.glb']
    entry = {'paths': {}}
    for p in paths:
        if os.path.exists(p):
            entry['paths'][p] = os.path.getsize(p)
    # JSON-чанк из сырого файла (v145raw/v150raw) и финального
    for p in list(entry['paths']):
        if '/v145raw/' in p or '/v150raw/' in p:
            try:
                j = glb_json_chunk(p)
                entry['json'] = j
                break
            except Exception as e:
                print(f'  glb json err {p}: {e}', file=sys.stderr)
    models[name] = entry

print('\n===== MODEL FILE SIZES =====')
for name, e in models.items():
    print(name, e['paths'])

print('\n===== GLB JSON asset/extras =====')
for name, e in models.items():
    j = e.get('json')
    if j is None:
        print(f'{name}: no json chunk (baked?)')
        continue
    asset = j.get('asset', {})
    extras = asset.get('extras', {})
    gen = asset.get('generator', '')
    print(f'--- {name}: generator={gen[:80]!r}')
    print(f'    asset.extras={json.dumps(extras, ensure_ascii=False)[:600]}')
    # top-level extras
    tx = j.get('extras', {})
    if tx:
        print(f'    scene.extras={json.dumps(tx, ensure_ascii=False)[:600]}')

# --- 5. Хэши сырых GLB (md5) для сопоставления со снапшотами/чанками ---
print('\n===== MD5 of raw GLBs =====')
for name in ['jeep', 'buggy', 'moto', 'pickup', 'truck', 'bike', 'boat', 'rowboat']:
    for sub in ['v145raw', 'v150raw']:
        p = f'{CACHE}/{sub}/{name}.glb'
        if os.path.exists(p):
            h = hashlib.md5(open(p, 'rb').read()).hexdigest()
            print(f'{name:8s} {sub}: {h}  size={os.path.getsize(p)}')
    p = f'/home/z/my-project/public/models/vehicles/{name}.glb'
    if os.path.exists(p):
        h = hashlib.md5(open(p, 'rb').read()).hexdigest()
        print(f'{name:8s} final : {h}  size={os.path.getsize(p)}')

# --- 6. Ищем мета по хэшам из манифестов v150 ---
print('\n===== META for known hashes =====')
for h, label in [('99d6dce2e49e4ba185ac108ab044524d', 'bike (bikeQ13)'),
                 ('673b12ee248d4ff5a919f1678517d8be', 'rowboat (Meixizhen 3)')]:
    if h in meta_index:
        chunk, v = meta_index[h]
        print(f'--- {label}: chunk={chunk}')
        print(f'    name={v.get("name")!r} viewer={v.get("viewerUrl")}')
        print(f'    user={json.dumps(v.get("user", {}), ensure_ascii=False)[:200]}')
        print(f'    license-ish keys: {[k for k in v.keys()][:30]}')
    else:
        print(f'--- {label}: NOT in meta_index')

# --- 7. boat: ищем в boat_meta записи boatQ* из манифеста. boat_manifest говорит boatQ15, 36.5МБ, 1M трис ---
# Файл boatQ15.glb = 38234104 байта. Ищем имя через GLB json chunk boatQ15
p = f'{CACHE}/v150raw/boatQ15.glb'
if os.path.exists(p):
    j = glb_json_chunk(p)
    if j:
        asset = j.get('asset', {})
        print('\n===== boatQ15.glb asset =====')
        print('generator:', asset.get('generator', '')[:100])
        print('extras:', json.dumps(asset.get('extras', {}), ensure_ascii=False)[:600])
        print('scene extras:', json.dumps(j.get('extras', {}), ensure_ascii=False)[:300])
        # Ищем hash-подобные строки в любом месте JSON
        s = json.dumps(j)
        import re
        hashes = set(re.findall(r'\b[0-9a-f]{32}\b', s))
        print('32-hex strings in json:', list(hashes)[:10])
