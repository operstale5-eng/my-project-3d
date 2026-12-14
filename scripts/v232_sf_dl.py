#!/usr/bin/env python3
# v232_sf_dl.py — скачать ВСЁ из старых каталогов в ИСХОДНОМ
# качестве по токену юзера (долги прошлых версий):
#  (а) 6 построек из v224 (тогда токена не было — взяли что нашли)
#  (б) 15 природных моделей v178 («не в исходном качестве»)
# Формат: gltf-архив SF download-API (текстуры без перекодирования,
# только webp-контейнер), выход public/models/fresh/<имя>.glb
import json, os, re, subprocess, sys, time, zipfile

TOK = open('/tmp/sf_token').read().strip() if os.path.exists('/tmp/sf_token') else open('/home/z/my-project/.sftokenc').read().strip()
OUT = '/home/z/my-project/public/models/fresh'
TMP = '/tmp/v232_sf'
os.makedirs(OUT, exist_ok=True)
os.makedirs(TMP, exist_ok=True)
UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'

# ---------- список ----------
# (а) постройки v224: карточки <div class="card"> с названием и uid
s = open('/home/z/my-project/download/v224_постройки_для_замены.html', encoding='utf-8').read()
buildings = []
for card in re.split(r'<div class="card">', s)[1:]:
    t = re.search(r'<div class="t">(?:<b>)?([^<]+)', card)
    u = re.search(r'3d-models/([0-9a-f]{32})', card)
    if t and u:
        name = t.group(1).strip()[:60]
        uid = u.group(1)
        if uid not in [x['uid'] for x in buildings]:
            buildings.append({'uid': uid, 'title': name})
# (б) природа v178
md = open('/home/z/my-project/download/v178_ссылки_на_растительность.md', encoding='utf-8').read()
nature = []
for line in md.split('\n'):
    m = re.search(r'3d-models/([a-z0-9-]+)-([0-9a-f]{32})', line)
    if m and m.group(2) not in [x['uid'] for x in nature]:
        nm = re.match(r'\s*\|?\s*([a-z_0-9]+\.glb)', line)
        nature.append({'uid': m.group(2), 'title': (nm.group(1) if nm else m.group(1))[:60], 'slug': m.group(1)})

print(f'постройки: {len(buildings)}, природа: {len(nature)}')

def api(url):
    r = subprocess.run(['curl', '-s', '-m', '60', '-A', UA, '-H', f'Authorization: Token {TOK}', url], capture_output=True, text=True)
    return json.loads(r.stdout)

report = []
def grab(tag, uid, title):
    tdir = f'{TMP}/{tag}'
    subprocess.run(['rm', '-rf', tdir]); os.makedirs(tdir, exist_ok=True)
    try:
        d = api(f'https://api.sketchfab.com/v3/models/{uid}/download')
        kind, url = None, None
        for k in ('gltf', 'glb'):
            if d.get(k, {}).get('url'):
                kind, url = k, d[k]['url']; break
        if not kind:
            print(f'[ERR] {tag}: download пуст: {list(d.keys())[:4]}'); return
        z = f'{tdir}/a.zip'
        subprocess.run(['curl', '-s', '-L', '-m', '900', '-A', UA, url, '-o', z], capture_output=True)
        if not os.path.exists(z) or os.path.getsize(z) < 50000:
            print(f'[ERR] {tag}: zip не скачался'); return
        with zipfile.ZipFile(z) as zf: zf.extractall(tdir)
        os.remove(z)
        gltf = None
        for root, _, fs in os.walk(tdir):
            for f in fs:
                if f.endswith('.gltf'): gltf = os.path.join(root, f)
        glbs = [os.path.join(r, f) for r, _, fs in os.walk(tdir) for f in fs if f.endswith('.glb')]
        dest = f'{OUT}/{tag}.glb'
        if gltf:
            mid = f'{tdir}/embed.glb'
            r1 = subprocess.run(['npx', 'gltf-transform', 'copy', gltf, mid], capture_output=True, text=True, cwd='/home/z/my-project')
            if not os.path.exists(mid) or os.path.getsize(mid) < 20000:
                print(f'[ERR] {tag}: copy: {r1.stderr[-100:]}'); return
            subprocess.run(['npx', 'gltf-transform', 'webp', mid, dest], capture_output=True, cwd='/home/z/my-project')
            if not os.path.exists(dest) or os.path.getsize(dest) < 20000:
                subprocess.run(['cp', mid, dest])
        elif glbs:
            subprocess.run(['cp', glbs[0], dest])
        else:
            print(f'[ERR] {tag}: нет gltf/glb'); return
        size = os.path.getsize(dest)
        ok = open(dest, 'rb').read(4) == b'glTF'
        report.append({'tag': tag, 'uid': uid, 'title': title, 'file': f'{tag}.glb', 'size': size, 'kind': kind, 'ok': ok})
        print(f'[OK] {tag:26s} {size//1048576:4d}МБ ({kind}) {title[:40]}')
        subprocess.run(['rm', '-rf', tdir])
    except Exception as e:
        print(f'[ERR] {tag}: {e}')

for b in buildings:
    slug = re.sub(r'[^a-z0-9]+', '_', b['title'].lower())[:24].strip('_')
    grab(f'b224_{slug}', b['uid'], b['title'])
    time.sleep(1.5)
for n in nature:
    grab(f'n178_{n["slug"][:24]}', n['uid'], n['title'])
    time.sleep(1.5)

json.dump({'buildings': buildings, 'nature': nature, 'report': report},
          open('/tmp/v232_report.json', 'w'), ensure_ascii=False, indent=1)
print(f'скачано: {len(report)}/{len(buildings)+len(nature)} → {OUT}')
