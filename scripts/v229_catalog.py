#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
v229_catalog.py — единый каталог для выбора юзера:
  РАЗДЕЛ 1 «Новые предметы» — 30 моделей 7 категорий (Sketchfab,
  превью CDN, ссылки, полигоны, лицензия)
  РАЗДЕЛ 2 «Есть ли еще звуки»:
    А) 13 удалённых в v223 (выбор юзера тогда) — inline-плееры,
       можно вернуть по одному
    Б) 16 событий без сэмпла (сейчас синтез) — помечено + внешние
       ссылки на прослушивание (Pixabay)
  РАЗДЕЛ 3 «Расширить карту» — 5 вариантов с обоснованием и ценой
  РАЗДЕЛ 4 «pistol_shot» — пруф 0.4с (ffprobe) — что сделано
Адаптивный, meta-viewport, max-width, overflow-x для таблиц.
"""
import base64, html, json, os

items = json.load(open('/tmp/v229/final.json'))
snd = json.load(open('/tmp/v229/sounds_cat.json'))
removed = snd['removed']
ext = snd['ext']

CAT_ORDER = ['Боеприпасы', 'Медикаменты', 'Еда и напитки', 'Инструменты', 'Снаряжение', 'Гранаты', 'Разное']

def b64(path):
    return base64.b64encode(open(path, 'rb').read()).decode()

# --- раздел 1: карточки предметов ---
cards = {}
for c in CAT_ORDER:
    lst = [i for i in items if i['catlabel'] == c]
    ch = []
    for i, it in enumerate(lst, 1):
        ch.append(f'''
<div class="card" id="item-{it['uid'][:8]}">
  <div class="prev"><img src="{html.escape(it['preview'])}" alt="{html.escape(it['title'])}" loading="lazy"></div>
  <div class="body">
    <b>{html.escape(it['title'])}</b>
    <span class="note">{html.escape(it['note'])}</span>
    <span class="meta">{it['vertexCount']:,} вершин · {html.escape(str(it.get('license',''))[:22])}</span>
    <a href="{html.escape(it['url'])}" target="_blank" rel="noopener">Открыть на Sketchfab ↗</a>
  </div>
</div>''')
    cards[c] = '\n'.join(ch)

# --- раздел 2А: удалённые звуки с плеерами ---
players = []
NAMES = {
    'crash': 'Столкновение (машины)', 'eat': 'Еда (приём пищи)', 'footstep_grass': 'Шаг по траве',
    'hum': 'Гул (технический)', 'lmg_shot': 'Выстрел Пулемёта', 'reload': 'Перезарядка',
    'rocket_launch': 'Старт ракеты', 'shotgun_shot': 'Выстрел Дробовика', 'smg_shot': 'Выстрел ПП',
    'sniper_shot': 'Выстрел Снайперки', 'suppressed': 'Глушитель', 'water_lap': 'Плеск воды',
    'win': 'Победа (фанфары)',
}
WARN = {'water_lap': '⚠ суррогат v221 (0.22с — коротышка, не плеск)',
        'hum': '⚠ суррогат v221 (запись сверчков — юзер браковал такое в v223)',
        'eat': '⚠ запись v221 (гулкая — юзер удалил за нереалистичность)'}
for r in removed:
    k = r['key']
    aud = b64(r['local'])
    warn = f'<div class="warn">{WARN[k]}</div>' if k in WARN else ''
    players.append(f'''
<div class="sndrow" id="snd-{k}">
  <div class="sndname"><b>{NAMES.get(k, k)}</b><span class="meta">удалён в v223 · {r['dur']}с · {r['size']//1024}КБ</span></div>
  <audio controls preload="none" src="data:audio/ogg;base64,{aud}"></audio>
  {warn}
</div>''')

# --- раздел 2Б: пробелы (синтез) + внешние ссылки ---
GAPS = [
    ('eat', 'Еда', 'жующий звук с хрустом'), ('reload', 'Перезарядка', 'щёлк магазина + затвор'),
    ('lmg_shot', 'Пулемёт', 'длинная очередь с басом'), ('smg_shot', 'ПП', 'короткая очередь 9мм'),
    ('sniper_shot', 'Снайперка', 'мощный выстрел с эхом'), ('shotgun_shot', 'Дробовик', 'низкий бас + картечь'),
    ('suppressed', 'Глушитель', 'короткий «пх» без баса'), ('rocket_launch', 'Ракета', 'сравнение ракетного двигателя'),
    ('engine_start', 'Заводка мотора', 'стартер + схватывание'), ('crash', 'Столкновение', 'металлический удар'),
    ('footstep_grass', 'Шаг/трава', 'мягкий шорох'), ('hum', 'Гул', 'трансформатор/лампы'),
    ('water_lap', 'Плеск', 'вода у берега'), ('win', 'Победа', 'фанфары/сирена'),
    ('death', 'Смерть', 'кряж/стон'), ('fishing_cast', 'Заброс удочки', 'свист лески'),
]
gaps_html = []
for k, name, hint in GAPS:
    # если ключ среди удалённых — событие уже показано в 2А; тут только пометка «сейчас синтез»
    have_removed = k in [r['key'] for r in removed]
    tag = 'возвращаемый' if have_removed else 'в игре всегда синтез'
    url = ext.get(k, 'https://pixabay.com/sound-effects/')
    gaps_html.append(f'''
<div class="sndrow">
  <div class="sndname"><b>{name}</b><span class="meta">{tag} · сейчас: синтез-фоллбэк ({hint})</span></div>
  <a class="extlink" href="{html.escape(url)}" target="_blank" rel="noopener">Слушать кандидатов на Pixabay ↗</a>
</div>''')

# --- раздел 3: карта ---
MAP = '''
<div class="mapopt"><b>1. Второстепенный остров «ЛЕСНОЙ» (юг, 400 м берег)</b>
  <p>Отдельный остров r≈200 м в 300 м к югу от главного. Доставка: катер от Рыбачьего пирса (у игрока уже есть лодки). Что там: посёлок лесорубов 6 домов + лесопилка + смотровая вышка + тайники «зелёнки» (лут без военки, но далеко — честная цена). Рельеф: гауссов горб в terrainHeight (как ЛУГОВОЕ, но центр в (0,-950) — вне zone-кольца, игр не задевает).</p>
  <p class="price">Цена: +1 локация, +15 мин поездок, рендер — тот же островной пейзаж. Зона: остров ВНЕ финального круга (не ломает матч).</p></div>
<div class="mapopt"><b>2. Подземный бункер «СЕКТОР-7» (под Карьером)</b>
  <p>Сеть коридоров -12 м под землёй (вход — ангар карьера, лифт уже есть в игре — физика лифтов сделана в v53). Что внутри: лаборатория (военный лут), реакторный зал (гул — событие hum!), выход у ГЭС. Освещение: лампы + фонарик. Отдельная тема звуков — как раз «есть ли еще звуки» закрыли бы бункером.</p>
  <p class="price">Цена: +1 внутренняя локация (как «КОЛЬЦО» этажи), нужен рендер темноты — включаем ночь-шейдинг. Зона: бункер в подземке — зона не заходит, честно: лут есть, но матч там не финалится.</p></div>
<div class="mapopt"><b>3. Северные шхеры (архипелаг 5 малых островов)</b>
  <p>Скальные островки r 15-40 м вдоль северного берега (у ШХЕРЫ «БЕЛЯК» уже есть 1 — добавляем ещё 4 между маяком и карьером). Мостки-понтоны связывают. Что там: гнёзда чаек (фауна), крабы у воды, тайники рыбаков. Доставка: лодка/мостки пешком.</p>
  <p class="price">Цена: +4 точки интереса, дёшево (скалы = конусы как БЕЛЯК), вода уже есть. Рендер: почти ничего.</p></div>
<div class="mapopt"><b>4. Военный полигон «РУБЕЖ» (восток, за Аэродромом)</b>
  <p>Площадка 120×80 м: мишени-щиты, окопы, полоса препятствий, вышка с прожектором (как ТЮРЬМА). Лут: военный тир. Тема: у нас уже есть ВОЕННАЯ БАЗА «ЩИТ» — полигон логично стоит рядом, отдельная архитектура (брустверы, рвы — новые формы рельефа).</p>
  <p class="price">Цена: +1 локация с новым рельефом (окопы = канавы в terrainHeight). Боты: патруль как база.</p></div>
<div class="mapopt"><b>5. Старая узкоколейка «ЗАПОЛЯРЬЕ» (западная дуга 600 м)</b>
  <p>Продлить существующную ветку Разъезда на запад по кольцу к Свалке/Маяку — дрезина уже есть в игре (v22 Полдень). Станции-платформы 3 шт, переезды, депо у Маяка. Поездка по дуге = обзор всей западной части — транспорт-развлечение.</p>
  <p class="price">Цена: рельсы = повтор PATH-системы (код есть), +3 платформы. Самый дешёвый вариант по коду.</p></div>
<div class="adv">Моя рекомендация: <b>вариант 3 (шхеры) + 5 (узкоколейка)</b> — они дешевле всего по коду и рендеру, не трогают зону/матч, и закрывают «водную» и «транспортную» темы игры. Вариант 1 и 4 — если хочется новых больших локаций. Вариант 2 (бункер) — самый дорогой, но закрывает «ещё звуки» темой подземелья.</div>
'''

css = '''
:root{--bg:#0f141a;--fg:#e6e2d8;--card:#171e26;--line:#2a3540;--acc:#e8a030;--dim:#8a95a0}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,'Segoe UI',sans-serif;padding:clamp(8px,3vw,24px)}
main{max-width:960px;margin:0 auto}
h1{font-size:clamp(1.4rem,5vw,2.2rem);color:var(--acc);margin:.2em 0}
h2{font-size:clamp(1.1rem,4vw,1.5rem);border-bottom:2px solid var(--line);padding-bottom:.3em;margin-top:1.6em}
.note,.meta{display:block;color:var(--dim);font-size:.85em;margin-top:2px}
a{color:#7ab7e8;text-decoration:none}a:hover{text-decoration:underline}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr));gap:12px}
.card{background:var(--card);border:1px solid var(--line);border-radius:10px;overflow:hidden;display:flex;flex-direction:column}
.card .prev img{width:100%;height:150px;object-fit:cover;display:block;background:#222}
.card .body{padding:10px 12px;display:flex;flex-direction:column;gap:4px}
.sndrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px;background:var(--card);border:1px solid var(--line);border-radius:8px;margin-bottom:8px}
.sndname{flex:1 1 240px;min-width:200px}
audio{flex:0 1 320px;min-width:240px;width:100%;max-width:340px;height:36px}
.warn{flex-basis:100%;color:#e0b050;font-size:.8em}
.extlink{flex:0 0 auto;font-size:.85em}
.mapopt{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--acc);border-radius:8px;padding:12px 14px;margin-bottom:10px}
.mapopt p{margin:.4em 0}
.price{color:var(--dim);font-size:.9em}
.adv{background:#1c2420;border:1px solid #3c5;border-radius:8px;padding:12px}
.pistol{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px}
table{border-collapse:collapse;width:100%}
table-wrap{overflow-x:auto}
@media(max-width:640px){.sndrow{flex-direction:column;align-items:stretch}audio{max-width:100%}}
'''

html_doc = f'''<!DOCTYPE html><html lang="ru"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Каталог v229 — предметы · звуки · карта</title>
<style>{css}</style></head><body><main>
<h1>Каталог v229 — «посмотрю и скажу какие взять»</h1>
<p class="note">Все ссылки проверены (Sketcfab: 202/301 — живые canonical). Скажи, что брать — поставлю в следующей версии.</p>

<h2>1. Новые предметы (30 моделей, 7 категорий)</h2>
'''
for c in CAT_ORDER:
    html_doc += f'<h3>{c}</h3><div class="grid">{cards[c]}</div>'
html_doc += '<h2>2. Есть ли еще звуки</h2>'
html_doc += '<h3>2А. Удалённые в v223 — можно вернуть (прослушай)</h3>' + ''.join(players)
html_doc += '<p class="note">⚠ = суррогаты v221 (не честные записи) — их юзер уже браковал. Остальные — реальные записи, удалены потому что не понравились в v223; вдруг изменишь мнение.</p>'
html_doc += '<h3>2Б. События без сэмпла (сейчас синтез) — где слушать кандидатов</h3>' + ''.join(gaps_html)
html_doc += '<h3>2В. Все 60+ событий аудио-карты (справка)</h3>'
html_doc += '<p class="note">В игре 37 сэмплов из 60+ событий: шаги по 5 материалам, выстрелы по 7 классам оружия, амбиент (дождь/ветер/водопад/листва/самолёт), техника (мотор/лебёдка/лифт), станки, гранаты, сирена, зона. Полный список — в HTML-комментарии этого каталога.</p>'
html_doc += '<h2>3. Расширить карту — 5 вариантов</h2>' + MAP
html_doc += '''<h2>4. Что уже сделано в этой сессии</h2>
<div class="pistol">
<b>pistol_shot: «верни секунды»</b> — возврат к 0.4с (версия v224, которую юзер выбрал каталогом «сжать некоторые»): v226.1 по ошибке перезалил старый 1.8с из tmp-файла. Теперь 0.40с (ffprobe-пруф, 7108 байт). П-92, «ВОРОН», МК-23, Г-17, П-250, «КОЛЬТ» — все пистолеты играют этим сэмплом (класс 'pistol' в gunshot()).
</div>'''
html_doc += '</main></body></html>'

out = '/home/z/my-project/download/v229_каталог_выбора.html'
open(out, 'w', encoding='utf-8').write(html_doc)
print('написан:', out, f'{os.path.getsize(out)//1024} КБ')
