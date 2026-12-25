#!/usr/bin/env python3
"""Проверка модели Sketchfab через публичный API: лицензия, полигонаж, размер.
Использование: python3 sf_check.py <url1> [url2] ... или с uid-ами.
Пишет результаты в /home/z/my-project/scripts/sf_results.jsonl (append)."""
import json, re, sys, urllib.request, time

def check(url):
    m = re.search(r'([0-9a-f]{32})', url)
    if not m:
        return {'url': url, 'error': 'no uid'}
    uid = m.group(1)
    req = urllib.request.Request(f'https://api.sketchfab.com/v3/models/{uid}',
                                 headers={'User-Agent': 'Mozilla/5.0'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.load(r)
    except Exception as e:
        return {'url': url, 'uid': uid, 'error': str(e)}
    lic = d.get('license')
    lic_label = lic.get('label') if isinstance(lic, dict) else lic
    lic_url = lic.get('url') if isinstance(lic, dict) else None
    res = {
        'url': f"https://sketchfab.com/3d-models/{d.get('slug','')}_{uid}",
        'uid': uid,
        'name': d.get('name'),
        'author': (d.get('user') or {}).get('displayName'),
        'license': lic_label,
        'license_url': lic_url,
        'downloadable': d.get('isDownloadable'),
        'vertices': d.get('vertexCount'),
        'triangles': d.get('faceCount'),
        'archives': [{'size': a.get('size'), 'format': (a.get('modelFile') or {}).get('format')} for a in (d.get('archives') or [])],
        'published': d.get('publishedAt'),
    }
    return res

if __name__ == '__main__':
    out = []
    for u in sys.argv[1:]:
        r = check(u)
        print(json.dumps(r, ensure_ascii=False))
        out.append(r)
        time.sleep(0.4)
    with open('/home/z/my-project/scripts/sf_results.jsonl', 'a') as f:
        for r in out:
            f.write(json.dumps(r, ensure_ascii=False) + '\n')
