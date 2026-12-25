#!/usr/bin/env python3
# v236_sounds_fetch.py — скачать настоящие записи с Wikimedia Commons, проверить
# и нарезать фрагменты для каталога прослушивания (v236).
#   python3 -I scripts/v236_sounds_fetch.py --meta   # описания файлов (автор, лицензия)
#   python3 -I scripts/v236_sounds_fetch.py --dl     # скачать оригиналы в .v236_raw/
#   python3 -I scripts/v236_sounds_fetch.py --cut    # фрагменты .opus в .v236_clips/
# Оригиналы — чужие файлы: каждый лежит в своей папке .v236_raw/<ключ>/,
# читаются только ffmpeg/soundfile как данные.
import array, json, math, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

API = 'https://commons.wikimedia.org/w/api.php'
UA = {'User-Agent': 'StalnoyReversSoundCatalogue/1.0 (https://github.com/operstale5-eng/my-project-3d) python-urllib/3'}
ROOT = '/home/z/my-project'
RAW = f'{ROOT}/.v236_raw'
CLIPS = f'{ROOT}/.v236_clips'
META = f'{ROOT}/scripts/v236_meta.json'

# (ключ, раздел, часть названия файла на Commons, что за запись, сколько секунд фрагмента)
CANDS = [
    ('deer_red_bl', 'Олень', 'Red Deer (Cervus elaphus) (W1CDR0001424 BD3)', 'Благородный олень, Британская библиотека', 14),
    ('deer_fallow_bl', 'Олень', 'Fallow Deer (Dama dama) (W1CDR0001444 BD17)', 'Лань, Британская библиотека', 14),
    ('deer_sika_bl', 'Олень', 'Sika Deer (Cervus nippon) (W1CDR0001426 BD2)', 'Пятнистый олень, Британская библиотека', 14),
    ('deer_rut_gaggafeld', 'Олень', 'Hirschbrunft Gaggafeld.flac', 'Рёв благородного оленя в гону', 14),
    ('deer_slovakia', 'Олень', 'DM550106 CervusElaphus Slovakia hill Volovec', 'Благородный олень, Словакия', 14),
    ('deer_roehrt', 'Олень', 'Hirsch roehrt.ogg', 'Короткий рёв оленя', 7),
    ('roe_deer_growl', 'Олень', 'Male roe deer growl.ogg', 'Косуля, голос самца', 12),
    ('fox_red_bl', 'Лиса', 'Red Fox (Vulpes vulpes) (W1CDR0001529 BD12)', 'Рыжая лиса, Британская библиотека', 14),
    ('fox_schreit', 'Лиса', 'FuchsSchreit.mp3', 'Крик лисы', 14),
    ('fox_nacht', 'Лиса', 'Rufe nachts im Wald.ogg', 'Лиса ночью в лесу', 11),
    ('fox_henclova', 'Лиса', 'Vulpes vulpes, at Henclová, Slovakia XC108315', 'Лиса, Словакия', 5),
    ('fox_bell', 'Лиса', 'Bellender Fuchs.ogg', 'Лающий крик лисы', 10),
    ('rabbit_cc0', 'Заяц / кролик', 'Rabbit oinks and squeaks.wav', 'Кролик (единственная открытая запись)', 14),
    ('cuckoo', 'Лес днём', 'Common Cuckoo (Cuculus canorus)', 'Кукушка', 12),
    ('blackbird_a', 'Лес днём', 'Common Blackbird (Turdus merula) (W1CDR0001425 BD22)', 'Чёрный дрозд', 12),
    ('blackbird_b', 'Лес днём', 'Common Blackbird (Turdus merula) (W1CDR0001525 BD22)', 'Чёрный дрозд, вторая запись', 12),
    ('chaffinch', 'Лес днём', 'Chaffinch (Fringilla coelebs)', 'Зяблик', 12),
    ('great_tit', 'Лес днём', 'Great Tit (Parus major)', 'Большая синица', 12),
    ('blue_tit', 'Лес днём', 'Blue Tit (Cyanistes caeruleus)', 'Лазоревка', 12),
    ('woodpecker_great', 'Лес днём', 'Great Spotted Woodpecker (Picoides major)', 'Большой пёстрый дятел', 12),
    ('woodpecker_green', 'Лес днём', 'Green Woodpecker (Picus viridis)', 'Зелёный дятел', 12),
    ('raven', 'Лес днём', 'Common Raven (Corvus corax)', 'Ворон', 12),
    ('carrion_crow', 'Лес днём', 'Carrion Crow (Corvus corone)', 'Чёрная ворона', 12),
    ('magpie', 'Лес днём', 'Eurasian Magpie (Pica pica)', 'Сорока', 12),
    ('robin', 'Лес днём', 'European Robin (Erithacus rubecula) (W1CDR0001525 BD17)', 'Малиновка', 12),
    ('wren', 'Лес днём', 'Eurasian Wren (Troglodytes troglodytes) (W1CDR0001461 BD5)', 'Крапивник', 10),
    ('nuthatch', 'Лес днём', 'Eurasian Nuthatch (Sitta europaea) (W1CDR0001520 BD24)', 'Поползень', 12),
    ('blackcap', 'Лес днём', 'Blackcap (Sylvia atricapilla) (W1CDR0001532 BD2)', 'Черноголовая славка', 12),
    ('goldfinch', 'Лес днём', 'European Goldfinch (Carduelis carduelis)', 'Щегол', 12),
    ('bullfinch', 'Лес днём', 'Bullfinch (Pyrrhula pyrrhula)', 'Снегирь', 12),
    ('mistle_thrush', 'Лес днём', 'Mistle Thrush (Turdus viscivorus)', 'Деряба', 12),
    ('nightingale', 'Лес днём', 'Common Nightingale (Luscinia megarhynchos)', 'Соловей', 16),
    ('capercaillie', 'Лес днём', 'Western Capercaillie (Tetrao urogallus)', 'Глухарь', 12),
    ('black_grouse', 'Лес днём', 'Black Grouse (Tetrao tetrix)', 'Тетерев', 12),
    ('golden_eagle', 'Лес днём', 'Golden Eagle (Aquila chrysaetos)', 'Беркут', 12),
    ('skylark', 'Поле и луга', 'Eurasian Skylark (Alauda arvensis)', 'Полевой жаворонок', 14),
    ('quail', 'Поле и луга', 'Common Quail (Coturnix coturnix)', 'Перепел', 12),
    ('yellowhammer', 'Поле и луга', 'Yellowhammer (Emberiza citrinella)', 'Обыкновенная овсянка', 12),
    ('corn_bunting', 'Поле и луга', 'Corn Bunting (Emberiza calandra)', 'Просянка', 12),
    ('meadow_pipit', 'Поле и луга', 'Meadow Pipit (Anthus pratensis)', 'Луговой конёк', 12),
    ('tree_pipit', 'Поле и луга', 'Tree Pipit (Anthus trivialis)', 'Лесной конёк', 12),
    ('whitethroat', 'Поле и луга', 'Common Whitethroat (Sylvia communis)', 'Серая славка', 12),
    ('tawny_owl_a', 'Ночь', 'Tawny Owl (Strix aluco) (W1CDR0001427 BD9)', 'Серая неясыть', 12),
    ('tawny_owl_b', 'Ночь', 'Tawny Owl (Strix aluco) (W1CDR0001519 BD8)', 'Серая неясыть, вторая запись', 12),
    ('tawny_owl_xc', 'Ночь', 'Strix aluco - Tawny Owl XC508689', 'Серая неясыть, запись xeno-canto', 12),
    ('barn_owl', 'Ночь', 'Barn Owl (Tyto alba)', 'Сипуха', 12),
    ('nightjar', 'Ночь', 'European Nightjar (Caprimulgus europaeus)', 'Козодой', 12),
    ('toad', 'Ночь', 'Common Toad (Bufo bufo)', 'Обыкновенная жаба', 12),
    ('frog_muhalnitsa', 'Ночь', 'Rana temporaria croaking at Muhalnitsa', 'Травяная лягушка, хор', 14),
    ('edible_frogs', 'Ночь', 'Edible frogs, sounds. May.', 'Озёрные лягушки', 14),
    ('pond_dordogne', 'Ночь', 'Nature sounds ambience in a Dordogne pond', 'Пруд ночью: лягушки и сверчки', 20),
    ('night_original', 'Ночь', 'Night original format.wav', 'Ночной фон', 20),
    ('mallard', 'Вода и побережье', 'Mallard (Anas platyrhynchos)', 'Кряква', 12),
    ('teal', 'Вода и побережье', 'Eurasian Teal (Anas crecca)', 'Свиязь-чирок', 12),
    ('wigeon', 'Вода и побережье', 'Eurasian Wigeon (Anas penelope)', 'Свиязь', 12),
    ('whooper_swan', 'Вода и побережье', 'Whooper Swan (Cygnus cygnus)', 'Кликун', 12),
    ('bewick_swan', 'Вода и побережье', "Bewick's Swan (Cygnus columbianus)", 'Малый лебедь', 12),
    ('canada_geese', 'Вода и побережье', 'Canada Geese (Branta canadensis)', 'Канадские гуси', 14),
    ('herring_gull', 'Вода и побережье', 'Herring Gull (Larus argentatus)', 'Серебристая чайка', 14),
    ('blackheaded_gulls', 'Вода и побережье', 'Black-headed Gulls (Larus ridibundus)', 'Озёрные чайки', 14),
    ('snipe', 'Вода и побережье', 'Common Snipe (Gallinago gallinago)', 'Бекас', 12),
    ('crake', 'Вода и побережье', 'Spotted Crake (Porzana porzana)', 'Погоныш', 12),
    ('lapwing', 'Вода и побережье', 'Northern Lapwing (Vanellus vanellus)', 'Чибис', 12),
    ('curlew', 'Вода и побережье', 'Eurasian Curlew (Numenius arquata)', 'Большой кроншнеп', 14),
    ('heron', 'Вода и побережье', 'Grey Heron (Ardea cinerea)', 'Серая цапля', 12),
    ('grebe', 'Вода и побережье', 'Great Crested Grebe (Podiceps cristatus)', 'Большая поганка', 12),
    ('sandpiper', 'Вода и побережье', 'Common Sandpiper (Actitis hypoleucos)', 'Перевозчик', 12),
    ('oystercatcher', 'Вода и побережье', 'Eurasian Oystercatcher (Haematopus ostralegus)', 'Кулик-сорока', 12),
    ('bittern', 'Вода и побережье', 'Eurasian Bittern (Botaurus stellaris)', 'Выпь', 12),
    ('wave_sea', 'Вода и побережье', 'Water wave.ogg', 'Волны морские', 20),
    ('wave_lake', 'Вода и побережье', 'Water wave lake Volta', 'Волны на озере', 20),
    ('stream_cc0', 'Вода и побережье', '433589 jackthemurray stream-river-water-up-close', 'Ручей вплотную', 20),
    ('stream_small', 'Вода и побережье', 'Sound Effects - The sound of a small stream', 'Малый ручей', 20),
    ('waterfall_birds', 'Вода и побережье', 'Waterfall and birds sounds', 'Водопад и птицы', 20),
    ('axmouth', 'Вода и побережье', 'Axmouth atmosphere (W1CDR0001422 BD24)', 'Атмосфера гавани, Британская библиотека', 20),
    ('burnham', 'Вода и побережье', 'Burnham Overy harbour atmosphere', 'Атмосфера гавани, Британская библиотека', 20),
    ('forest_dobroide', 'Лес как фон, ветер', 'Dobroide - 20060824.forest03 (cc-by)', 'Лес с ветром', 20),
    ('bourne_windy', 'Лес как фон, ветер', 'Bourne woods windy 2020-05-05 0757', 'Ветер в лесу', 20),
    ('bourne_sept', 'Лес как фон, ветер', 'Bourne Woods 2020-09-09 0844', 'Летний лес утром', 20),
    ('bourne_birdsong', 'Лес как фон, ветер', 'Bourne woods Birdsong 2020-05-02 0804', 'Птицы в лесу', 20),
    ('reveil_oiseaux', 'Лес как фон, ветер', 'Réveil des oiseaux.ogg', 'Рассветный хор птиц', 24),
    ('waidachswald', 'Лес как фон, ветер', 'Waidachswald Oberschefflenz Abend 20250616 2005', 'Лес вечером', 20),
    ('deciduous_forest', 'Лес как фон, ветер', '2020-04-28 deciduous forest.wav', 'Лиственный лес', 20),
    ('rain_glenshaw', 'Дождь и гроза', 'Heavy rain in Glenshaw, PA', 'Сильный дождь', 20),
    ('bourne_rain', 'Дождь и гроза', 'Bourne woods rain 2020-05-10 0800', 'Дождь в лесу', 20),
    ('rain_thunder_pd', 'Дождь и гроза', 'Rain thunder and other noises', 'Дождь и гром', 24),
    ('thunder_claps', 'Дождь и гроза', 'Thunder Claps.ogg', 'Удары грома', 14),
    ('rain_window', 'Дождь и гроза', 'Rain against the window', 'Дождь по стеклу', 16),
    ('bourne_birds_rain', 'Дождь и гроза', 'Bourne woods Birdsong and rain 2020-06-17 0742', 'Птицы под дождём', 20),
]


