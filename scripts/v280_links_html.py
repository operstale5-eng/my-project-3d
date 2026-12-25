#!/usr/bin/env python3
"""v280_links_html.py — HTML-каталог ВСЕХ скачанных ассетов (открывается
в любом браузере двойным кликом, в отличие от xlsx): модели GLB (269) +
фото-текстуры PolyHaven v191 (87, земля/трава/дома/крыши) + сайдкар-
текстуры моделей + звуки (50) + шрифты. Юзер просил «ссылки на всё что
ты скачал, буквально всё — мне нужно удалить несколько».
Запуск: python3 -I scripts/v280_links_html.py
Выход: download/v280_все_ссылки.html
"""
import html, json, os

ROOT = '/home/z/my-project'
SF = 'https://sketchfab.com/3d-models/'

sources = {r['file']: r for r in json.load(open(f'{ROOT}/scripts/v265_sources.json'))}
V274 = {
    'props/parachute.glb': ('sxnneh', 'Parachute - simple', '030a235d6f314a86bebc33f322c0e71c'),
    'equipment/helmet_k6_3.glb': ('shamanoff', 'Combat helmet K6-3', '94701874d8b949718708b018c8d4f61d'),
    'equipment/helmet_mich2001.glb': ('HaizorWill', 'MICH 2001 Military helmet', 'ad5907514a5343e3aca5ae0357b485a3'),
    'equipment/helmet_cvc.glb': ('olmopotums', 'CVC Helmet Vietnam era', 'c1516dc3d0ea420b9246334a94e5681e'),
    'equipment/vest_6b5.glb': ('VitaliK', 'Bulletproof vest 6B5', '71a15bcc77f848098fefdd6a739d5585'),
    'equipment/vest_combat.glb': ('csheffield', 'Combat vest', 'ce92c014efd140deb6e918b3c59bf539'),
    'equipment/vest_military.glb': ('PrasadSawant', 'Military vest', '7759ea95ef6d49d59255bddc674d469e'),
}
POLYHAVEN = {
    'long_life_food_ph.glb': 'long_life_food', 'old_military_crate_ph.glb': 'wooden_military_crate',
    'fire_hydrant_ph.glb': 'fire_hydrant', 'road_barrier_ph.glb': 'concrete_road_barrier',
    'security_camera_ph.glb': 'security_camera_01', 'dead_branch.glb': 'dead_quiver_branch_01',
    'dead_trunk_ph.glb': 'dead_tree_trunk', 'fern_ph.glb': 'fern_02', 'fir_ph.glb': 'fir_tree_01',
    'fir_sapling.glb': 'fir_sapling', 'fir_sapling_m.glb': 'fir_sapling_medium',
    'fir_tree_lod.glb': 'fir_tree_01', 'grass_ph.glb': 'grass_medium_01', 'moss_ph.glb': 'moss_01',
    'pine_roots.glb': 'pine_roots', 'pine_sapling_m_lod.glb': 'pine_sapling_medium',
    'pine_sapling_s.glb': 'pine_sapling_small',
}
# текстуры v191: имя файла → что это (словарь по префиксам)
TEX_LABEL = {
    'asphalt_cracked': 'асфальт треснувший (дороги)', 'asphalt_dark': 'асфальт тёмный',
    'bitumen_roof': 'рубероид (крыши)', 'brick_red': 'кирпич красный (дома)',
    'brick_white': 'кирпич белый', 'concrete_painted': 'бетон окрашенный',
    'concrete_slab': 'бетонная плита', 'corrugated_rust': 'гофролист ржавый',
    'diamond_plate': 'сталь рифлёная', 'dirt_ground': 'ЗЕМЛЯ/грунт',
    'dry_grass': 'СУХАЯ ТРАВА (земля)', 'fence_picket': 'штакетник',
    'forest_ground': 'лесная подстилка', 'forest_roots': 'корни лесные',
    'gravel': 'гравий', 'lawn_green': 'ГАЗОН/трава зелёная',
    'linoleum': 'линолеум (полы домов)', 'metal_galvan': 'металл оцинкованный',
    'metal_grate': 'решётка металлическая', 'metal_painted': 'металл крашеный',
    'mesh_metal': 'рабица', 'paint_peeling': 'облезлая краска',
    'pier_boards_grey': 'доски причала', 'planks_oak': 'доски дуб (полы/стены)',
    'plaster_white': 'штукатурка (стены домов)', 'river_stones': 'камни реки',
    'roof_tiles': 'ЧЕРЕПИЦА (крыши)', 'rubber_track': 'резина гусениц',
    'sand_beach': 'песок пляжа', 'tarps': 'брезент', 'timber_sleepers': 'шпалы',
    'tiles_ceramic': 'плитка керамика', 'tiles_white': 'плитка белая',
    'wallpaper_old': 'ОБОИ старые (интерьеры)', 'wood_wall': 'сайдинг деревянный',
    'burlap': 'мешковина', 'tarp': 'брезент',
}

