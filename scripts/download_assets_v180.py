#!/usr/bin/env python3
"""v180 ЗАГРУЗКА АССЕТОВ с Poly Haven (всё CC0 — лицензия без
ограничений). Скачивает: HDRI-небо (2k, .hdr для PMREM), PBR-наборы
текстур (2k jpg: diff/nor/rough), GLTF-модели (2k) с включениями.
Всё кладёт в public/assets/v180/ + пишет манифест манифест_v180.json
с URL и md5 (страховка: перекачка одной командой)."""
import json, os, sys, subprocess

UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
API = 'https://api.polyhaven.com'
ROOT = '/home/z/my-project/public/assets/v180'
os.makedirs(ROOT, exist_ok=True)

def fetch(url, dst, md5=None):
    if os.path.exists(dst) and os.path.getsize(dst) > 0:
        return 'cached'
    r = subprocess.run(['curl', '-sL', '--max-time', '180', '-A', UA, '-o', dst + '.part', url],
                       capture_output=True)
    if r.returncode == 0 and os.path.exists(dst + '.part') and os.path.getsize(dst + '.part') > 0:
        os.rename(dst + '.part', dst)
        return 'ok'
    if os.path.exists(dst + '.part'): os.remove(dst + '.part')
    return 'fail'

def files_of(slug):
    r = subprocess.run(['curl', '-s', '--max-time', '60', '-A', UA, f'{API}/files/{slug}'],
                       capture_output=True, text=True)
    return json.loads(r.stdout)

manifest = []

# ================= HDRI-НЕБО =================
# 2k .hdr ≈ 4-7 МБ (лимит 25МБ/файл на деплое — с запасом)
HDRIS = [
    ('kloofendal_48d_partly_cloudy', 'sky_day'),      # день, частичная облачность (та самая из примеров three.js)
    ('sunflowers', 'sky_sunset'),                     # закат над полем — тёплое солнце
    ('industrial_sunset_puresky', 'sky_sunset2'),     # промышленный закат
    ('pond_bridge_night', 'sky_night'),               # ночь (луна/вода)
]
for slug, name in HDRIS:
    try:
        f = files_of(slug)
        # v180-фикс: ключ 'hdri' (не 'hdr'), формат hdr 2k ≈ 4-6 МБ
        entry = f['hdri']['2k']['hdr']
        dst = f'{ROOT}/hdri/{name}_2k.hdr'
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        st = fetch(entry['url'], dst, entry.get('md5'))
        sz = os.path.getsize(dst) / 1048576 if os.path.exists(dst) else 0
        print(f'[HDRI] {name:12} {sz:5.1f} МБ  {st}')
        manifest.append({'kind': 'hdri', 'slug': slug, 'dst': dst.replace('/home/z/my-project/', ''),
                         'url': entry['url'], 'md5': entry.get('md5'), 'status': st})
    except Exception as e:
        print(f'[HDRI] {slug}: FAIL {str(e)[:70]}')

# ================= PBR-ТЕКСТУРЫ =================
# только 2k jpg (diff/nor_gl/rough/displ при наличии) — земля/камни
TEXTURES = [
    'worn_rock_natural_01', 'rock_wall_08', 'rock_face', 'coast_sand_rocks_02',
    'aerial_rocks_02', 'gravel_floor', 'dirt_floor', 'forest_leaves_02',
    'withered_grass', 'forest_floor', 'worn_asphalt', 'gravel_concrete',
]
for slug in TEXTURES:
    try:
        f = files_of(slug)
        if 'Diffuse' not in f:
            print(f'[TEX] {slug}: нет Diffuse — пропуск'); continue
        for map_kind, suffix in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough'), ('Displacement', 'disp')):
            if map_kind not in f or '2k' not in f[map_kind]: continue
            for fmt in ('jpg', 'png'):
                if fmt in f[map_kind]['2k']:
                    entry = f[map_kind]['2k'][fmt]
                    dst = f'{ROOT}/textures/{slug}_{suffix}_2k.{fmt}'
                    os.makedirs(os.path.dirname(dst), exist_ok=True)
                    st = fetch(entry['url'], dst, entry.get('md5'))
                    if st != 'fail':
                        manifest.append({'kind': 'texture', 'slug': slug, 'map': suffix,
                                         'dst': dst.replace('/home/z/my-project/', ''),
                                         'url': entry['url'], 'md5': entry.get('md5'), 'status': st})
                    break
        print(f'[TEX] {slug}: готово')
    except Exception as e:
        print(f'[TEX] {slug}: FAIL {str(e)[:70]}')

# ================= GLTF-МОДЕЛИ =================
# 2k gltf: .gltf + .bin + текстуры (include) — распаковываем в папку
MODELS = [
    ('rock_moss_set_01', 'rock_moss_set'),    # комплект мшистых валунов
    ('rock_moss_set_02', 'rock_moss_set2'),
    ('rock_moss_set_01', 'rock_moss_set'),    # (idempotent)
    ('tree_stump_01', 'tree_stump'),          # пень
    ('tree_stump_02', 'tree_stump2'),
    ('dead_quiver_branch_01', 'dead_branch'), # сухая ветка
    ('namaqualand_stones_01', 'stones_set'),  # россыпь камней
]
for slug, name in MODELS:
    try:
        f = files_of(slug)
        g = f['gltf']['2k']['gltf']
        dstdir = f'{ROOT}/models/{name}'
        os.makedirs(dstdir, exist_ok=True)
        # .gltf
        dst = f'{dstdir}/{name}.gltf'
        st = fetch(g['url'], dst)
        manifest.append({'kind': 'model', 'slug': slug, 'dst': dst.replace('/home/z/my-project/', ''),
                         'url': g['url'], 'md5': g.get('md5'), 'status': st})
        # include: bin + текстуры
        for rel, info in g.get('include', {}).items():
            dst2 = f'{dstdir}/{rel}'
            os.makedirs(os.path.dirname(dst2), exist_ok=True)
            st2 = fetch(info['url'], dst2, info.get('md5'))
            manifest.append({'kind': 'model-part', 'slug': slug, 'dst': dst2.replace('/home/z/my-project/', ''),
                             'url': info['url'], 'md5': info.get('md5'), 'status': st2})
        print(f'[MODEL] {name}: готово')
    except Exception as e:
        print(f'[MODEL] {slug}: FAIL {str(e)[:70]}')

json.dump(manifest, open('/home/z/my-project/public/assets/v180/manifest_v180.json', 'w'),
          indent=1, ensure_ascii=False)
ok = sum(1 for m in manifest if m['status'] != 'fail')
print(f'\nМАНИФЕСТ: {ok}/{len(manifest)} файлов — public/assets/v180/manifest_v180.json')
