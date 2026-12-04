#!/usr/bin/env python3
"""v173: сопоставить кандидатов (поиск Sketchfab) с рехостингом
Objaverse по скачанным шардам метаданных; выдать путь GLB."""
import gzip, json, os, glob

OUT = "/tmp/oa2"
cands = json.load(open(f"{OUT}/cand_full.json"))
by_uid = {c['uid']: c for c in cands}

# приоритет: модели с юзерских скринов + анимированные деревья
PRIOR = {
    'f0f9eb5e6c104bbb8e1f41c97019e6f2': 'tree_animate (СКРИН ЮЗЕРА)',
    '87a2022bd8ad4c85b4d11825143e4e77': 'tree_wind_system (СКРИН ЮЗЕРА)',
    'fcb0374d9133e7c9bf52a0793f5f2f2f': 'animated_oak_trees',
}

found = {}
for fp in sorted(glob.glob(f"{OUT}/000-*.json.gz")):
    try:
        with gzip.open(fp, "rt") as f:
            data = json.load(f)
    except Exception as e:
        print("parse fail", fp, e)
        continue
    for uid, rec in data.items():
        if uid in by_uid:
            path = f"glbs/{os.path.basename(fp).replace('.json.gz','')}/{uid}.glb"
            found[uid] = {
                **by_uid[uid],
                'objaverse_path': path,
                'sketchfab_name': rec.get('name'),
                'author': rec.get('author') or rec.get('userHandle'),
                'license': rec.get('license'),
                'fileSize': rec.get('fileSize'),
            }

json.dump(found, open(f"{OUT}/objaverse_match.json", "w"), indent=1)
print(f"из {len(cands)} кандидатов в Objaverse: {len(found)}")
for uid, x in found.items():
    sz = x.get('fileSize')
    print(f"  {uid[:12]} {x['name'][:40]:42} | {sz and f'{sz/1e6:.1f}МБ'} | lic: {x.get('license')} | {x['objaverse_path']}")
if not found:
    print("ничего — модели новее выгрузки 2023 г.")
