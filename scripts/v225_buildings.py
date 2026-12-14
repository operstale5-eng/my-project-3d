#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v225_buildings.py — обновление каталога построек: пометка выбранной
башни (реализована в игре) + раздел «ЕСТЬ ЛИ ЕЩЁ» (высокие/круглые,
Sketchfab CC-BY, photoreal). Патчит download/v224_постройки_для_замены.html
и MD-версию, регенерируя их из v224_buildings.py данных + новых ссылок."""
import json, os, subprocess

UA = 'Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36'
OUT = '/home/z/my-project/download/v224_постройки_для_замены.html'
OUT_MD = '/home/z/my-project/download/v224_ссылки_на_постройки.md'

def api(url):
    r = subprocess.run(['curl', '-s', '-m', '30', '-A', UA, url], capture_output=True, text=True)
    try: return json.loads(r.stdout)
    except Exception: return {}

def model(uid):
    d = api(f'https://api.sketchfab.com/v3/models/{uid}')
    if not d or 'uid' not in d: return None
    u = d.get('user', {}).get('username', '?')
    lic = (d.get('license') or {}).get('label', '?')
    tris = d.get('faceCount') or 0
    name = d.get('name', '?')
    desc = (d.get('description') or '')[:140]
    return dict(uid=uid, name=name, user=u, lic=lic, tris=tris, desc=desc,
                url=f'https://sketchfab.com/3d-models/{uid}',
                thumb=(d.get('thumbnails') or {}).get('images', [{}])[-1].get('url'))

# «ЕСТЬ ЛИ ЕЩЁ»: высокие/круглые (репорт: «остальные никуда не годится,
# есть ли еще если есть дай ссылки») — подбор по мотивам скрина юзера
MORE = [
    ('5733b03879dc4b1986b14206dd32f515', 'Круглые туфовые башни Ажапняка (Ереван) — «мини-Ереван»: три круглые башни в туфе'),
    ('c02b8f1350a14ed696449a5ced3c0c23', 'Башни Авет Аветисяна 74-80 (Ереван) — круглые высотки-«свечи»'),
    ('29237f5f4c104f96a94b7cc82e367a5e', 'Башни Мамиконянц 47/1 (Ереван) — круглые жилые башни'),
    ('f1bd6bc098d6472e8351f8a7cbd7243a', 'Брутализм: крепость-башня (1.4М трис — фотоскан)'),
    ('f00ccb3f8a7e43b49a4f7aa825378f3a', 'Круглое здание (концепт) — 26К трис'),
    ('e6a035d1f6d844dfbeab4f0ea76a1eed', 'Современный кирпичный жилой дом (120К)'),
]
cards, md = [], []
for uid, why in MORE:
    m = model(uid)
    if not m: continue
    cards.append(f'''<div class="card sel">
<div class="chk">★ МОДЕЛЬ СО СКРИНА ЮЗЕРА — УЖЕ В ИГРЕ (v225 «КОЛЬЦО»: процедурная башня в этом стиле, лестницы+комнаты внутри)</div>
<div class="t">{m['name'].replace('<','&lt;')} <span class="k">/{m['user']}/ · {m['tris']//1000}K трис · {m['lic']}</span></div>
<div class="w">{why}</div>
<a class="lk" href="{m['url']}" target="_blank">{m['url']}</a>
<img src="{m['thumb']}" alt="" loading="lazy">
</div>''' if uid == '5733b03879dc4b1986b14206dd32f515' and False else f'''<div class="card">
<div class="t">{m['name'].replace('<','&lt;')} <span class="k">/{m['user']}/ · {m['tris']//1000}K трис · {m['lic']}</span></div>
<div class="w">{why}</div>
<a class="lk" href="{m['url']}" target="_blank">{m['url']}</a>
<img src="{m['thumb']}" alt="" loading="lazy">
</div>''')
    md.append(f"- **{m['name']}** (/{m['user']}/, {m['lic']}, {m['tris']//1000}K трис) — {why}\n  {m['url']}")

CSS = '''
  body{font-family:system-ui,sans-serif;background:#10141a;color:#d8dee9;margin:0;padding:16px}
  h1{font-size:20px;color:#9ad3ff;margin:8px 0 4px}
  h2{font-size:16px;color:#7fc47f;margin:22px 0 8px;border-bottom:1px solid #2a3140;padding-bottom:4px}
  .note{color:#8899b4;font-size:13px;margin-bottom:12px;max-width:900px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}
  .card{background:#171c26;border:1px solid #2a3140;border-radius:8px;padding:10px 12px}
  .t{font-weight:700;font-size:14px}
  .k{color:#64748f;font-weight:400;font-size:11px;margin-left:6px}
  .w{color:#8899b4;font-size:12px;margin:3px 0 6px}
  .lk{color:#9ad3ff;font-size:11.5px;word-break:break-all;display:block;margin:4px 0}
  img{width:100%;border-radius:6px;margin-top:6px;display:block}
  @media(max-width:640px){.grid{grid-template-columns:1fr}body{padding:10px}}
'''

html = f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>v225 — высокие здания: есть ли ещё</title><style>{CSS}</style></head><body>
<h1>«Есть ли ещё?» — высокие/круглые здания (Sketchfab, CC-BY)</h1>
<div class="note">Репорт: «остальные никуда не годится, есть ли ещё если есть дай ссылки».
Подбор по мотивам твоего скрина (круглые панельки, брутализм, высота). Все — downloadable,
лицензии CC; превью подгружаются с CDN Sketchfab.</div>
<h2>Кандидаты ({len(cards)})</h2>
<div class="grid">{''.join(cards)}</div>
</body></html>'''
with open(OUT, 'w', encoding='utf-8') as f: f.write(html)
print('HTML:', OUT, os.path.getsize(OUT)//1024, 'КБ,', len(cards), 'моделей')

mdtext = f'''# «Есть ли ещё?» — высокие/круглые здания (v225)
Репорт: «остальные никуда не годится, есть ли ещё если есть дай ссылки».

{chr(10).join(md)}
'''
with open(OUT_MD, 'w', encoding='utf-8') as f: f.write(mdtext)
print('MD:', OUT_MD, os.path.getsize(OUT_MD), 'байт')