def esc(s): return html.escape(str(s or ''))

def sf_url(uid, title):
    if not uid: return None
    slug = (title or 'model').lower().replace(' ', '-').replace(',', '').replace('.', '')[:60]
    return SF + slug + '-' + uid

def mb(p):
    try: return round(os.path.getsize(p) / 1048576, 2)
    except OSError: return 0

# ---------- сборка данных ----------
models = []  # (cat, path, author, lic, url, size)
for root, dirs, files in os.walk(f'{ROOT}/public/models'):
    dirs[:] = sorted(d for d in dirs if d != 'draco_backup_v189')
    for f in sorted(files):
        if not f.endswith('.glb'): continue
        rel = os.path.relpath(os.path.join(root, f), f'{ROOT}/public/models')
        cat = rel.split('/')[0] if '/' in rel else '—'
        size = mb(os.path.join(root, f))
        if rel in V274:
            author, title, uid = V274[rel]
            models.append((cat, rel, author, 'CC-BY-4.0', sf_url(uid, title), size)); continue
        r = sources.get(rel)
        if r and r.get('uid'):
            models.append((cat, rel, (r['author'] or '').split(' (')[0],
                           (r.get('license') or '').split(' (')[0] or 'CC-BY-4.0',
                           sf_url(r['uid'], r.get('title')), r.get('mb', size)))
        elif f in POLYHAVEN:
            models.append((cat, rel, 'PolyHaven', 'CC0', 'https://polyhaven.com/a/' + POLYHAVEN[f], size))
        else:
            models.append((cat, rel, '', '', None, size))

# Quaternius + Mixamo
models.append(('weapons', 'weapons/*.glb (19 low-poly стволов)', 'Quaternius «Ultimate Gun Pack»', 'CC0',
               'https://quaternius.com/packs/ultimategunpack.html', 0))
models.append(('soldier', 'Swat.fbx + anims/*.fbx (14 анимаций)', 'Mixamo (Adobe)', 'Mixamo-лицензия',
               'https://www.mixamo.com', mb(f'{ROOT}/public/models/Swat.fbx')))
models.sort(key=lambda r: (r[0], r[1]))

# текстуры v191
textures = []
texdir = f'{ROOT}/public/assets/v191/textures'
if os.path.isdir(texdir):
    for f in sorted(os.listdir(texdir)):
        stem = f.rsplit('_', 1)[0] if '_' in f else f
        kind = f.rsplit('_', 1)[-1].replace('.webp', '')
        label = TEX_LABEL.get(stem, stem)
        textures.append((f, label, kind, mb(os.path.join(texdir, f))))

# сайдкар-текстуры моделей (внутри models/, не GLB)
sides = []
for root, dirs, files in os.walk(f'{ROOT}/public/models'):
    for f in sorted(files):
        if f.endswith(('.png', '.webp', '.jpg')):
            rel = os.path.relpath(os.path.join(root, f), f'{ROOT}/public/models')
            sides.append((rel, mb(os.path.join(root, f))))
sides.sort()

# звуки
sounds = []
sdir = f'{ROOT}/public/sounds'
if os.path.isdir(sdir):
    for f in sorted(os.listdir(sdir)):
        if f.endswith(('.ogg', '.mp3', '.wav')):
            sounds.append((f, mb(os.path.join(sdir, f))))

