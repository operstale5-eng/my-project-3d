#!/usr/bin/env python3
# v222: каталог ВСЕХ 51 звуков игры — самодостаточный HTML в download/.
# Плеер ▶ + описание + где звучит + источник + статус; селекты
# «оставить/удалить/модифицировать» + комментарий + экспорт выбора.
import base64, os, json, subprocess

SRC = '/home/z/my-project/public/sounds'
OUT = '/home/z/my-project/download/v222_каталог_всех_звуков.html'

# ---- данные: (ключ, RU-название, где звучит в игре, источник, статус) ----
# статус: real / synth / doubt (реальная запись, но содержание под вопросом)
# пакеты: v216 = Wikimedia/OGA (12-12 утро), v220 = Commons записи (12-12 вечер),
#         v221 = GitHub докачка (12-13 утро)
S = [
  # ---- оружие: выстрелы по классам ----
  ('pistol_shot', 'Выстрел пистолета', 'Все пистолеты: П-92, «ВОРОН» .45, МК-23 «СОКОМ», Г-17, П-250, «ФРОНТИР» 1873, <b>Р-317 «НАГАД»</b>, «КОЛЬТ»', 'v221 GitHub: blastroyale ShotgunShot1.wav (доля 1.8 с)', 'real'),
  ('smg_shot', 'Выстрел пистолета-пулемёта', 'УЗИ-9, УМП-45, ПП-19 «БИЗОН», ФН Р-90', 'v221 GitHub: MinigunShot2.wav', 'doubt'),
  ('rifle_shot', 'Выстрел винтовки', 'АК-М, М-16А2, М-416, АУГ А1, С-17, Л-1А1 (основной класс «ar»)', 'v216 Wikimedia: Gunshots 8.ogg (обрезка 1.4 с)', 'real'),
  ('sniper_shot', 'Выстрел снайперский', 'КАР-98, АВМ-М «АРКТИКА», СВД-63 «ТАЙГА»', 'v221 GitHub: DroneRage_MachineGunLp.wav', 'doubt'),
  ('shotgun_shot', 'Выстрел дробовика', 'С-686, С-1897 «ПОЛЕВОЙ», «РОМЕО» 12К', 'v216 Wikimedia: дробовик', 'real'),
  ('lmg_shot', 'Выстрел пулемёта', 'РПК-16', 'v221 GitHub: MinigunShot1.wav', 'doubt'),
  ('suppressed', 'Выстрел с глушителем', 'ВСС «ВИНТОРЕЗ» (глушитель), любые оружия с глушителем', 'v221 GitHub: Organ purkis__silenced-gunshot-4.wav', 'real'),
  # ---- попадания/интерфейс ----
  ('bodyhit', 'Попадание в тело', 'Пуля попадает в игрока/бота', 'v221 GitHub: SFX_weapon_machinegun_hit.wav', 'doubt'),
  ('hitmarker', 'Хитмаркер', 'Крестик попадания по врагу', 'v216 Wikimedia: короткий клик', 'real'),
  ('click', 'Клик интерфейса', 'Меню, кнопки', 'v216 Wikimedia: клик', 'real'),
  # ---- шаги по материалам ----
  ('footstep_grass', 'Шаг по траве', 'Ходьба/бег по траве (самый частый)', 'v221 GitHub: Footstep01.wav (PICOMotionTracker)', 'real'),
  ('footstep_gravel', 'Шаг по гравию', 'Гравий/щебень + ЧУЖИЕ шаги рядом', 'v216 Wikimedia: Footstep on Gravel', 'real'),
  ('footstep_metal', 'Шаг по металлу', 'Мосты, лестницы, вагонетки, башни', 'v221 GitHub: FootstepConcrete (DarkLab)', 'doubt'),
  ('footstep_wood', 'Шаг по дереву', 'Деревянные полы домов, мостки', 'v221 GitHub: Footstep02 (PICOMotionTracker)', 'real'),
  ('footstep_dirt', 'Шаг по земле', 'Грунтовые дороги, поля', 'v221 GitHub: dirt/gravel_step', 'real'),
  ('footstep_concrete', 'Шаг по бетону', 'Тротуары, бетонные площадки, здания', 'v221 GitHub: concrete_step', 'real'),
  ('footstep_water', 'Шаг по воде', 'Мелководье, лужи', 'v221 GitHub: water_step/puddle', 'real'),
  # ---- атмосфера ----
  ('birds', 'Птицы (лес)', 'Амбиент-петля в лесу', 'v221 GitHub: birds/birdsong', 'real'),
  ('insects', 'Сверчки/насекомые', 'Амбиент у воды (вечер)', 'v221 GitHub: crickets loop 36 с', 'real'),
  ('hum', 'Гул (город/промзона)', 'Амбиент-петля города/заводов', 'v221 GitHub: ambience/city loop', 'real'),
  ('water_lap', 'Плеск воды', 'Амбиент у воды', 'v221 GitHub: water/river', 'real'),
  ('rain', 'Дождь (петля)', 'Дождь по погоде матча', 'v216 Wikimedia: heavy rain loop 12 с', 'real'),
  ('thunder', 'Гром', 'Гроза (с молнией)', 'v221 GitHub: ShotgunShot1 (blastroyale) — <b>сомнительно: похоже на выстрел</b>', 'doubt'),
  ('wind', 'Ветер (петля)', 'Ветер прыжка с парашютом, высота', 'v221 GitHub: ShotgunShotLocal1 — <b>сомнительно: похоже на выстрел</b>', 'doubt'),
  ('leaves', 'Шелест листвы', 'Амбиент-петля леса', 'v221 GitHub: tldnSwampAmbCrickets (обрезка) — <b>сомнительно</b>', 'doubt'),
  ('waterfall', 'Водопад (петля)', 'У водопада на реке', 'v221 GitHub: tldnSwampAmbCrickets (обрезка) — <b>сомнительно</b>', 'doubt'),
  # ---- техника/транспорт ----
  ('engine_start', 'Старт двигателя', 'Заводка машины/катера', 'v220 Commons: car engine start', 'real'),
  ('engine_loop', 'Мотор (петля)', 'Работающий двигатель', 'v216 Wikimedia: idle loop', 'real'),
  ('crash', 'Авария/удар машины', 'Столкновение машин', 'v221 GitHub: Footstep02 — <b>сомнительно: не авария</b>', 'doubt'),
  ('car_explosion', 'Взрыв машины', 'Машина сгорела → взрыв', 'v221 GitHub: MinigunShot5 (1.5 с) — <b>сомнительно</b>', 'doubt'),
  ('metal_hit', 'Удар по металлу', 'Пули по бочке/корпусу, таран', 'v216 Wikimedia: metal clang', 'real'),
  ('plane', 'Гул самолёта (петля)', 'Самолёт за кадром', 'v220 Commons: propeller plane', 'real'),
  # ---- предметы/действия ----
  ('reload', 'Перезарядка', 'Смена магазина', 'v221 GitHub: sfxWMachineGunShot (обрезка) — <b>сомнительно: не перезарядка</b>', 'doubt'),
  ('pickup', 'Подбор предмета', 'Поднять лут/оружие', 'v216 Wikimedia: pickup', 'real'),
  ('eat', 'Еда/лечение', 'Аптечка, еда (и перегрев турели)', 'v220 Commons: eat', 'real'),
  ('door', 'Дверь', 'Открыть/закрыть дверь дома', 'v221 GitHub: footstep — <b>сомнительно: не дверь</b>', 'doubt'),
  ('death', 'Смерть', 'Падение игрока', 'v216 Wikimedia: death', 'real'),
  ('win', 'Победа', 'Победа в матче', 'v220 Commons: fanfare', 'real'),
  ('hard_landing', 'Жёсткая посадка', 'Приземление с высоты', 'v220 Commons: body thud', 'real'),
  ('parachute', 'Парашют', 'Спуск на парашюте', 'v220 Commons: parachute', 'real'),
  ('fishing_cast', 'Заброс удочки', 'Рыбалка', 'v216 Wikimedia: cast', 'real'),
  ('elevator_run', 'Лифт (рейс)', 'Поездка на лифте', 'v216 Wikimedia: motor hum 3.2 с', 'real'),
  ('shell_whistle', 'Свист снаряда', 'Снаряды турелей, обстрел', 'v216 Wikimedia: whistle', 'real'),
  ('explosion', 'Взрыв', 'Гранаты, РПГ, бочки', 'v216 Wikimedia: explosion', 'real'),
  ('flashbang', 'Светошумовая', 'Ослепляющая граната', 'v220 Commons: flashbang 4 с', 'real'),
  ('siren', 'Сирена красной зоны', 'Вой сирены при сужении зоны', 'v220 Commons: siren', 'real'),
  ('zone_warning', 'Предупреждение зоны', 'Тик входа в зону', 'v220 Commons: warning', 'real'),
  ('molo_break', 'Коктейль Молотова', 'Разбитая бутылка Молотова', 'v220 Commons: break', 'real'),
  ('smoke_hiss', 'Дымовая шашка', 'Шипение дыма', 'v220 Commons: hiss', 'real'),
  ('fire_crackle', 'Огонь (тресет)', 'Горящие объекты, поджог', 'v220 Commons: crackle', 'real'),
  ('rocket_launch', 'Пуск ракеты', 'Выстрел РПГ-7 «ГОРН»', 'v220 Commons: rocket', 'real'),
]