def get(params):
    q = urllib.parse.urlencode(params)
    for attempt in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(f'{API}?{q}', headers=UA), timeout=40) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code in (429, 503) and attempt < 7:
                time.sleep(4 + attempt * 5)
                continue
            return {'error': f'HTTP {e.code}'}
        except Exception as e:
            if attempt == 7:
                return {'error': str(e)}
            time.sleep(3 + attempt * 3)
    return {'error': 'перегрузка API'}


def strip_html(s):
    s = re.sub(r'<[^>]+>', ' ', s or '')
    s = s.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#039;', "'")
    return re.sub(r'\s+', ' ', s).strip()


def cmd_meta():
    """Описания файлов: точное название, автор, лицензия, ссылка, оригинальный URL."""
    meta = json.load(open(META, encoding='utf-8')) if os.path.exists(META) else {}
    todo = [(k, sub) for k, _, sub, _, _ in CANDS if k not in meta or 'title' not in meta[k]]
    # ищем полные названия в сохранённых списках поиска
    lists = {}
    for name in ('v236_bl_files.json', 'v236_fox_files.json', 'v236_lat_files.json', 'v236_env_files.json'):
        p = f'{ROOT}/scripts/{name}'
        if os.path.exists(p):
            lists.update(json.load(open(p, encoding='utf-8')))
    resolved = {}
    for k, sub in todo:
        hits = [t for t in lists if t[5:].startswith(sub)]
        if len(hits) == 1:
            resolved[k] = hits[0]
        else:
            print(f'  НЕ ОДНОЗНАЧНО/НЕТ: {k}: {sub} → {hits}')
    titles = list(resolved.values())
    found = {}
    for i in range(0, len(titles), 50):
        d = get({'action': 'query', 'titles': '|'.join(titles[i:i + 50]), 'prop': 'imageinfo',
                 'iiprop': 'url|size|extmetadata|mime', 'format': 'json'})
        for p in d.get('query', {}).get('pages', {}).values():
            if 'imageinfo' in p:
                found[p['title']] = p['imageinfo'][0]
        time.sleep(1.5)
    for k, sub, desc, secs in [(k, s, d, n) for k, _, s, d, n in CANDS if k in resolved]:
        ii = found.get(resolved[k])
        if not ii:
            print(f'  НЕТ ОПИСАНИЯ: {k}')
            continue
        md = ii.get('extmetadata', {})
        meta[k] = {
            'title': resolved[k], 'desc': desc, 'secs': secs,
            'group': next(g for kk, g, _, _, _ in CANDS if kk == k),
            'artist': strip_html(md.get('Artist', {}).get('value', ''))[:120],
            'credit': strip_html(md.get('Credit', {}).get('value', ''))[:160],
            'license': strip_html(md.get('LicenseShortName', {}).get('value', '')),
            'license_url': strip_html(md.get('LicenseUrl', {}).get('value', '')),
            'page': 'https://commons.wikimedia.org/wiki/' + urllib.parse.quote(resolved[k].replace(' ', '_')),
            'url': ii.get('url', ''), 'size': ii.get('size', 0), 'duration': ii.get('duration', 0),
            'descriptionurl': ii.get('descriptionurl', ''),
        }
    json.dump(meta, open(META, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'описания: {len(meta)} из {len(CANDS)}')
    for k, v in meta.items():
        print(f"  {k:22s} [{v['license']}] {v['duration']:6.1f} с {v['size'] / 1048576:6.2f} МБ  автор: {v['artist'][:50]} | кредит: {v['credit'][:60]}")


def cmd_dl():
    """Скачать оригиналы: каждый в свою папку."""
    meta = json.load(open(META, encoding='utf-8'))
    for k, v in meta.items():
        d = f'{RAW}/{k}'
        os.makedirs(d, exist_ok=True)
        ext = os.path.splitext(urllib.parse.urlparse(v['url']).path)[1].lower() or '.bin'
        dst = f'{d}/original{ext}'
        if os.path.exists(dst) and os.path.getsize(dst) == v['size']:
            continue
        for attempt in range(5):
            try:
                req = urllib.request.Request(v['url'], headers=UA)
                with urllib.request.urlopen(req, timeout=120) as r, open(dst + '.part', 'wb') as f:
                    while True:
                        chunk = r.read(1 << 20)
                        if not chunk:
                            break
                        f.write(chunk)
                if os.path.getsize(dst + '.part') != v['size']:
                    raise IOError(f"размер {os.path.getsize(dst + '.part')} ≠ {v['size']}")
                os.replace(dst + '.part', dst)
                print(f'  {k:22s} {v["size"] / 1048576:6.2f} МБ ok')
                break
            except Exception as e:
                print(f'  {k:22s} попытка {attempt + 1}: {e}')
                time.sleep(5 + attempt * 5)
        time.sleep(1.0)


def probe(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_name,sample_rate,channels:format=duration',
                          '-of', 'json', path], capture_output=True, text=True).stdout
    j = json.loads(out or '{}')
    st = (j.get('streams') or [{}])[0]
    num = lambda x: int(x) if str(x).isdigit() else 0   # ffprobe отдаёт «N/A» для пустого поля
    return {'codec': st.get('codec_name') or '?', 'rate': num(st.get('sample_rate')), 'ch': num(st.get('channels')),
            'dur': float(j.get('format', {}).get('duration') or 0)}