total_models = len(models)
total_mb = round(sum(r[5] or 0 for r in models), 1)

# ---------- HTML ----------
CAT_RU = {'buildings': 'Здания', 'equipment': 'Экипировка', 'fauna': 'Животные', 'fresh': 'fresh (исходники!)',
          'items': 'Предметы', 'nature': 'Природа', 'props': 'Пропсы', 'sky': 'Небо', 'vehicles': 'Транспорт',
          'weapons': 'Оружие', 'wrecks': 'Обломки', 'soldier': 'Персонаж'}

rows_html = []
for cat, path, author, lic, url, size in models:
    link = f'<a href="{esc(url)}" target="_blank" rel="noopener">{esc(url.split("/3d-models/")[-1][:44] if url and "/3d-models/" in url else (url or ""))}</a>' if url else '<span class="none">—</span>'
    rows_html.append(f'''<tr><td>{esc(CAT_RU.get(cat, cat))}</td><td class="mono">{esc(path)}</td>
<td>{esc(author)}</td><td>{esc(lic)}</td><td class="link">{link}</td><td class="num">{size or ""}</td></tr>''')

tex_rows = ''.join(f'<tr><td class="mono">{esc(f)}</td><td>{esc(label)}</td><td>{esc(kind)}</td><td class="num">{s}</td></tr>'
                   for f, label, kind, s in textures)
side_rows = ''.join(f'<tr><td class="mono">{esc(p)}</td><td class="num">{s}</td></tr>' for p, s in sides)
snd_rows = ''.join(f'<tr><td class="mono">{esc(f)}</td><td class="num">{s}</td></tr>' for f, s in sounds)

