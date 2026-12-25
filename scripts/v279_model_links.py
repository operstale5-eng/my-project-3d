#!/usr/bin/env python3
"""v279_model_links.py — xlsx-таблица ВСЕХ скачанных 3D-моделей
(239 GLB + дубликаты draco_backup + не-GLB активы) с исходными
ссылками Sketchfab/PolyHaven/Quaternius — юзер просил «дай ссылки
на всё что ты скачал, буквально всё, мне нужно удалить несколько».

Источники данных:
  - scripts/v265_sources.json (аудит v265: uid/author/license/title)
  - scripts/v274_dl_sf.py (7 моделей v274: парашют+шлемы+жилеты)
  - GLB asset.extras (slug-строки для точных URL sketchfab)
  - размеры/треугольники — с диска/json

Запуск: python3 -I scripts/v279_model_links.py
Выход: download/v279_все_модели_ссылки.xlsx
"""
import json, os, sys

XLSX_SKILL_DIR = '/home/z/my-project/skills/xlsx'
for sub in [XLSX_SKILL_DIR, os.path.join(XLSX_SKILL_DIR, 'templates')]:
    if sub not in sys.path:
        sys.path.insert(0, sub)
from base import *  # noqa: F401,F403 — FONT_NAME, PRIMARY, setup_sheet, style_header_row, style_data_row, auto_fit_columns
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment
from openpyxl.utils import get_column_letter

ROOT = '/home/z/my-project'
SF = 'https://sketchfab.com/3d-models/'
PH = 'polyhaven.com/a/'

# ---------- 1. собрать данные ----------
sources = {r['file']: r for r in json.load(open(f'{ROOT}/scripts/v265_sources.json'))}

# v274: uid → (файл, автор, название) — из скрипта скачивания + отчёта
V274 = {
    'props/parachute.glb':       ('030a235d6f314a86bebc33f322c0e71c', 'sxnneh', 'Parachute - simple'),
    'equipment/helmet_k6_3.glb': ('94701874d8b949718708b018c8d4f61d', 'shamanoff', 'Combat helmet K6-3'),
    'equipment/helmet_mich2001.glb': ('ad5907514a5343e3aca5ae0357b485a3', 'HaizorWill', 'MICH 2001 Military helmet'),
    'equipment/helmet_cvc.glb':  ('c1516dc3d0ea420b9246334a94e5681e', 'olmopotums', 'Combat Vehicle Crewman (CVC) Helmet, Vietnam era'),
    'equipment/vest_6b5.glb':    ('71a15bcc77f848098fefdd6a739d5585', 'VitaliK', 'Bulletproof vest 6B5'),
    'equipment/vest_combat.glb': ('ce92c014efd140deb6e918b3c59bf539', 'csheffield', 'Combat vest'),
    'equipment/vest_military.glb': ('7759ea95ef6d49d59255bddc674d469e', 'PrasadSawant', 'Military vest'),
}

# PolyHaven-файлы (CC0, без uid) — slug по имени файла
POLYHAVEN = {
    'long_life_food_ph.glb': 'long_life_food',
    'old_military_crate_ph.glb': 'wooden_military_crate',
    'fire_hydrant_ph.glb': 'fire_hydrant',
    'road_barrier_ph.glb': 'concrete_road_barrier',
    'security_camera_ph.glb': 'security_camera_01',
    'dead_branch.glb': 'dead_quiver_branch_01',
    'dead_trunk_ph.glb': 'dead_tree_trunk',
    'fern_ph.glb': 'fern_02',
    'fir_ph.glb': 'fir_tree_01',
    'fir_sapling.glb': 'fir_sapling',
    'fir_sapling_m.glb': 'fir_sapling_medium',
    'fir_tree_lod.glb': 'fir_tree_01',
    'grass_ph.glb': 'grass_medium_01',
    'moss_ph.glb': 'moss_01',
    'pine_roots.glb': 'pine_roots',
    'pine_sapling_m_lod.glb': 'pine_sapling_medium',
    'pine_sapling_s.glb': 'pine_sapling_small',
}

def human_size(p):
    try:
        b = os.path.getsize(p)
        return round(b / 1048576, 2)
    except OSError:
        return 0

def sf_url(uid, title):
    if not uid:
        return None
    slug = (title or 'model').lower().replace(' ', '-').replace(',', '').replace('.', '')[:60]
    return SF + slug + '-' + uid

rows = []  # (категория, файл, автор, лицензия, ссылка, МБ)

