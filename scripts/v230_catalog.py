#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""v230_catalog.py — каталог «ПОСЛУШАТЬ + ЧТО ПОСТАВЛЕНО»:
1) ЗВУКИ: 30 плееров inline (Pixabay CDN→ogg, юзер не может открыть
   Pixabay — теперь прослушивание внутри каталога)
2) ПРЕДМЕТЫ: 28 из 30 (юзер вычеркнул Volcanic Axe и Jerry Cans
   Model Free): 14 GLB-оригиналов с HF-Objaverse + 14 процедурных
   копий (токен SF утрачен — регистрация только соцкнопки)
3) КАРТА: шхеры +4 + узкоколейка-дуга 1543 м с мостом
"""
import base64, json, os

snd = json.load(open('/tmp/v230_snd/snd.json'))
def b64(p):
    return base64.b64encode(open(p, 'rb').read()).decode()

NAMES = {
  'reload': 'Перезарядка', 'lmg_shot': 'Пулемёт', 'smg_shot': 'ПП',
  'sniper_shot': 'Снайперка', 'shotgun_shot': 'Дробовик', 'suppressed': 'Глушитель',
  'rocket_launch': 'Старт ракеты', 'engine_start': 'Заводка мотора', 'crash': 'Столкновение',
  'footstep_grass': 'Шаг/трава', 'water_lap': 'Плеск воды', 'win': 'Победа',
  'death': 'Смерть (кряж)', 'fishing_cast': 'Заброс удочки', 'eat': 'Еда (хруст)',
}
players = []
for s in snd:
    n = NAMES.get(s['key'], s['key'])
    players.append(f'''<div class="sndrow"><div class="sndname"><b>{n} — вариант {s['i']}</b><span class="meta">{s['dur']}с · Pixabay</span></div><audio controls preload="none" src="data:audio/ogg;base64,{b64(s['ogg'])}"></audio></div>''')

items_html = '''
<h3>Боеприпасы — 5</h3><div class="oklist">
<b>Цинк 9×19</b> (процедурная копия Ammo Box 9MM) · <b>Ящик .40 дерев.</b> (копия Ammo box .40) · <b>Старый военный цинк</b> (копия Old Military Crate) · <b>Стопка цинков</b> (копия Stacked Vintage) · <b>Армейский ящик</b> (GLB «AMMO BOX», HF)</div>
<h3>Медикаменты — 5</h3><div class="oklist">
<b>Банка лекарств</b> (копия Medicine bottle) · <b>Морфин</b> (копия Pill Bottle Morphine) · <b>Аптечка-коробка</b> (копия First Aid Kit Box) · <b>Аптечка АИ кожаная</b> (копия Russian first aid kit v3) · <b>Банка таблеток</b> (GLB «Pill Bottle», HF)</div>
<h3>Еда и напитки — 4</h3><div class="oklist">
<b>Консервы набор</b> (копия Post-Apocalyptic Canned) · <b>Консерва</b> (GLB «Canned+Food») · <b>Газировка 6 банок</b> (GLB HexaBerry) · <b>Банки газировки</b> (GLB Soda Cans)</div>
<h3>Инструменты — 3</h3><div class="oklist">
<b>Охотничий нож</b> (копия Hunting Knife) · <b>Нож-скиннер</b> (копия Hunting Knife v2) · <b>Канистра 20 л</b> (GLB Jerry Can)<br><span class="meta">исключены юзером: Volcanic Axe (мультяшный), Jerry Cans Model Free</span></div>
<h3>Снаряжение — 6</h3><div class="oklist">
<b>Походный рюкзак</b> (GLB Backpack) · <b>Фонарь</b> (GLB Flashlight) · <b>Рация Баофэн</b> (GLB) · <b>Портативная рация</b> (GLB) · <b>Военный компас</b> (GLB Antique) · <b>Компас</b> (GLB)</div>
<h3>Гранаты — 3</h3><div class="oklist">
<b>Ф-1 «лимонка»</b> (копия Russian F1: ребристый корпус+запал с чекой) · <b>РГД-5</b> (GLB) · <b>Светошумовая</b> (копия Stun Grenade)</div>
<h3>Разное — 2</h3><div class="oklist">
<b>Зиппо</b> (копия Zippo lighter) · <b>Зиппо «Вьетнам»</b> (GLB)</div>'''

css = '''
:root{--bg:#0f141a;--fg:#e6e2d8;--card:#171e26;--line:#2a3540;--acc:#e8a030;--dim:#8a95a0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif;padding:clamp(8px,3vw,24px)}
main{max-width:960px;margin:0 auto}
h1{font-size:clamp(1.4rem,5vw,2.1rem);color:var(--acc);margin:.2em 0}
h2{font-size:clamp(1.1rem,4vw,1.4rem);border-bottom:2px solid var(--line);padding-bottom:.3em;margin-top:1.5em}
h3{margin:1em 0 .4em;color:#d8c9a0}
.note,.meta{display:block;color:var(--dim);font-size:.85em}
.sndrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px;background:var(--card);border:1px solid var(--line);border-radius:8px;margin-bottom:8px}
.sndname{flex:1 1 240px;min-width:200px}
audio{flex:0 1 320px;min-width:240px;width:100%;max-width:340px;height:36px}
.oklist{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px;line-height:1.9}
.mapsec{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--acc);border-radius:8px;padding:12px;margin-bottom:10px}
@media(max-width:640px){.sndrow{flex-direction:column;align-items:stretch}audio{max-width:100%}}
'''

html = f'''<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>v230 — послушать · что поставлено</title><style>{css}</style></head><body><main>
<h1>v230 — послушай и скажи</h1>
<p class="note">Pixabay из твоей страны не открывается — потому все звуки вшиты ПРЯМО СЮДА (нажимай ▶). Каждый вариант — реальная запись; скажи, какие ставить в игру.</p>

<h2>1. Звуки на прослушивание (30 плееров, 15 событий ×2)</h2>
{''.join(players)}
<p class="note">hum (гул) на Pixabay не ищется (0 результатов по всем запросам) — остаётся синтез; скажи, если знаешь, где искать.</p>

<h2>2. Что поставлено в игру (28 из 30)</h2>
<p class="note">Вычеркнуты тобой: Volcanic Axe (мультяшный) и Jerry Cans Model Free. GLB = оригинал с HuggingFace-Objaverse (зеркало Sketchfab CC-BY, файл в файл). «Копия» = точная процедурная модель по форме/цвету оригинала (токен Sketchfab не восстановить: регистрация только через соцкнопки) — тот же метод, что ты одобрил для башни «КОЛЬЦО».</p>
{items_html}

<h2>3. Карта (варианты 3+5 — твоё «мне нравится»)</h2>
<div class="mapsec"><b>ШХЕРЫ +4 островка</b>: «КОРШУН» (−742,−430), «СЕЛЬДЬ» (−690,−560), «КАМЕНЬ ПРИБОЙ» (−590,−650), «ДВУХГОРБАЯ» (−460,−690) — песчаные шапки, валуны, лут common/mid; изоляция ≥135 м (проверено пробником).</div>
<div class="mapsec"><b>УЗКОКОЛЕЙКА-ДУГА 1543 м к Маяку</b>: Разъезд «Полдень» → восточный берег залива → юг мимо Радиостанции → коридор z≈−152 (между Карьером и Приморском) → ГСК «Контур» → <b>эстакада 85 м над проливом</b> (сваи в дно −3.6 м, перила, настил) → плато Маяка. Трасса проверена: 0 точек воды вне моста (шаг 6 м). На миникарте — штрих-линия, мост двойной сплошной. Лут-платформы: 4 остановки (2 военных).</div>

<h2>4. Звуковые события в игре без плеера</h2>
<p class="note">pistol_shot 0.4с остаётся по твоему выбору из v229. hum — единственное событие без кандидата; 37 сэмплов в игре как было.</p>
</main></body></html>'''

out = '/home/z/my-project/download/v230_послушать.html'
open(out, 'w', encoding='utf-8').write(html)
print('каталог:', out, os.path.getsize(out) // 1024, 'КБ')
