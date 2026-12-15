#!/usr/bin/env python3
# v236_release_check.py — независимая проверка релиза v236 через API GitHub:
# не черновик, один актив, state, размер и digest против локального файла,
# в заметках нет незаполненных мест. Токен читается из .ghtokenc и не
# выводится.   Запуск: python3 scripts/v236_release_check.py <zip>
import hashlib, http.client, json, os, sys

OWNER, REPO, TAG = 'operstale5-eng', 'my-project-3d', 'v236'
token = open('/home/z/my-project/.ghtokenc').read().strip()
if not token:
    sys.exit('пустой файл токена')
zip_path = sys.argv[1]
local_size = os.path.getsize(zip_path)
local_sha = hashlib.sha256(open(zip_path, 'rb').read()).hexdigest()
conn = http.client.HTTPSConnection('api.github.com', timeout=120)
conn.request('GET', f'/repos/{OWNER}/{REPO}/releases/tags/{TAG}', headers={
    'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'stalnoy-revers-release-check'})
resp = conn.getresponse()
rel = json.loads(resp.read().decode('utf-8'))
conn.close()
if resp.status != 200:
    sys.exit(f'HTTP {resp.status}: {str(rel)[:200]}')
ok = True


def check(name, cond, info=''):
    global ok
    ok = ok and bool(cond)
    print(('OK  ' if cond else 'FAIL') + ' ' + name + (f'   [{info}]' if info else ''))


check('релиз опубликован (не черновик, не предрелиз)', not rel['draft'] and not rel['prerelease'], rel['name'])
check('тег v236', rel['tag_name'] == TAG)
assets = rel.get('assets', [])
check('ровно один актив', len(assets) == 1, ', '.join(a['name'] for a in assets))
a = assets[0] if assets else {}
check('имя актива', a.get('name') == os.path.basename(zip_path), a.get('name', ''))
check('state=uploaded', a.get('state') == 'uploaded', a.get('state', ''))
check('размер совпадает с локальным файлом', a.get('size') == local_size, f"{a.get('size')} против {local_size}")
check('digest совпадает с sha256 локального файла', a.get('digest') == 'sha256:' + local_sha, a.get('digest', '—'))
body = rel.get('body') or ''
check('в заметках нет незаполненных мест ({size_mb}/{sha256}/{checks})', not any(m in body for m in ('{size_mb}', '{sha256}', '{checks}')))
check('в заметках есть раздел о том, что не проверено', 'не проверен' in body)
print('страница:', rel['html_url'])
print('ИТОГ: ВСЁ В ПОРЯДКЕ' if ok else 'ИТОГ: ЕСТЬ ОШИБКИ')
sys.exit(0 if ok else 1)
