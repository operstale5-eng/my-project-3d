"""
v229_previews.py — превью-URL для отобранных моделей:
GET /v3/models/{uid} (без авторизации — публичные данные),
берём thumbnails.url (Sketchfab CDN).
"""
import json, subprocess, time

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
items = json.load(open('/tmp/v229/final.json'))

for it in items:
    uid = it['uid']
    r = subprocess.run(['curl', '-s', '-m', '20', '-A', UA,
                         f'https://api.sketchfab.com/v3/models/{uid}'], capture_output=True, text=True)
    try:
        d = json.loads(r.stdout)
        th = d.get('thumbnails') or {}
        imgs = th.get('images') or [] if isinstance(th, dict) else []
        it['preview'] = (imgs[0].get('url') if imgs else '') or ''
    except Exception:
        pass
    time.sleep(0.5)

json.dump(items, open('/tmp/v229/final.json', 'w'), ensure_ascii=False, indent=1)
ok = sum(1 for i in items if i.get('preview', '').startswith('http'))
print('превью получено:', ok, '/', len(items))
for i in items[:5]:
    print(' ', i['title'][:30], '→', i['preview'][:70])
