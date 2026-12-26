#!/usr/bin/env python3
# release_v241.py — релиз на GitHub: создание релиза + потоковая загрузка
# актива + проверка через API.
#   python3 scripts/release_v241.py <zip> [--notes notes.md] [--dry-run] [--notes-only]
# Токен читается из /home/z/my-project/.ghtokenc (chmod 600, в .gitignore)
# и НИКУДА не выводится: ни в лог, ни в URL, ни в тексты ошибок.
import hashlib, http.client, json, os, sys, time, urllib.error, urllib.request

OWNER, REPO, TAG = 'operstale5-eng', 'my-project-3d', 'v241'
API = f'/repos/{OWNER}/{REPO}'
TOKEN_FILE = '/home/z/my-project/.ghtokenc'

args = sys.argv[1:]
dry = '--dry-run' in args
notes_file = None
if '--notes' in args:
    notes_file = args[args.index('--notes') + 1]
zips = [a for a in args if not a.startswith('--') and a != notes_file]
if not zips or not os.path.isfile(zips[0]):
    sys.exit('usage: release_v241.py <zip> [--notes notes.md] [--dry-run]')
zip_path = os.path.abspath(zips[0])
asset_name = os.path.basename(zip_path)
size = os.path.getsize(zip_path)

h = hashlib.sha256()
with open(zip_path, 'rb') as fh:
    for chunk in iter(lambda: fh.read(1 << 22), b''):
        h.update(chunk)
sha256 = h.hexdigest()

token = open(TOKEN_FILE).read().strip()
if not token:
    sys.exit('пустой файл токена')


def api(method, path, body=None, host='api.github.com', headers=None, raw=False):
    """запрос к GitHub; возвращает (status, данные). Токен — только в заголовке."""
    conn = http.client.HTTPSConnection(host, timeout=120)
    hdr = {'Authorization': f'Bearer {token}', 'Accept': 'application/vnd.github+json',
           'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'stalnoy-revers-release'}
    if headers:
        hdr.update(headers)
    data = None
    if body is not None:
        data = body if isinstance(body, (bytes, bytearray)) else json.dumps(body).encode('utf-8')
        hdr.setdefault('Content-Type', 'application/json')
    conn.request(method, path, body=data, headers=hdr)
    resp = conn.getresponse()
    payload = resp.read()
    conn.close()
    if raw:
        return resp.status, payload
    try:
        return resp.status, json.loads(payload.decode('utf-8'))
    except Exception:
        return resp.status, payload[:300].decode('utf-8', 'replace')


def must(status, data, what):
    if not 200 <= status < 300:
        msg = data.get('message') if isinstance(data, dict) else str(data)[:200]
        extra = ''
        if isinstance(data, dict) and data.get('errors'):
            extra = ' | ' + json.dumps(data['errors'], ensure_ascii=False)[:300]
        sys.exit(f'ОШИБКА {what}: HTTP {status} — {msg}{extra}')


notes_only = '--notes-only' in args   # обновить только текст заметок, актив не трогать
# --- существующий релиз с таким тегом? ---
st, rel = api('GET', f'{API}/releases/tags/{TAG}')
rel_id = None
if st == 200:
    rel_id = rel['id']
    print(f'релиз {TAG} уже существует (id {rel_id}) — ' + ('обновляю заметки' if notes_only else 'обновляю заметки и актив'))
    if not notes_only:
        for a in rel.get('assets', []):
            if a['name'] == asset_name:
                s, _ = api('DELETE', f'{API}/releases/assets/{a["id"]}')
                print(f'  старый актив {asset_name} удалён (HTTP {s})')
elif st != 404:
    must(st, rel, 'поиск релиза')

notes = open(notes_file, encoding='utf-8').read() if notes_file else f'Релиз {TAG}'
notes = notes.replace('{sha256}', sha256).replace('{size_mb}', f'{size / 1048576:.0f}').replace('{checks}', os.environ.get('CHECKS', '?'))

if dry:
    print(f'[dry-run] актив {asset_name}, {size} байт, sha256 {sha256}\n--- заметки ---\n{notes}')
    sys.exit(0)

# --- создать / обновить релиз ---
body = {'tag_name': TAG, 'target_commitish': 'main', 'name': 'СТАЛЬНОЙ РЕВЕРС v241 — десктоп (Windows)',
        'body': notes, 'draft': False, 'prerelease': False}
if rel_id:
    st, rel = api('PATCH', f'{API}/releases/{rel_id}', body)
else:
    st, rel = api('POST', f'{API}/releases', body)
must(st, rel, 'создание релиза')
rel_id = rel['id']
print(f'релиз {TAG}: id {rel_id}, {rel["html_url"]}')

# --- потоковая загрузка актива ---
def upload_asset(rel):
    upload_url = rel['upload_url'].split('{')[0]
    path = upload_url.split('.com', 1)[1] + f'?name={asset_name}'
    conn = http.client.HTTPSConnection('uploads.github.com', timeout=600)
    conn.putrequest('POST', path)
    conn.putheader('Authorization', f'Bearer {token}')
    conn.putheader('Content-Type', 'application/zip')
    conn.putheader('Content-Length', str(size))
    conn.putheader('User-Agent', 'stalnoy-revers-release')
    conn.endheaders()
    t0, sent, nxt = time.time(), 0, 50 << 20
    with open(zip_path, 'rb') as fh:
        while True:
            chunk = fh.read(1 << 20)
            if not chunk:
                break
            conn.send(chunk)
            sent += len(chunk)
            if sent >= nxt:
                print(f'  отправлено {sent >> 20} МБ из {size >> 20} МБ '
                      f'({sent / max(time.time() - t0, 0.1) / 1048576:.1f} МБ/с)', flush=True)
                nxt += 50 << 20
    resp = conn.getresponse()
    payload = resp.read()
    conn.close()
    print(f'загрузка: HTTP {resp.status}, {sent} байт за {time.time() - t0:.0f} с')
    if not 200 <= resp.status < 300:
        sys.exit('ОШИБКА загрузки: ' + payload[:300].decode('utf-8', 'replace'))


if notes_only:
    print('только заметки: актив не трогаю')
else:
    upload_asset(rel)

# --- проверка через API ---
ok = False
for attempt in range(12):
    st, rel = api('GET', f'{API}/releases/{rel_id}')
    must(st, rel, 'чтение релиза')
    asset = next((a for a in rel.get('assets', []) if a['name'] == asset_name), None)
    if asset and asset['state'] == 'uploaded':
        same = asset['size'] == size
        digest = asset.get('digest') or ''
        print(f'актив: state={asset["state"]}, размер={asset["size"]} (совпадает: {same}), digest={digest or "—"}')
        print(f'страница: {rel["html_url"]}\nскачать: {asset["browser_download_url"]}')
        ok = same
        break
    time.sleep(5)
print('РЕЛИЗ ГОТОВ' if ok else 'АКТИВ НЕ ПОДТВЕРЖДЁН')
sys.exit(0 if ok else 1)
