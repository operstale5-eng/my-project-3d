#!/usr/bin/env python3
# v202: перекачка аним-деревьев v200 (удалённых в v201 по ошибке)
# + сжатие meshopt (как они лежали в v200)
import urllib.request, json, os, zipfile, io, subprocess, sys

TOK = open('/tmp/sf_token').read().strip()
RAW = '/home/z/my-project/sf_raw'
NAT = '/home/z/my-project/public/models/nature'
GT = '/home/z/my-project/node_modules/.bin/gltf-transform'
FIX = '/home/z/my-project/scripts/fix_glb_v179.py'

MODELS = [
    # (имя, sketchfab uid) — из download/v178_ссылки_на_растительность.md
    ('oak_wind',       'd96cc41d54124d28aa78b559e7c26882'),  # Tree (an. wind) — «лучшие деревья» юзера
    ('blossom_wind',   '7c256555f2b04315bd301fd42b19be50'),  # розовая листва, ветер
    ('node_oak_wind',  'f0f9eb5e6c104bbb8e1f41c97019e6f2'),  # Node_Art дуб, морф (скрин юзера)
    ('node_tree_wind', '87a2022bd8ad4c85b4d11825143e4e77'),  # Node_Art дерево, скелет (скрин юзера)
]

def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    return json.load(urllib.request.urlopen(req, timeout=30))

def download(name, uid, out_raw):
    d = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
    url = d.get('gltf', {}).get('url')
    if not url:
        raise RuntimeError('нет gltf-ссылки')
    data = urllib.request.urlopen(url, timeout=300).read()
    zf = zipfile.ZipFile(io.BytesIO(data))
    glbs = [n for n in zf.namelist() if n.lower().endswith('.glb')]
    if glbs:
        open(out_raw, 'wb').write(zf.read(glbs[0]))
    else:
        # glTF-набор: распаковать в <name>_raw_x
        d2 = f'{RAW}/{name}_raw_x'
        import shutil
        if os.path.exists(d2): shutil.rmtree(d2)
        zf.extractall(d2)
        return d2
    return None

for name, uid in MODELS:
    dst = f'{NAT}/{name}.glb'
    if os.path.exists(dst) and os.path.getsize(dst) > 500_000:
        print(f'[skip] {name} уже на месте {os.path.getsize(dst)//1024}КБ')
        continue
    print(f'[dl] {name}...')
    raw = f'{RAW}/{name}_raw.glb'
    try:
        dir_x = download(name, uid, raw)
        src = raw if not dir_x else None
        if dir_x:
            # glTF-набор → copy в GLB (с buffers.uri фикс)
            import glob, json as J
            gltf = [f for f in os.listdir(dir_x) if f.endswith('.gltf')][0]
            j = J.load(open(os.path.join(dir_x, gltf)))
            for b in j.get('buffers', []):
                if not b.get('uri'): b['uri'] = 'scene.bin'
            J.dump(j, open(os.path.join(dir_x, 'scene.gltf'), 'w'))
            r = subprocess.run([GT, 'copy', os.path.join(dir_x, 'scene.gltf'), raw],
                               capture_output=True, text=True)
            if r.returncode != 0:
                print(f'  [ERR] copy {name}:', r.stderr[:150]); continue
        # fix (кривые images) → meshopt (анимированные: скин/морф — draco нельзя)
        fixed = f'/tmp/fx_{name}.glb'
        r1 = subprocess.run([sys.executable, FIX, raw, fixed], capture_output=True, text=True)
        if not (os.path.exists(fixed) and os.path.getsize(fixed) > 0):
            import shutil; shutil.copy(raw, fixed)
        r2 = subprocess.run([GT, 'meshopt', fixed, dst], capture_output=True, text=True)
        if r2.returncode != 0 or not (os.path.exists(dst) and os.path.getsize(dst) > 0):
            import shutil; shutil.copy(fixed, dst)
        print(f'  {name}: сырой {os.path.getsize(raw)//1024//1024}МБ → кит {os.path.getsize(dst)//1024}КБ')
        os.path.exists(fixed) and os.remove(fixed)
    except Exception as e:
        print(f'  [ERR] {name}: {e}')
print('готово')
