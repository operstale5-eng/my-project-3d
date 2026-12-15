#!/usr/bin/env python3
# v236_catalog.py — страница прослушивания настоящих записей (животные игры + окружение)
# в стиле каталога v224: один самодостаточный HTML, плееры вшиты base64,
# у каждой записи номер, лицензия, автор и ссылка на Commons, кнопки «оставить / убрать».
#   python3 scripts/v236_catalog.py
# Вход:  scripts/v236_meta.json (описания), .v236_clips/*.opus (фрагменты),
#        public/sounds/*.ogg (текущие фоны игры — для сравнения).
# Выход: download/v236_каталог_звуков_животные_и_окружение.html,
#        download/v236_звуки_лицензии.txt
import base64, html, json, os, re, subprocess

ROOT = '/home/z/my-project'
meta = json.load(open(f'{ROOT}/scripts/v236_meta.json', encoding='utf-8'))
OUT = f'{ROOT}/download/v236_каталог_звуков_животные_и_окружение.html'
OUT_LIC = f'{ROOT}/download/v236_звуки_лицензии.txt'

SECTIONS = [
    ('Олень', 'В игре олень (модель elk_hq) сейчас полностью беззвучен. Предлагаемое использование: '
              'голос при бегстве от игрока (короткий окрик) и рёв в период гона — редкие крики в лесной зоне, '
              'громкость по дистанции до животного.'),
    ('Лиса', 'Лиса (fox_hq) тоже беззвучна. Предлагаю: ночные крики — редкие, только в лесной и полевой зоне '
             'после заката; днём — короткий «барк» при бегстве.'),
    ('Заяц / кролик', 'Открытой записи зайца в сети не нашлось — единственный кандидат это кролик (CC0). '
                      'Заяц в природе почти беззвучен: реалистичный вариант — не давать ему голоса при беге, '
                      'а писк оставить на момент попадания.'),
    ('Лес днём', 'Замена текущего короткого лупа «birds» (8 с, моно 32 кГц): набор голосов, которые '
                 'переключаются случайно поверх непрерывного фона леса. Сначала голоса по отдельности.'),
    ('Поле и луга', 'Голоса открытых пространств: жаворонок и перепел — на полях между лесами, остальные — '
                    'на опушках и у деревень.'),
    ('Ночь', 'Замена текущего ночного фона «insects» (12 с, моно 32 кГц): совы, козодой, лягушки и жабы '
             'как ночные события + непрерывный ночной фон пруда/леса.'),
    ('Вода и побережье', 'Замена «water_lap» (9 с): волны, прибой, утки и чайки — на побережье и озёрах, '
                         'рузей и водопад — у рек; выпь и погоныш — в камышах.'),
    ('Лес как фон, ветер', 'Готовые непрерывные фоны леса (рассвет, день, вечер, ветер) — кандидаты на '
                           'базовый луп леса вместо синтезированных «birds» + «leaves».'),
    ('Дождь и гроза', 'Замены текущих «rain», «thunder» (моно 32 кГц): дождь в лесу, дождь по стеклу, '
                      'удары грома вдали и вблизи.'),
]
CURRENT = [('birds', 'Птицы днём — фон леса и города'), ('leaves', 'Листва/ветер — фон леса'),
           ('insects', 'Насекомые — фон ночи'), ('water_lap', 'Плеск воды — у воды'),
           ('wind', 'Ветер — высота/парашют'), ('rain', 'Дождь'), ('thunder', 'Гром'),
           ('waterfall', 'Водопад')]


def esc(s):
    return html.escape(str(s), quote=True)


def data_uri(path):
    mime = 'audio/ogg' if path.endswith('.ogg') else 'audio/ogg'
    return f'data:{mime};base64,' + base64.b64encode(open(path, 'rb').read()).decode('ascii')


def dur_of(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                         capture_output=True, text=True).stdout.strip()
    try:
        return float(out)
    except ValueError:
        return 0.0


def author_line(v):
    lic = v['license']
    if 'British Library' in v['credit']:
        cat = re.search(r'\((W1CDR\d+ BD\d+)\)', v['title'])
        who = 'Британская библиотека (British Library)' + (f', архив sounds.bl.uk, кат. {cat.group(1)}' if cat else '')
    else:
        who = v['artist'] or 'автор не указан на странице файла'
    notes = []
    if v.get('src_rate') and v['src_rate'] < 22050:
        notes.append(f'источник {v["src_rate"] // 1000} кГц — низкое качество')
    if v.get('gain_db', 0) >= 25:
        notes.append(f'тихая запись, усилена на {v["gain_db"]:+.0f} дБ — возможен фоновый шум')
    if lic == 'Copyrighted free use':
        notes.append('не стандартная лицензия (свободное использование) — для игры рекомендую только CC')
    return who, notes


