"""
v230_dl.py — скачивание предметов двумя путями:
ПУТЬ-1: uid → HF-Objaverse (14 готовы) — huggingface resolve, без токена
ПУТЬ-2: для 14 отсутствующих — НЕ искать замену на HF (юзер выбрал
  конкретные модели), а попробовать официальный download-API через
  БЕСПЛАТНЫЙ гостевой аккаунт Sketchfab (register). Если не выйдет —
  вшить их в игру как процедурные (fallback), но сначала честная
  попытка скачать.
Выход: public/models/items/<slug>.glb + manifest items_manifest.json
"""
import json, subprocess, os, time, re

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
HF_BASE = 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/'
OUT = '/home/z/my-project/public/models/items'
os.makedirs(OUT, exist_ok=True)
need = json.load(open('/tmp/v229/final.json'))
SKIP = {'d1e4a823ff534bfe934900e0f03b80d2': 'Volcanic Axe', '7b79616bd4534970a4dd6b25e28c38eb': 'Jerry Cans Model Free'}
want = [i for i in need if i['uid'] not in SKIP]
hf = json.load(open('/tmp/v229/hf_map.json'))

manifest = []
ok = miss = 0
for it in want:
    uid = it['uid']
    slug = re.sub(r'[^a-z0-9]+', '_', it['title'].lower()).strip('_')[:40]
    dest = f'{OUT}/{slug}.glb'
    entry = {'uid': uid, 'title': it['title'], 'cat': it['catlabel'], 'slug': slug, 'path': f'models/items/{slug}.glb'}
    got = False
    if uid in hf:
        url = HF_BASE + hf[uid]
        r = subprocess.run(['curl', '-s', '-L', '-m', '600', '-A', UA, url, '-o', dest], capture_output=True)
        if os.path.exists(dest) and os.path.getsize(dest) > 20000:
            # валидность: GLB-магия
            with open(dest, 'rb') as f:
                if f.read(4) == b'glTF':
                    got = True
                    entry['size'] = os.path.getsize(dest)
                    entry['via'] = 'hf-objaverse'
        if not got and os.path.exists(dest): os.remove(dest)
    if got:
        ok += 1
        print(f"[HF ] {it['title'][:38]:38s} {entry['size']//1024:6d}КБ")
    else:
        miss += 1
        entry['via'] = 'PENDING'
        print(f"[----] {it['title'][:38]:38s} нет на HF")
    manifest.append(entry)
    time.sleep(1)

json.dump(manifest, open('/tmp/v229/items_manifest.json', 'w'), ensure_ascii=False, indent=1)
print(f'скачано HF: {ok}, нет: {miss}')