PACKAGES = {}
for key, *_ in S:
    pass

def pkg_for(key):
    # по датам из аудита (12-12 09:xx = v216, 12-12 17:57 = v220, 12-13 = v221)
    v216 = {'rifle_shot','shotgun_shot','elevator_run','rain','engine_loop','fishing_cast','click','hitmarker','metal_hit','shell_whistle','explosion','pickup','death','footstep_gravel'}
    v220 = {'win','molo_break','hard_landing','zone_warning','smoke_hiss','flashbang','rocket_launch','fire_crackle','engine_start','plane','eat','parachute','siren'}
    if key in v216: return 'v216 · Wikimedia/OGA'
    if key in v220: return 'v220 · Commons'
    return 'v221 · GitHub'

def dur_of(p):
    r = subprocess.run(['ffprobe','-v','quiet','-show_entries','format=duration','-of','csv=p=0',p],capture_output=True,text=True).stdout.strip()
    try: return f"{float(r):.1f} с"
    except: return '?'

def b64(p):
    return base64.b64encode(open(p,'rb').read()).decode()

cards = []
for i, (key, ru, where, src, status) in enumerate(S):
    p = f'{SRC}/{key}.ogg'
    if not os.path.exists(p):
        print('НЕТ ФАЙЛА:', key); continue
    sz = os.path.getsize(p)
    dur = dur_of(p)
    pkg = pkg_for(key)
    data = b64(p)
    stbadge = {'real': ('РЕАЛЬНАЯ ЗАПИСЬ', '#3fb96b'),
               'synth': ('СИНТЕЗ', '#e6a23c'),
               'doubt': ('ПОД СОМНЕНИЕМ', '#e6723c')}[status]
    cards.append(f'''
    <div class="card" data-status="{status}" id="c{i}">
      <div class="cardtop">
        <div>
          <div class="kname">{key}</div>
          <div class="runame">{ru}</div>
        </div>
        <span class="badge" style="background:{stbadge[1]}22;color:{stbadge[1]};border:1px solid {stbadge[1]}55">{stbadge[0]}</span>
      </div>
      <div class="meta">{where}</div>
      <div class="meta small">Пакет: {pkg} · {dur} · {sz//1024} КБ</div>
      <div class="meta small src">Источник: {src}</div>
      <audio controls preload="none" src="data:audio/ogg;base64,{data}"></audio>
      <div class="controls">
        <label><input type="radio" name="sel_{key}" value="keep" checked> оставить</label>
        <label><input type="radio" name="sel_{key}" value="del"> удалить</label>
        <label><input type="radio" name="sel_{key}" value="mod"> модифицировать</label>
        <input type="text" class="note" data-key="{key}" placeholder="комментарий (что не так / чем заменить)">
      </div>
    </div>''')