def lic_short(lic):
    return {'CC BY-SA 4.0': 'CC BY-SA 4.0', 'CC BY-SA 3.0': 'CC BY-SA 3.0', 'CC BY 4.0': 'CC BY 4.0', 'CC BY 3.0': 'CC BY 3.0',
            'CC0': 'CC0 (общественное достояние)', 'Public domain': 'Общественное достояние',
            'Copyrighted free use': 'Copyrighted free use'}.get(lic, lic)


cards_html = []
lic_lines = ['# v236 — звуки-кандидаты: лицензии и авторы (Wikimedia Commons)', '',
             'Формат: номер | запись | файл на Commons | лицензия | автор | оригинал (длительность, частота, каналы)', '']
sec_of = {g: i + 1 for i, (g, _) in enumerate(SECTIONS)}
counters = {}
for k, v in meta.items():
    if 'error' in v:
        continue
    g = v['group']
    counters[g] = counters.get(g, 0) + 1
    num = f'{sec_of[g]}.{counters[g]}'
    v['num'] = num
    clip = f'{ROOT}/.v236_clips/{k}.opus'
    who, notes = author_line(v)
    ch = {1: 'моно', 2: 'стерео'}.get(v.get('src_ch'), '')
    note = (' · ' + ' · '.join(notes)) if notes else ''
    cards_html.append(
        f'<div class="card" id="c_{esc(k)}" data-num="{num}" data-key="{esc(k)}" data-sec="{sec_of[g]}">'
        f'<div class="t"><span class="n">{num}</span> {esc(v["desc"])}</div>'
        f'<audio controls preload="none" src="{data_uri(clip)}"></audio>'
        f'<div class="m">фрагмент {v["clip_secs"]:.0f} с (с {v["start"]:.0f} с) · оригинал {v["src_dur"]:.0f} с · '
        f'{v["src_rate"] / 1000:g} кГц · {ch}{note}</div>'
        f'<div class="d">{esc(lic_short(v["license"]))} · {esc(who)} · '
        f'<a href="{esc(v["page"])}" target="_blank" rel="noopener">страница файла ↗</a></div>'
        f'<div class="b"><button type="button" class="keep">Оставить</button>'
        f'<button type="button" class="drop">Убрать</button><span class="st"></span></div>'
        f'</div>')
    lic_lines.append(f'{num} | {v["desc"]} | {v["title"]} | {v["license"]} | {who} | {v["page"]} | '
                     f'оригинал {v["src_dur"]:.0f} с, {v["src_rate"]} Гц, {v["src_ch"]} кан., скачан {v["size"]} байт')

# готовые разделы: карточки группы + вступление + «проиграть подряд»
sections_html = []
for i, (g, intro) in enumerate(SECTIONS):
    cards = [c for c, (k, v) in zip(cards_html, [(k, v) for k, v in meta.items() if 'error' not in v]) if v['group'] == g]
    if not cards:
        continue
    sections_html.append(
        f'<h2 id="s{i + 1}">{i + 1}. {esc(g)} <span class="cnt">({len(cards)})</span></h2>'
        f'<p class="intro">{esc(intro)}</p>'
        f'<button type="button" class="playall" data-sec="{i + 1}">▶ прослушать раздел подряд</button>'
        f'<div class="grid">{"".join(cards)}</div>')

current_html = []
for k, title in CURRENT:
    p = f'{ROOT}/public/sounds/{k}.ogg'
    if os.path.exists(p):
        current_html.append(
            f'<div class="card dim"><div class="t">{esc(title)} <span class="k">{k}</span></div>'
            f'<audio controls preload="none" src="{data_uri(p)}"></audio>'
            f'<div class="d">текущий файл игры: {dur_of(p):.1f} с, моно 32 кГц</div></div>')