html_doc = f'''<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Все скачанные ассеты — ссылки (v283)</title>
<style>
:root {{ --blue:#1B2A4A; --gray:#8C8A84; --bg:#FAFAF9; --border:#E9E9E8; }}
* {{ box-sizing: border-box; }}
body {{ font-family: system-ui, -apple-system, "Segoe UI", sans-serif; margin: 0; background: var(--bg); color: #37352F; padding: 16px; }}
.wrap {{ max-width: 1200px; margin: 0 auto; }}
h1 {{ font-size: clamp(1.2rem, 3.5vw, 1.8rem); color: var(--blue); }}
h2 {{ font-size: clamp(1rem, 3vw, 1.3rem); color: var(--blue); margin-top: 2rem; }}
.note {{ color: var(--gray); font-size: 0.9rem; line-height: 1.5; }}
.tablewrap {{ overflow-x: auto; border: 1px solid var(--border); border-radius: 8px; margin: 12px 0; background: #fff; }}
table {{ border-collapse: collapse; width: 100%; min-width: 720px; font-size: 0.86rem; }}
th {{ background: var(--blue); color: #fff; text-align: left; padding: 8px 10px; position: sticky; top: 0; white-space: nowrap; }}
td {{ padding: 6px 10px; border-top: 1px solid var(--border); vertical-align: top; }}
tr:nth-child(even) td {{ background: #F7F7F5; }}
.mono {{ font-family: ui-monospace, Consolas, monospace; font-size: 0.8rem; }}
.num {{ text-align: right; white-space: nowrap; }}
a {{ color: #0563C1; text-decoration: none; word-break: break-all; }}
a:hover {{ text-decoration: underline; }}
.none {{ color: #bbb; }}
.badge {{ display: inline-block; background: #FDEDEC; color: #C0392B; border-radius: 4px; padding: 2px 8px; font-size: 0.8rem; font-weight: 600; }}
.nav {{ display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }}
.nav a {{ background: #fff; border: 1px solid var(--border); border-radius: 6px; padding: 6px 12px; }}
@media (max-width: 640px) {{ td, th {{ padding: 5px 6px; font-size: 0.78rem; }} }}
</style></head><body><div class="wrap">
<h1>Все скачанные ассеты — ссылки (v283)</h1>
<p class="note">Всё, что скачивалось из интернета за историю проекта. Чтобы удалить модель — найди её файл
в <b>public/models/</b> (или текстуру в <b>public/assets/v191/textures/</b>, звук в <b>public/sounds/</b>)
и удали запись из кода (props.ts / fauna.ts / world.ts). Текстуры земли/травы/домов/крыш — в разделе «Фото-текстуры».
Звук — «Звуки». Животные — это GLB-модели в разделе «Природа/Животные» (отдельных текстур животных нет — они встроены в модели).</p>
<div class="nav">
<a href="#models">Модели ({total_models})</a>
<a href="#textures">Фото-текстуры ({len(textures)})</a>
<a href="#sides">Сайдкар-текстуры ({len(sides)})</a>
<a href="#sounds">Звуки ({len(sounds)})</a>
<a href="#delete">Что можно удалить</a>
</div>

<h2 id="models">3D-модели — {total_models} файлов, {total_mb} МБ</h2>
<div class="tablewrap"><table>
<tr><th>Категория</th><th>Файл (public/models/)</th><th>Автор</th><th>Лицензия</th><th>Ссылка</th><th>МБ</th></tr>
{''.join(rows_html)}
</table></div>

<h2 id="textures">Фото-текстуры — {len(textures)} файлов, 29 МБ <span class="badge">это и есть земля/трава/дома/крыши</span></h2>
<p class="note">Источник всех — <b>PolyHaven, CC0</b> (свободные, можно не удалять): <a href="https://polyhaven.com/textures" target="_blank" rel="noopener">polyhaven.com/textures</a>.
Папка: <b>public/assets/v191/textures/</b>. diff — цвет, nor_gl — рельеф (нормали), rough — шероховатость.
Удаление любой из них = серая земля/крыша без текстуры в игре.
<b>v283:</b> 25 из 36 diff-карт подключены в игру (земля, дороги, стены, крыши, полы, шпалы, мешки, гусеницы);
nor_gl/rough-карты (рельеф/блеск) в игре не используются — движок Lambert, можно удалить без последствий.</p>
<div class="tablewrap"><table>
<tr><th>Файл</th><th>Что это</th><th>Тип карты</th><th>МБ</th></tr>
{tex_rows}
</table></div>

<h2 id="sides">Сайдкар-текстуры моделей — {len(sides)} файлов</h2>
<p class="note">Лежат рядом с GLB в public/models/ (не встроены в файлы) — downloaded вместе с моделями,
те же ссылки Sketchfab, что у их моделей.</p>
<div class="tablewrap"><table>
<tr><th>Файл (public/models/…)</th><th>МБ</th></tr>
{side_rows}
</table></div>

<h2 id="sounds">Звуки — {len(sounds)} файлов</h2>
<p class="note">Источники: <b>Wikimedia Commons</b> (CC0/BY/PD), <b>OpenGameArt</b> (CC0/BY), GitHub-репозитории.
Конвертированы в ogg (ffmpeg). Папка: <b>public/sounds/</b>.</p>
<div class="tablewrap"><table>
<tr><th>Файл</th><th>МБ</th></tr>
{snd_rows}
</table></div>

<h2 id="delete">Что можно удалить (самое тяжёлое)</h2>
<p class="note">Папка <b>public/models/fresh/</b> — 342 МБ исходников «до сжатия» (рабочие версии уже в nature/, items/, buildings/) — главный кандидат.
<b>public/models/nature/draco_backup_v189/</b> — 47 МБ резервных копий. Тяжёлые одиночные: oak-savernake 47.6, tree-scan 39.8, realistic-pine 33.7, weapons/anim/aug 18.6, uzi_fps 18.7.
<b>v283 УДАЛЕНЫ по репорту:</b> элеватор, маяк lighthouse, подстанция, дверь-сейф, кабан, брутализм-башня, круглое здание, трава grass, берёза twisted-birch (9 моделей, ~180 МБ).</p>
</div></body></html>'''

out = f'{ROOT}/download/v283_все_ссылки.html'
with open(out, 'w', encoding='utf-8') as fp:
    fp.write(html_doc)
print('SAVED', out)
print('моделей:', total_models, '| текстур:', len(textures), '| сайдкаров:', len(sides), '| звуков:', len(sounds))
print('итого МБ моделей:', total_mb)
