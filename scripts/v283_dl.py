#!/usr/bin/env python3
# v283_dl.py — скачивание моделей Sketchfab API (трава×2) + поиск/скачивание
# колодца и мебели. Токен .sketchfabtokenc (пользовательский).
import urllib.request, json, os, sys, time

ROOT = '/home/z/my-project'
TOK = open(f'{ROOT}/.sketchfabtokenc').read().strip()

def api(url):
    req = urllib.request.Request(url, headers={'Authorization': f'Token {TOK}'})
    return json.loads(urllib.request.urlopen(req, timeout=60).read())

def download(uid, out):
    """скачать glTF модель по uid → out.glb (поллинг статуса)"""
    if os.path.exists(out) and os.path.getsize(out) > 10000:
        print(f'[skip] {out} уже есть'); return True
    req = urllib.request.Request(f'https://api.sketchfab.com/v3/models/{uid}/download',
                                 headers={'Authorization': f'Token {TOK}'})
    try:
        d = json.loads(urllib.request.urlopen(req, timeout=60).read())
        url = d.get('gltf', {}).get('url')
    except urllib.error.HTTPError as e:
        print(f'[ERR] {uid}: {e.code} {e.read()[:120]}'); return False
    if not url:
        print(f'[ERR] {uid}: нет gltf-ссылки (нет прав?)'); return False
    print(f'[dl] {uid} → {out}')
    urllib.request.urlretrieve(url, out)
    print(f'     {os.path.getsize(out)//1024} КБ')
    return True

def search(q, n=6):
    r = api(f'https://api.sketchfab.com/v3/search?type=models&q={urllib.parse.quote(q)}&downloadable=true&sort_by=-likeCount&count={n}')
    out = []
    for m in r.get('results', []):
        out.append({'uid': m['uid'], 'name': m['name'][:60], 'likes': m.get('likeCount', 0),
                    'verts': m.get('vertexCount', 0), 'size': round((m.get('archives', {}).get('gltf', {}) or {}).get('size', 0) / 1048576, 1)})
    return out

if __name__ == '__main__':
    import urllib.parse
    cmd = sys.argv[1]
    if cmd == 'dl':
        download(sys.argv[2], sys.argv[3])
    elif cmd == 'search':
        for r in search(' '.join(sys.argv[2:])):
            print(f"  {r['likes']:5d}♥ {r['verts']:7d}v {r['size']:6.1f}МБ  {r['uid'][:8]}  {r['name']}")