def envelope(path, sr=4000):
    """Огибающая громкости (среднеквадратичная по окнам 0.25 с) — через ffmpeg, без чтения файла как кода."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                         capture_output=True).stdout
    a = array.array('f')
    a.frombytes(raw[:len(raw) // 4 * 4])
    win = sr // 4
    env = []
    for i in range(0, len(a) - win + 1, win):
        s = 0.0
        for x in a[i:i + win]:
            s += x * x
        env.append(math.sqrt(s / win))
    return env


def best_window(env, secs, sr_win=4, min_start=1.0):
    """Окно длиной secs с наибольшей средней энергией; шумовые первые секунды пропускаем."""
    n = max(1, int(secs * sr_win))
    start0 = int(min_start * sr_win)
    if len(env) <= n:
        return 0.0
    best, best_i = -1.0, 0
    acc = sum(x * x for x in env[start0:start0 + n])
    for i in range(start0, len(env) - n + 1):
        if i > start0:
            acc += env[i + n - 1] ** 2 - env[i - 1] ** 2
        if acc > best:
            best, best_i = acc, i
    return best_i / sr_win


def cmd_cut():
    """Проверка оригинала + самый громкий фрагмент + нормировка громкости → .opus."""
    meta = json.load(open(META, encoding='utf-8'))
    os.makedirs(CLIPS, exist_ok=True)
    for k, v in meta.items():
        d = f'{RAW}/{k}'
        files = [f for f in os.listdir(d) if f.startswith('original') and not f.endswith('.part')] if os.path.isdir(d) else []
        if not files:
            print(f'  {k:22s} НЕТ ОРИГИНАЛА')
            v['error'] = 'нет оригинала'
            continue
        src = f'{d}/{files[0]}'
        pr = probe(src)
        if not pr['dur'] or pr['codec'] == 'unknown':
            print(f'  {k:22s} ФАЙЛ НЕ ЧИТАЕТСЯ: {pr}')
            v['error'] = 'не читается'
            continue
        env = envelope(src)
        rms_all = math.sqrt(sum(x * x for x in env) / max(len(env), 1))
        if rms_all < 1e-4:
            print(f'  {k:22s} ТИШИНА (rms {rms_all:.2e})')
            v['error'] = 'тишина'
            continue
        secs = min(v['secs'], pr['dur'])
        start = best_window(env, secs)
        win = env[int(start * 4):int((start + secs) * 4)]
        rms_w = math.sqrt(sum(x * x for x in win) / max(len(win), 1))
        gain = min(20 * math.log10(0.10 / max(rms_w, 1e-6)), 30.0)   # к ≈ −20 dBFS, не выше +30 дБ
        dst = f'{CLIPS}/{k}.opus'
        fade = min(0.15, secs / 8)
        af = (f'atrim=start={start:.3f}:duration={secs:.3f},asetpts=PTS-STARTPTS,'
              f'aformat=sample_fmts=fltp:sample_rates=44100,volume={gain:.2f}dB,'
              f'afade=t=in:d={fade},afade=t=out:st={secs - fade:.3f}:d={fade},alimiter=limit=0.891:level=false')
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-af', af, '-c:a', 'libopus', '-b:a', '48k',
                            '-vbr', 'on', dst], capture_output=True, text=True)
        if r.returncode != 0:
            print(f'  {k:22s} ОШИБКА FFMPEG: {r.stderr[:200]}')
            v['error'] = 'ffmpeg'
            continue
        cp = probe(dst)
        v.update({'src_codec': pr['codec'], 'src_rate': pr['rate'], 'src_ch': pr['ch'], 'src_dur': round(pr['dur'], 1),
                  'start': round(start, 2), 'clip_secs': round(cp['dur'], 2), 'gain_db': round(gain, 1),
                  'rms_src_dbfs': round(20 * math.log10(max(rms_all, 1e-9)), 1), 'clip_bytes': os.path.getsize(dst)})
        v.pop('error', None)
        print(f"  {k:22s} {pr['dur']:6.1f} с {pr['rate']} Гц x{pr['ch']} {pr['codec']:6s} → фрагмент с {start:6.2f} с, "
              f"усиление {gain:+5.1f} дБ, {os.path.getsize(dst) // 1024} КБ")
    json.dump(meta, open(META, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    flags = [a for a in sys.argv[1:] if a.startswith('--')]
    if not flags or '--meta' in flags:
        cmd_meta()
    if '--dl' in flags:
        cmd_dl()
    if '--cut' in flags:
        cmd_cut()
