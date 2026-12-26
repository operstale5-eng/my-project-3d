#!/usr/bin/env python3
"""v210: докачка высококачественных деревьев PolyHaven (CC0), collection pine_forest.
В кит (public/models/nature/) — только то, чего ещё нет. 2k-варианты .gltf+include.
Манифест с URL — как v180 (перекачка одной командой)."""
import json, os, subprocess

UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
API = 'https://api.polyhaven.com'
KIT = '/home/z/my-project/public/models/nature'
ROOT = '/home/z/my-project/public/assets/v210'
os.makedirs(ROOT, exist_ok=True)

def fetch(url, dst):
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return 'cached'
    r = subprocess.run(['curl', '-sL', '--max-time', '240', '-A', UA, '-o', dst + '.part', url], capture_output=True)
    if r.returncode == 0 and os.path.exists(dst+'.part') and os.path.getsize(dst+'.part') > 0:
        os.rename(dst+'.part', dst)
        return 'ok'
    if os.path.exists(dst+'.part'): os.remove(dst+'.part')
    return 'fail'

def files_of(slug):
    r = subprocess.run(['curl', '-s', '--max-time', '60', '-A', UA, f'{API}/files/{slug}'], capture_output=True, text=True)
    return json.loads(r.stdout)

# [slug, имя в ките, зачем]
WANT = [
    ('fir_tree_01', 'fir_tree', 'зрелая пихта — герой/ближняя зона'),
    ('pine_tree_01', 'pine_ph', 'зрелая сосна PolyHaven'),
    ('fir_sapling', 'fir_sapling', 'саженец пихты — подлесок'),
    ('fir_sapling_medium', 'fir_sapling_m', 'саженец средний'),
    ('pine_sapling_medium', 'pine_sapling_m', 'саженец сосны'),
    ('pine_sapling_small', 'pine_sapling_s', 'саженец малый'),
    ('pine_roots', 'pine_roots', 'корни — валежник'),
    ('moss_01', 'moss_ph', 'мох — наземка'),
    ('fern_02', 'fern_ph', 'папоротник — подлесок'),
    ('dead_tree_trunk', 'dead_trunk_ph', 'сухое бревно'),
    ('dry_branches_medium_01', 'dry_branch_ph', 'сухие ветки'),
    ('grass_medium_01', 'grass_ph', 'трава средняя'),
]
manifest = []
for slug, name, why in WANT:
    glb_dst = f'{KIT}/{name}.glb'
    if os.path.exists(glb_dst) and os.path.getsize(glb_dst) > 0:
        print(f'[skip] {name} — уже в ките')
        continue
    try:
        f = files_of(slug)
        g = f['gltf']['2k']['gltf']
        dstdir = f'{ROOT}/{name}'
        os.makedirs(dstdir, exist_ok=True)
        # .gltf + include (bin + текстуры)
        st = fetch(g['url'], f'{dstdir}/{name}.gltf')
        for rel, info in g.get('include', {}).items():
            d = os.path.dirname(f'{dstdir}/{rel}')
            if d: os.makedirs(d, exist_ok=True)
            fetch(info['url'], f'{dstdir}/{rel}')
        # вес папки
        total = 0
        for root, _, fs in os.walk(dstdir):
            for x in fs: total += os.path.getsize(os.path.join(root, x))
        print(f'[get ] {name:16} {why} ({total//1024} КБ raw)')
        manifest.append({'slug': slug, 'name': name, 'dir': dstdir.replace('/home/z/my-project/',''), 'why': why})
    except Exception as e:
        print(f'[FAIL] {slug}: {str(e)[:70]}')

json.dump(manifest, open(f'{ROOT}/manifest_v210.json','w'), ensure_ascii=False, indent=1)
print(f'\nитого новых: {len(manifest)} → {ROOT} (сырые .gltf), далее жать в GLB как наши')