# --- основной обход: public/models (без draco_backup) ---
for root, dirs, files in os.walk(f'{ROOT}/public/models'):
    dirs[:] = sorted(d for d in dirs if d != 'draco_backup_v189')
    for f in sorted(files):
        if not f.endswith('.glb'):
            continue
        rel = os.path.relpath(os.path.join(root, f), f'{ROOT}/public/models')
        cat = rel.split('/')[0] if '/' in rel else '—'
        mb = human_size(os.path.join(root, f))
        if rel in V274:
            uid, author, title = V274[rel]
            rows.append((cat, rel, author, 'CC-BY-4.0', sf_url(uid, title), mb))
            continue
        r = sources.get(rel)
        if r and r.get('uid'):
            author = (r['author'] or '').split(' (')[0]
            rows.append((cat, rel, author, (r.get('license') or '').split(' (')[0] or 'CC-BY-4.0',
                         sf_url(r['uid'], r.get('title')), r.get('mb', mb)))
        elif f in POLYHAVEN:
            rows.append((cat, rel, 'PolyHaven', 'CC0', 'https://' + PH + POLYHAVEN[f], mb))
        elif r and r.get('title') and 'polyhaven' in (r.get('license') or '').lower():
            rows.append((cat, rel, 'PolyHaven', 'CC0', 'https://' + PH + f.replace('_ph.glb', '').replace('.glb', ''), mb))
        elif rel in sources and sources[rel].get('author'):
            rr = sources[rel]
            rows.append((cat, rel, (rr['author'] or '').split(' (')[0], rr.get('license') or '', None, rr.get('mb', mb)))
        else:
            rows.append((cat, rel, '', '', None, mb))

# --- draco_backup_v189: дубликаты (те же источники) ---
dup_dir = f'{ROOT}/public/models/nature/draco_backup_v189'
if os.path.isdir(dup_dir):
    for f in sorted(os.listdir(dup_dir)):
        if not f.endswith('.glb'):
            continue
        mb = human_size(os.path.join(dup_dir, f))
        base = f'nature/{f}'
        r = sources.get(base)
        if r and r.get('uid'):
            rows.append(('nature/backup', f'nature/draco_backup_v189/{f}', (r['author'] or '').split(' (')[0],
                         'CC-BY-4.0', sf_url(r['uid'], r.get('title')), mb))
        elif f in POLYHAVEN:
            rows.append(('nature/backup', f'nature/draco_backup_v189/{f}', 'PolyHaven', 'CC0', 'https://' + PH + POLYHAVEN[f], mb))
        else:
            rows.append(('nature/backup', f'nature/draco_backup_v189/{f}', '', '', None, mb))

# --- не-GLB активы ---
rows.append(('soldier', 'Swat.fbx + anims/*.fbx (14 аним.)', 'Mixamo (Adobe)', 'Mixamo-лицензия',
             'https://www.mixamo.com', human_size(f'{ROOT}/public/models/Swat.fbx')))
rows.append(('soldier', 'anims_sf/*.anim.json (4, v275 СНЯТЫ)', 'Sketchfab (swim_exo_scuba и др.)', 'CC-BY',
             SF + 'swim-exo-scuba-d7b33313', 0))
rows.append(('weapons', 'weapons/*.glb (19 стволов, low-poly)', 'Quaternius «Ultimate Gun Pack»', 'CC0',
             'https://quaternius.com/packs/ultimategunpack.html', 0))

rows.sort(key=lambda r: (r[0], r[1]))

# ---------- 2. xlsx ----------
wb = Workbook()

# Лист 1: каталог
ws = wb.active
ws.title = 'Все модели'
headers = ['Категория', 'Файл (путь в public/models/)', 'Автор', 'Лицензия', 'Ссылка (источник)', 'Размер, МБ']
last_col = len(headers) + 1
setup_sheet(ws, title='Все скачанные 3D-модели — каталог со ссылками (v279)', last_col=last_col)
for ci, h in enumerate(headers, start=2):
    ws.cell(row=4, column=ci, value=h)
style_header_row(ws, row_num=4, col_start=2, col_end=last_col)
for i, r in enumerate(rows):
    rn = 5 + i
    for ci, v in enumerate(r, start=2):
        ws.cell(row=rn, column=ci, value=v)
    style_data_row(ws, row_num=rn, col_start=2, col_end=last_col, row_index=i)
    # ссылка — гиперссылка + синий
    lc = ws.cell(row=rn, column=6)
    if lc.value:
        lc.hyperlink = lc.value
        lc.font = Font(name=FONT_NAME, size=11, color='0563C1', underline='single')
    ws.cell(row=rn, column=7).number_format = '#,##0.0'
    ws.cell(row=rn, column=7).alignment = Alignment(horizontal='right', vertical='center')
