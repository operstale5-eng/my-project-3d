#!/usr/bin/env python3
# v244_sketchfab.py — работа с Sketchfab API v3 (токен из .sftokenc, не печатается)
#   info <uid>...            — карточка модели (имя, автор, лицензия, полигоны, downloadable)
#   download <uid> <outdir>  — скачать glTF-архив модели в пустой каталог
#   search <query> [n]       — поиск: downloadable, лицензия, полигоны, ссылки
import json, os, sys, time, urllib.request, urllib.parse, urllib.error

ROOT = '/home/z/my-project'
API = 'https://api.sketchfab.com/v3'


def token():
    return open(os.path.join(ROOT, '.sftokenc')).read().strip()


def get(url, retries=3):
    req = urllib.request.Request(url, headers={'Authorization': 'Token ' + token()})
    for i in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(5 * (i + 1)); continue
            return {'_error': e.code, '_body': e.read().decode('utf-8', 'replace')[:200]}
        except Exception as e:  # сетевая ошибка
            if i == retries - 1:
                return {'_error': str(e)}
            time.sleep(3)
    return {'_error': 'retries'}


def info(uid):
    d = get(f'{API}/models/{uid}')
    if '_error' in d:
        print(f'{uid}: ОШИБКА {d}'); return
    lic = (d.get('license') or {}).get('slug') or (d.get('license') or {}).get('label')
    print(f"{uid} | {d.get('name')} | автор: {(d.get('user') or {}).get('displayName')} "
          f"| лицензия: {lic} | полигонов: {d.get('faceCount')} | вершин: {d.get('vertexCount')} "
          f"| downloadable: {d.get('isDownloadable')} | зрителей: {d.get('viewerCount')} "
          f"| лайков: {d.get('likeCount')}\n    {d.get('viewerUrl')}")

    # архивы, доступные для скачивания
    dl = get(f'{API}/models/{uid}/download')
    if '_error' in dl:
        print(f'    download: ОШИБКА {dl}'); return
    for k in ('gltf', 'gltfZip', 'usdz'):
        v = dl.get(k)
        if v:
            print(f"    {k}: {v.get('size')} байт, истекает {time.strftime('%H:%M:%S', time.localtime(v.get('expires')))}")


def download(uid, outdir):
    outdir = os.path.abspath(outdir)
    os.makedirs(outdir, exist_ok=True)
    dl = get(f'{API}/models/{uid}/download')
    if '_error' in dl:
        print('download: ОШИБКА', dl); sys.exit(1)
    fmt = 'gltfZip' if dl.get('gltfZip') else 'gltf'
    url = dl[fmt]['url']
    name = urllib.parse.unquote(urllib.parse.urlparse(url).path.split('/')[-1]) or f'{uid}_{fmt}.zip'
    dst = os.path.join(outdir, name)
    if not os.path.exists(dst):
        tmp = dst + '.part'
        with urllib.request.urlopen(url, timeout=120) as r, open(tmp, 'wb') as f:
            while True:
                chunk = r.read(1 << 20)
                if not chunk: break
                f.write(chunk)
        os.replace(tmp, dst)
    print(f'{dst} | {os.path.getsize(dst)} байт')


def search(q, n=12, extra=''):
    url = f'{API}/search?type=models&q={urllib.parse.quote(q)}&downloadable=true&count={n}{extra}'
    d = get(url)
    if '_error' in d:
        print('search: ОШИБКА', d); return
    print(f'== «{q}» — всего результатов: {d.get("totalCount", "?")}')
    for i, m in enumerate(d.get('results', []), 1):
        lic = (m.get('license') or {}).get('slug') or '?'
        st = m.get('status') or {}
        print(f"{i:2d}. {m.get('name')} | {(m.get('user') or {}).get('displayName')} | {lic} "
              f"| полигонов: {m.get('faceCount')} | лайков: {m.get('likeCount')} | {m.get('viewerUrl')}")
        if st.get('isReviewed') is False:
            print('     (не проверен модерацией)')


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'info':
        for u in sys.argv[2:]: info(u)
    elif cmd == 'download':
        download(sys.argv[2], sys.argv[3])
    elif cmd == 'search':
        search(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 12,
               sys.argv[4] if len(sys.argv) > 4 else '')
    else:
        print(__doc__)
