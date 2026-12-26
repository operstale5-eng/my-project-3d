#!/usr/bin/env python3
# v180: генератор документа со ссылками на все скачанные ассеты.
# Источники: manifest_v180.json (87 файлов Poly Haven) + v178-док
# (Sketchfab-ссылки растительности). Формат: markdown с группировкой.
import json, os

M = json.load(open('/home/z/my-project/public/assets/v180/manifest_v180.json'))
out = []
out.append('# v180 «РЕАЛИЗМ ПАКЕТ» — все скачанные ассеты и ссылки')
out.append('')
out.append('**Всего: 87 файлов, 208 МБ. Источник: [Poly Haven](https://polyhaven.com) — лицензия CC0 (общественное достояние: можно использовать в любых проектах, включая коммерческие, без указания автора).**')
out.append('')
out.append('Скачано 2026-12-05. Манифест с md5-суммами: `public/assets/v180/manifest_v180.json` — перекачка любой вещи = скачать URL из таблицы.')
out.append('')

def by_kind(kind):
    return [x for x in M if x['kind'] == kind]

# ===== HDRI =====
out.append('## 1. Небо HDRI (4 панорамы, 2k .hdr)')
out.append('')
out.append('Реальное photographed небо: используется как видимый горизонт + источник освещения сцены (PMREM). Сейчас в игре — день; закат и ночь лежат готовые к подключению (смена файла = одна строка в game.ts).')
out.append('')
out.append('| Панорама | Файл в игре | Размер | Ссылка (скачать оригинал) |')
out.append('| --- | --- | --- | --- |')
names = {'sky_day': 'День, лёгкая облачность (южная Африка)', 'sky_sunset': 'Закат над подсолнуховым полем', 'sky_sunset2': 'Промышленный закат, чистое небо', 'sky_night': 'Ночь, пруд и мост'}
for x in by_kind('hdri'):
    mb = round(os.path.getsize('/home/z/my-project/' + x['dst']) / 1048576, 1)
    out.append(f"| {names.get(x['dst'].split('/')[-1].replace('_2k.hdr',''), x['slug'])} | `{x['dst']}` | {mb} МБ | [polyhaven.com/{x['slug']}](https://polyhaven.com/a/{x['slug']}) |")
out.append('')

# ===== Текстуры =====
out.append('## 2. PBR-текстуры земли (12 наборов × 4 карты = 48 файлов, 2k)')
out.append('')
out.append('Карты: Diffuse (цвет), nor_gl (рельеф-нормали), Rough (шероховатость), disp (высота). 2k = 2048×2048, JPEG. Пока лежат в `public/assets/v180/textures/` — подключаются к материалам земли по мере надобности (терраин сейчас красится вершинными цветами + процедурный шум, текстуры можно подмешать в шейдер следующей итерацией).')
out.append('')
out.append('| Набор | Что это | Карты | Ссылка |')
out.append('| --- | --- | --- | --- |')
tex_names = {'worn_rock_natural_01': 'Скальник выветренный', 'rock_wall_08': 'Скальная стена', 'rock_face': 'Скальный склон', 'coast_sand_rocks_02': 'Прибрежный песок с камнями', 'aerial_rocks_02': 'Камни с высоты (тайл)', 'gravel_floor': 'Гравийное покрытие', 'dirt_floor': 'Утоптанная земля', 'forest_leaves_02': 'Лесная подстилка, листья', 'withered_grass': 'Сухая трава', 'forest_floor': 'Лесная подстилка', 'worn_asphalt': 'Стиранный асфальт', 'gravel_concrete': 'Гравий в бетон'}
slugs = []
for x in by_kind('texture'):
    if x['slug'] not in slugs: slugs.append(x['slug'])
for slug in slugs:
    maps = ','.join(sorted(x['map'] for x in by_kind('texture') if x['slug'] == slug))
    out.append(f"| {slug} | {tex_names.get(slug, '')} | {maps} | [polyhaven.com/a/{slug}](https://polyhaven.com/a/{slug}) |")
out.append('')

# ===== Модели =====
out.append('## 3. Модели-сканы (6 штук: камни, пни, ветка) — УЖЕ В ИГРЕ')
out.append('')
out.append('Фотограмметрия: настояший мох, трещины, кора. Сжаты Draco+WebP без потери геометрии (50 → 10.5 МБ), рассажены по острову: валуны у кромки воды, пни в лесу, ветки по земле.')
out.append('')
out.append('| Модель | В игре (GLB) | Оригинал МБ → сжато | Ссылка |')
out.append('| --- | --- | --- | --- |')
model_names = {'rock_moss_set': 'Комплект мшистых валунов', 'rock_moss_set2': 'Валуны, второй набор', 'stones_set': 'Россыпь мелких камней', 'tree_stump': 'Пень с корнями', 'tree_stump2': 'Пень, второй', 'dead_branch': 'Сухая ветка'}
for x in by_kind('model'):
    name = x['dst'].split('/')[-2]
    if name in model_names:
        # v182: исходники GLTF после конвертации переехали в .backup_models
        src_mb = round(sum(
            (os.path.getsize('/home/z/my-project/' + p['dst']) if os.path.exists('/home/z/my-project/' + p['dst'])
             else os.path.getsize('/home/z/my-project/.backup_models/assets_v180/models/' + p['dst'].split('/')[-2] + '/' + p['dst'].split('/')[-1]) if os.path.exists('/home/z/my-project/.backup_models/assets_v180/models/' + p['dst'].split('/')[-2] + '/' + p['dst'].split('/')[-1])
             else 0)
            for p in M if p['slug'] == x['slug']) / 1048576, 1)
        out_mb = round(os.path.getsize(f"/home/z/my-project/public/models/nature/{name}.glb") / 1048576, 1)
        out.append(f"| {model_names[name]} | `public/models/nature/{name}.glb` | {src_mb} → {out_mb} | [polyhaven.com/a/{x['slug']}](https://polyhaven.com/a/{x['slug']}) |")
out.append('')

# ===== Sketchfab из v178 =====
out.append('## 4. Растительность и прочее — Sketchfab (из пакета v178)')
out.append('')
out.append('Ссылки на 14 GLB растительности (дубы, сосны, берёзы, кусты, травы — всё в игре с v179) + бонусные модели лежат в отдельном документе:')
out.append('')
out.append('**→ [v178_ссылки_на_растительность.md](v178_ссылки_на_растительность.md)** — там же UID Sketchfab и инструкция по замене моделей.')
out.append('')

# ===== Как перекачать =====
out.append('## Как перекачать любой файл')
out.append('')
out.append('```bash')
out.append('python3 scripts/download_assets_v180.py   # докачивает недостающее (md5-проверка)')
out.append('```')
out.append('')
out.append('Скрипт идёт по манифесту `public/assets/v180/manifest_v180.json` (87 записей: URL + md5 + путь назначения) — он же использовался для первоначального скачивания.')
out.append('')

open('/home/z/my-project/download/v180_ссылки_на_ассеты.md', 'w').write('\n'.join(out))
print('документ готов:', len(out), 'строк')
print('HDRI:', len(by_kind('hdri')), '| текстур:', len(by_kind('texture')), '| моделей:', len(set(x['dst'].split('/')[-2] for x in by_kind('model'))))