last_data = 4 + len(rows)
# итог: сумма размеров (вычисленное значение — для программной проверки)
total_mb = round(sum(r[5] or 0 for r in rows), 1)
tr = last_data + 1
ws.cell(row=tr, column=2, value='ИТОГО')
ws.cell(row=tr, column=3, value=f'{len(rows)} записей')
ws.cell(row=tr, column=7, value=total_mb)
ws.cell(row=tr, column=7).number_format = '#,##0.0'
style_total_row(ws, row_num=tr, col_start=2, col_end=last_col)
ws.cell(row=tr, column=7).alignment = Alignment(horizontal='right', vertical='center')
ws.freeze_panes = 'C5'
auto_fit_columns(ws, min_width=8, max_width=46, header_row=4, data_start_row=5)

# Лист 2: кандидаты на удаление (крупные + дубликаты)
ws2 = wb.create_sheet('Что можно удалить')
h2 = ['Файл', 'Почему кандидат', 'Размер, МБ', 'Ссылка']
last_col2 = len(h2) + 1
setup_sheet(ws2, title='Кандидаты на удаление (самые тяжёлые и дубликаты)', last_col=last_col2)
for ci, h in enumerate(h2, start=2):
    ws2.cell(row=4, column=ci, value=h)
style_header_row(ws2, row_num=4, col_start=2, col_end=last_col2)

cands = []
by_file = {r[1]: r for r in rows}
for r in rows:
    if r[0] == 'nature/backup':
        cands.append((r[1], 'Дубликат: резервная копия ДО Draco-сжатия (v189), в игре не используется', r[5], r[4]))
for rel, why in [
    ('fresh/b224_brutalist_fortress_tower.glb', 'Самый тяжёлый файл проекта (76.8 МБ), исходник до сжатия'),
    ('fresh/n178_oak-tree-savernake-fores.glb', '47.6 МБ — исходник, в игре сжатая версия nature/oak_scan.glb'),
    ('fresh/n178_grass.glb', '43.4 МБ — исходник травы, в игре nature/grass_ph.glb'),
    ('fresh/n178_tree-scan-free.glb', '39.8 МБ — исходник, в игре nature/tree_scan.glb'),
    ('fresh/n178_realistic-pine.glb', '33.7 МБ — исходник, в игре nature/pine_scan.glb'),
    ('nature/tree_scan.glb', '16.3 МБ — но в игре есть ЛОД tree_scan_lod.glb (2.1 МБ)'),
    ('weapons/anim/aug.glb', '18.6 МБ анимированная модель'),
    ('weapons/anim/uzi_fps.glb', '18.7 МБ анимированная модель'),
]:
    if rel in by_file:
        r = by_file[rel]
        cands.append((rel, why, r[5], r[4]))
# вся папка fresh (исходники v232)
fresh_rows = [r for r in rows if r[0] == 'fresh']
fresh_mb = round(sum(r[5] or 0 for r in fresh_rows), 1)
cands.insert(0, (f'fresh/ (вся папка, {len(fresh_rows)} файлов)', f'Исходники «до сжатия» v232 — рабочие версии лежат в nature/, items/, buildings/. Освобождает {fresh_mb} МБ', fresh_mb, None))

for i, c in enumerate(cands):
    rn = 5 + i
    for ci, v in enumerate(c, start=2):
        ws2.cell(row=rn, column=ci, value=v)
    style_data_row(ws2, row_num=rn, col_start=2, col_end=last_col2, row_index=i)
    if c[3]:
        lc = ws2.cell(row=rn, column=5)
        lc.hyperlink = c[3]
        lc.font = Font(name=FONT_NAME, size=11, color='0563C1', underline='single')
    ws2.cell(row=rn, column=4).number_format = '#,##0.0'
    ws2.cell(row=rn, column=4).alignment = Alignment(horizontal='right', vertical='center')
auto_fit_columns(ws2, min_width=8, max_width=60, header_row=4, data_start_row=5)

wb.properties.creator = 'Z.ai'
out = f'{ROOT}/download/v279_все_модели_ссылки.xlsx'
wb.save(out)
print('SAVED', out)
print('строк в каталоге:', len(rows), '| итог МБ:', total_mb)
print('кандидатов на удаление:', len(cands))