total = sum(counters.values())
page = f'''<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>СТАЛЬНОЙ РЕВЕРС v236 — звуки животных и окружения: оставить или убрать</title>
<style>
  body {{ font-family: system-ui, -apple-system, "Segoe UI", sans-serif; background: #10141a; color: #d8dee9; margin: 0; padding: 16px; }}
  h1 {{ font-size: clamp(1.1rem, 3.2vw, 1.5rem); color: #9ad3ff; margin: 8px 0 6px; }}
  h2 {{ font-size: clamp(1rem, 2.6vw, 1.2rem); color: #7fc47f; margin: 26px 0 6px; border-bottom: 1px solid #2a3140; padding-bottom: 4px; }}
  .cnt {{ color: #8899b4; font-weight: 400; font-size: 0.85em; }}
  .note, .intro {{ color: #8899b4; font-size: 14px; line-height: 1.45; margin: 0 0 10px; max-width: 900px; }}
  .intro {{ margin-bottom: 8px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 12px; }}
  .card {{ background: #171c26; border: 1px solid #2a3140; border-radius: 8px; padding: 10px 12px; min-width: 0; }}
  .card.dim {{ opacity: 0.8; border-style: dashed; }}
  .card.keep {{ border-color: #3fae5a; box-shadow: inset 0 0 0 1px #3fae5a; }}
  .card.drop {{ opacity: 0.55; border-style: dashed; }}
  .t {{ font-weight: 700; font-size: 14px; }}
  .n {{ color: #ffd84d; margin-right: 4px; }}
  .k {{ color: #64748f; font-weight: 400; font-size: 11px; margin-left: 6px; }}
  .m {{ color: #8899b4; font-size: 12px; margin: 4px 0; }}
  .d {{ color: #56637d; font-size: 11px; margin-top: 4px; overflow-wrap: anywhere; }}
  .d a {{ color: #7fa7c9; }}
  audio {{ width: 100%; max-width: 100%; height: 34px; margin: 4px 0; display: block; }}
  .b {{ display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 6px; }}
  .b button {{ font: inherit; font-size: 13px; padding: 4px 10px; border-radius: 6px; cursor: pointer; border: 1px solid #3a4558; background: #10141a; color: #d8dee9; }}
  .b button.keep.on {{ background: #2e7d43; border-color: #3fae5a; color: #fff; }}
  .b button.drop.on {{ background: #8a3a3a; border-color: #c0605a; color: #fff; }}
  .st {{ font-size: 12px; color: #8899b4; }}
  .playall {{ font: inherit; font-size: 13px; padding: 4px 10px; border-radius: 6px; cursor: pointer; border: 1px solid #3a4558; background: #10141a; color: #9ad3ff; margin-bottom: 10px; }}
  .bar {{ position: sticky; top: 0; z-index: 5; background: #0d1117ee; border: 1px solid #2a3140; border-radius: 8px; padding: 8px 10px; margin: 10px 0 4px; display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; font-size: 13px; }}
  .bar b {{ color: #ffd84d; }}
  .bar button {{ font: inherit; font-size: 13px; padding: 4px 10px; border-radius: 6px; cursor: pointer; border: 1px solid #3a4558; background: #171c26; color: #d8dee9; }}
  textarea {{ display: none; width: 100%; max-width: 100%; box-sizing: border-box; min-height: 90px; background: #0d1117; color: #d8dee9; border: 1px solid #2a3140; border-radius: 6px; font: 13px/1.4 monospace; }}
  textarea.show {{ display: block; }}
  .ok {{ color: #7fc47f; }}
  @media (max-width: 640px) {{ body {{ padding: 10px; }} .grid {{ grid-template-columns: 1fr; }} }}
</style>
</head>
<body>
<h1>СТАЛЬНОЙ РЕВЕРС — v236: настоящие звуки животных и окружения</h1>
<p class="note">В игре сейчас нет ни одного голоса животного: олень, лиса и заяц беззвучны, а фоны леса, ночи и воды —
короткие лупы (раздел «Сейчас в игре» внизу для сравнения). Здесь {total} настоящих полевых записей с Wikimedia Commons
(Британская библиотека, xeno-canto, Freesound и записи натуралистов), у каждой указаны лицензия и автор.
Прослушай и реши: <b>оставить</b> (брать в игру) или <b>убрать</b>. Кнопки запоминают выбор на этом устройстве;
кнопка «Скопировать выбор» собирает список — вставь его мне в ответ, или просто напиши
«выбор юзера: оставить 1.1, 2.3, 5.7; убрать 1.4».</p>
<div class="bar" id="bar">
  <span>Оставлено: <b id="k">0</b></span><span>Убрано: <b id="d">0</b></span><span>Не решено: <b id="u">{total}</b></span>
  <button type="button" id="copy">Скопировать выбор</button>
  <span class="ok" id="copied"></span>
</div>
<textarea id="out" readonly placeholder="Выбор юзера v236 — список появится здесь"></textarea>
{''.join(sections_html)}
<h2>Сейчас в игре (для сравнения)</h2>
<p class="intro">Так звучат фоны сейчас: короткие моно-лупы 32 кГц. Кандидаты выше — полевые записи 44,1–96 кГц,
фрагменты нормированы по громкости, кодек Opus 48 кбит/с.</p>
<div class="grid">{''.join(current_html)}</div>
<script>
(function () {{
  var KEY = 'v236_choices';
  var cards = Array.prototype.slice.call(document.querySelectorAll('.card[data-key]'));
  var choice = {{}};
  try {{ choice = JSON.parse(localStorage.getItem(KEY) || '{{}}'); }} catch (e) {{ choice = {{}}; }}
  function save() {{ try {{ localStorage.setItem(KEY, JSON.stringify(choice)); }} catch (e) {{}} }}
  function paint() {{
    var k = 0, d = 0;
    cards.forEach(function (c) {{
      var v = choice[c.dataset.key] || '';
      c.classList.toggle('keep', v === 'keep');
      c.classList.toggle('drop', v === 'drop');
      c.querySelector('.keep').classList.toggle('on', v === 'keep');
      c.querySelector('.drop').classList.toggle('on', v === 'drop');
      c.querySelector('.st').textContent = v === 'keep' ? 'оставить' : v === 'drop' ? 'убрать' : '';
      if (v === 'keep') k++; else if (v === 'drop') d++;
    }});
    document.getElementById('k').textContent = k;
    document.getElementById('d').textContent = d;
    document.getElementById('u').textContent = cards.length - k - d;
  }}
  cards.forEach(function (c) {{
    c.querySelector('.keep').addEventListener('click', function () {{ choice[c.dataset.key] = 'keep'; save(); paint(); }});
    c.querySelector('.drop').addEventListener('click', function () {{ choice[c.dataset.key] = 'drop'; save(); paint(); }});
  }});
  paint();
  document.getElementById('copy').addEventListener('click', function () {{
    var keep = [], drop = [], none = [];
    cards.forEach(function (c) {{
      var v = choice[c.dataset.key] || '';
      (v === 'keep' ? keep : v === 'drop' ? drop : none).push(c.dataset.num + ' ' + c.querySelector('.t').textContent.replace(c.dataset.num, '').trim());
    }});
    var lines = ['Выбор юзера v236 (звуки животных и окружения):'];
    lines.push('ОСТАВИТЬ: ' + (keep.length ? keep.join('; ') : '—'));
    lines.push('УБРАТЬ: ' + (drop.length ? drop.join('; ') : '—'));
    lines.push('НЕ РЕШЕНО: ' + (none.length ? none.join('; ') : '—'));
    var text = lines.join('\\n');
    document.getElementById('out').value = text;
    document.getElementById('out').classList.add('show');
    var done = function () {{ document.getElementById('copied').textContent = 'скопировано — вставь мне в ответ'; }};
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () {{}});
    else done();
    document.getElementById('out').select();
  }});
  // «прослушать раздел подряд»: следующий плеер того же раздела стартует по окончании
  var queue = null;
  document.querySelectorAll('.playall').forEach(function (b) {{
    b.addEventListener('click', function () {{
      var sec = b.dataset.sec;
      queue = cards.filter(function (c) {{ return c.dataset.sec === sec; }}).map(function (c) {{ return c.querySelector('audio'); }});
      if (queue.length) queue[0].play();
    }});
  }});
  document.addEventListener('ended', function (e) {{
    var i = queue ? queue.indexOf(e.target) : -1;
    if (i >= 0 && i + 1 < queue.length) queue[i + 1].play();
  }}, true);
}})();
</script>
</body>
</html>
'''
open(OUT, 'w', encoding='utf-8').write(page)
open(OUT_LIC, 'w', encoding='utf-8').write('\n'.join(lic_lines) + '\n')
print(f'{OUT}: {os.path.getsize(OUT) / 1048576:.1f} МБ, карточек-кандидатов {total}, текущих {len(current_html)}')
print(f'{OUT_LIC}: {len(lic_lines) - 4} строк')