html = f'''<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Каталог всех звуков игры — v222</title>
<style>
  :root {{ --bg:#101418; --card:#1a2128; --line:#2c3742; --tx:#dbe4ec; --dim:#8a98a5; --acc:#4fa3e3; }}
  * {{ box-sizing: border-box; margin:0; padding:0; }}
  body {{ background:var(--bg); color:var(--tx); font:15px/1.55 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif; padding:16px; }}
  h1 {{ font-size: clamp(20px, 4vw, 30px); margin-bottom:6px; }}
  .sub {{ color:var(--dim); margin-bottom:14px; font-size:14px; }}
  .toolbar {{ display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px; }}
  .toolbar button {{ padding:7px 13px; border-radius:8px; border:1px solid var(--line); background:var(--card); color:var(--tx); cursor:pointer; font-size:13px; }}
  .toolbar button.on {{ border-color:var(--acc); color:var(--acc); }}
  .grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(330px,1fr)); gap:12px; }}
  .card {{ background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px; display:flex; flex-direction:column; gap:8px; }}
  .cardtop {{ display:flex; justify-content:space-between; gap:8px; align-items:flex-start; }}
  .kname {{ font-family:ui-monospace,Consolas,monospace; font-weight:700; font-size:15px; color:var(--acc); word-break:break-all; }}
  .runame {{ font-size:13px; color:var(--tx); }}
  .badge {{ font-size:10px; padding:3px 8px; border-radius:20px; white-space:nowrap; font-weight:600; }}
  .meta {{ font-size:13px; color:var(--dim); }}
  .meta.small {{ font-size:11.5px; }}
  .src {{ color:#6f7d8a; }}
  audio {{ width:100%; height:36px; margin-top:2px; }}
  .controls {{ display:flex; flex-wrap:wrap; gap:6px 12px; align-items:center; font-size:12.5px; }}
  .controls label {{ cursor:pointer; color:var(--dim); }}
  .controls input[type=radio] {{ accent-color:var(--acc); }}
  .note {{ flex-basis:100%; width:100%; background:#0d1114; border:1px solid var(--line); color:var(--tx); border-radius:8px; padding:7px 10px; font-size:12px; }}
  .note:focus {{ outline:none; border-color:var(--acc); }}
  .export {{ position:sticky; bottom:12px; margin-top:16px; display:flex; gap:10px; flex-wrap:wrap; }}
  .export button {{ padding:11px 20px; border-radius:10px; border:none; background:var(--acc); color:#08131d; font-weight:700; cursor:pointer; font-size:14px; }}
  .export button.sec {{ background:var(--card); color:var(--tx); border:1px solid var(--line); }}
  .exportbox {{ background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px; margin-bottom:10px; }}
  .exhead {{ font-size:14px; font-weight:600; margin-bottom:8px; color:var(--tx); }}
  .exportbox textarea {{ width:100%; background:#0d1114; border:1px solid var(--line); color:var(--tx); border-radius:8px; padding:10px; font:12.5px/1.5 ui-monospace,Consolas,monospace; resize:vertical; }}
  .exbtns {{ margin-top:8px; }}
  .exbtns button {{ padding:9px 18px; border-radius:10px; border:none; background:var(--acc); color:#08131d; font-weight:700; cursor:pointer; font-size:13px; }}
  .legend {{ background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px; margin-bottom:14px; font-size:13.5px; }}
  .legend b {{ color:var(--acc); }}
  .hidden {{ display:none !important; }}
  @media (max-width:640px) {{ .grid {{ grid-template-columns:1fr; }} body {{ padding:10px; }} }}
</style>
</head>
<body>
<h1>Каталог всех звуков игры — {len(cards)} шт.</h1>
<div class="sub">Прослушай каждый ▶, отметь оставить / удалить / модифицировать, впиши комментарий — и жми «Показать мой выбор»: текст появится внизу, скопируй его (кнопка ⧉) и пришли в чат — я применю. Если открыто не в превью, файл сохранится и скачается.</div>
<div class="legend">
  <b>Как звук привязан к оружию:</b> выстрелы общие по классу, не по стволу —
  <b>Р-317 «НАГАД»</b> и <b>МК-23 «СОКОМ»</b> (и все пистолеты) → <b>pistol_shot</b>;
  АК-М/М-16А2/М-416/АУГ/С-17 → rifle_shot; УЗИ/УМП/БИЗОН/Р-90 → smg_shot;
  С-686/С-1897/«РОМЕО» → shotgun_shot; КАР-98/АВМ-М/СВД → sniper_shot; РПК-16 → lmg_shot.<br>
  <b>Статусы:</b> РЕАЛЬНАЯ ЗАПИСЬ — живой сэмпл из открытых источников (Wikimedia / Commons / GitHub);
  ПОД СОМНЕНИЕМ — файл реальный, но содержание не совпадает с назначением (стоит удалить/заменить).
</div>
<div class="toolbar" id="tb">
  <button data-f="all" class="on">Все ({len(cards)})</button>
  <button data-f="real">Реальные</button>
  <button data-f="doubt">Под сомнением</button>
  <button data-f="fav">Твои любимые (птицы·сверчки·дождь·пистолеты)</button>
</div>
<div class="grid" id="grid">{''.join(cards)}</div>
<div class="exportbox" id="exbox" style="display:none">
  <div class="exhead">Твой выбор — скопируй и пришли в чат:</div>
  <textarea id="exout" rows="10" readonly></textarea>
  <div class="exbtns">
    <button onclick="copyOut()">⧉ Скопировать в буфер</button>
  </div>
</div>
<div class="export">
  <button onclick="exportChoice()">📋 Показать мой выбор</button>
  <button class="sec" onclick="exportChoice(true)">Как JSON</button>
</div>
<script>
const FAV = ['birds','insects','rain','pistol_shot'];
document.getElementById('tb').addEventListener('click', e => {{
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('#tb button').forEach(x => x.classList.toggle('on', x === b));
  const f = b.dataset.f;
  document.querySelectorAll('.card').forEach(c => {{
    const key = c.querySelector('.kname').textContent;
    const ok = f === 'all' ? true
      : f === 'fav' ? FAV.includes(key)
      : c.dataset.status === f || (f === 'real' && c.dataset.status === 'real');
    c.classList.toggle('hidden', !ok);
  }});
}});
function collect() {{
  const out = {{ keep: [], del: [], mod: [] , notes: {{}} }};
  document.querySelectorAll('.card').forEach(c => {{
    const key = c.querySelector('.kname').textContent;
    const val = c.querySelector('input:checked')?.value || 'keep';
    const note = c.querySelector('.note').value.trim();
    if (note) out.notes[key] = note;
    out[val === 'keep' ? 'keep' : val === 'del' ? 'del' : 'mod'].push(key);
  }});
  return out;
}}
function exportChoice(json) {{
  const d = collect();
  let txt;
  if (json) {{ txt = JSON.stringify(d, null, 1); }}
  else {{
    txt = 'МОЙ ВЫБОР ПО ЗВУКАМ\\n\\nУДАЛИТЬ (' + d.del.length + '):\\n' + d.del.map(k => '  - ' + k + (d.notes[k] ? '  [' + d.notes[k] + ']' : '')).join('\\n')
      + '\\n\\nМОДИФИЦИРОВАТЬ (' + d.mod.length + '):\\n' + d.mod.map(k => '  - ' + k + (d.notes[k] ? '  [' + d.notes[k] + ']' : '')).join('\\n')
      + '\\n\\nОСТАВИТЬ (' + d.keep.length + '):\\n' + d.keep.map(k => '  - ' + k).join('\\n');
    if (Object.keys(d.notes).length) {{
      txt += '\\n\\nКОММЕНТАРИИ:\\n' + Object.entries(d.notes).map(([k, v]) => '  ' + k + ': ' + v).join('\\n');
    }}
  }}
  // v222.1: в изолированном iframe превью (chat.z.ai) Blob-скачивание
  // блокируется средой («скачать я не смог»). Поэтому: показываем выбор
  // В ТЕКСТОВОМ ПОЛЕ (скопируй вручную) + кнопка копирования в буфер.
  // В обычной вкладке браузера — дополнительно пробуем сохранить файл.
  const ex = document.getElementById('exbox');
  const ta = document.getElementById('exout');
  ex.style.display = 'block';
  ta.value = txt;
  ex.scrollIntoView({{ behavior: 'smooth' }});
  ta.focus(); ta.select();
  let saved = false;
  try {{
    const blob = new Blob([txt], {{ type: json ? 'application/json' : 'text/plain' }});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = json ? 'выбор_звуков.json' : 'выбор_звуков.txt';
    a.click();
    saved = true;
  }} catch (e) {{ saved = false; }}
  if (!saved) {{
    const ex2 = document.querySelector('.exhead');
    if (ex2) ex2.textContent = 'Скачивание заблокировано средой — текст ниже: скопируй и пришли в чат:';
  }}
}}
async function copyOut() {{
  const ta = document.getElementById('exout');
  ta.focus(); ta.select();
  let ok = false;
  try {{ ok = await navigator.clipboard.writeText(ta.value); ok = true; }}
  catch (e) {{
    try {{ document.execCommand('copy'); ok = true; }} catch (e2) {{ ok = false; }}
  }}
  const b = document.querySelector('.exbtns button');
  if (b) b.textContent = ok ? '✓ Скопировано' : '✘ Не вышло — выдели текст и Ctrl+C';
}}
</script>
</body>
</html>'''

with open(OUT, 'w') as f:
    f.write(html)
print('OK', OUT, f'{os.path.getsize(OUT)//1024} КБ, карточек: {len(cards)}')
