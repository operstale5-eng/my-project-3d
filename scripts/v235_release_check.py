#!/usr/bin/env python3
# v235_release_check.py — независимая проверка опубликованного релиза через API.
#   python3 scripts/v235_release_check.py <zip>
# Сверяет: релиз не черновик и не прелиз, ровно один актив с именем зипа,
# state=uploaded, размер и sha256 совпадают с локальным файлом, в заметках
# нет незаполненных мест ({sha256}, {size_mb}) и есть контрольная сумма.
# Токен читается из /home/z/my-project/.ghtokenc и не выводится.
import hashlib, http.client, json, os, sys

OWNER, REPO, TAG = 'operstale5-eng', 'my-project-3d', 'v235'
zips = [a for a in sys.argv[1:] if not a.startswith('--')]
if not zips or not os.path.isfile(zips[0]):
    sys.exit('usage: v235_release_check.py <zip>')
zip_path = zips[0]
name = os.path.basename(zip_path)
size = os.path.getsize(zip_path)
h = hashlib.sha256()
with open(zip_path, 'rb') as fh:
    for chunk in iter(lambda: fh.read(1 << 22), b''):
        h.update(chunk)
sha = h.hexdigest()

token = open('/home/z/my-project/.ghtokenc').read().strip()
conn = http.client.HTTPSConnection('api.github.com', timeout=60)
conn.request('GET', f'/repos/{OWNER}/{REPO}/releases/tags/{TAG}', headers={
    'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'stalnoy-revers-release'})
resp = conn.getresponse()
rel = json.loads(resp.read().decode('utf-8'))
conn.close()
if resp.status != 200:
    sys.exit(f'HTTP {resp.status}: {str(rel)[:200]}')

ok = True


def check(label, cond, info=''):
    global ok
    ok = ok and bool(cond)
    print(('OK   ' if cond else 'FAIL ') + label + (f'   [{info}]' if info else ''))


body = rel.get('body') or ''
assets = rel.get('assets', [])
check('релиз опубликован (не черновик, не прелиз)', not rel['draft'] and not rel['prerelease'])
print(f'     название: {rel["name"]}')
print(f'     создан: {rel["created_at"]}, опубликован: {rel["published_at"]}')
check('у релиза ровно один актив', len(assets) == 1, ', '.join(a['name'] for a in assets))
a = next((x for x in assets if x['name'] == name), None)
check(f'актив называется {name}', a is not None)
if a:
    check('актив полностью загружен (state=uploaded)', a['state'] == 'uploaded', a['state'])
    check('размер на GitHub совпадает с локальным', a['size'] == size, f'{a["size"]} из {size}')
    digest = (a.get('digest') or '').split(':')[-1]
    check('sha256 на GitHub совпадает с локальным', digest == sha, digest[:16] + '…')
    print(f'     скачать: {a["browser_download_url"]}')
check('в заметках нет незаполненных мест', '{sha256}' not in body and '{size_mb}' not in body)
check('в заметках указана контрольная сумма релиза', sha[:12] in body)
print(f'     заметки: {len(body)} символов, {body.count(chr(10)) + 1} строк')
print('ИТОГ:', 'РЕЛИЗ ПОДТВЕРЖДЁН' if ok else 'ЕСТЬ РАСХОЖДЕНИЯ')
sys.exit(0 if ok else 1)
