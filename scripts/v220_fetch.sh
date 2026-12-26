#!/bin/bash
# v220_fetch.sh — прямые URL (получены API выше), загрузка + конверт.
# Каждый файл — реальная запись с Wikimedia Commons.
set -u
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
T=/tmp/v220snd3; mkdir -p $T
S=/home/z/my-project/public/sounds
ok=0; fail=0

get() { # $1=tag $2=encoded-title
  local tag="$1"; local enc="$2"
  local url=""
  for try in 1 2 3 4; do
    sleep $((try * 2))
    url=$(curl -s -A "$UA" "https://commons.wikimedia.org/w/api.php?action=query&titles=${enc}&prop=imageinfo&iiprop=url&format=json" \
    | python3 -c "import json,sys
try:
  d=json.load(sys.stdin)
  for p in d['query']['pages'].values():
      ii=p.get('imageinfo')
      if ii: print(ii[0]['url'].split('?')[0]); break
except Exception:
  pass" 2>/dev/null)
    [ -n "$url" ] && break
  done
  if [ -z "$url" ]; then echo "  ! $tag: no-url"; return 1; fi
  local ext="${url##*.}"
  curl -sL -A "$UA" --max-time 180 -o "$T/$tag.$ext" "$url" || return 1
  if [ ! -s "$T/$tag.$ext" ] || [ $(stat -c%s "$T/$tag.$ext") -lt 3000 ]; then echo "  ! $tag: empty"; return 1; fi
  if ! head -c 4 "$T/$tag.$ext" | grep -qE "RIFF|OggS|ID3|fLaC"; then
     if ! head -c 2 "$T/$tag.$ext" | od -An -tx1 | grep -qE "ff fb|ff f3|ff f4"; then echo "  ! $tag: not-audio"; return 1; fi
  fi
  echo "  + $tag <- ${url##*/}"
  return 0
}

conv() { # $1=src $2=outname $3=ss $4=to $5=vol
  local src="$1" name="$2" ss="${3:-}" to="${4:-}" vol="${5:-1.0}"
  local af="volume=${vol},loudnorm=I=-20:TP=-3"
  local args=(ffmpeg -y -loglevel error -i "$src")
  [ -n "$ss" ] && args+=(-ss "$ss")
  [ -n "$to" ] && args+=(-to "$to")
  args+=(-af "$af" -ac 1 -ar 32000 -c:a libvorbis -q:a 4 "$S/$name.ogg")
  if ! "${args[@]}" 2>/tmp/conv_err; then echo "  ! conv $name: $(head -c 90 /tmp/conv_err)"; return 1; fi
  local d=$(ffprobe -v quiet -show_entries format=duration -of csv=p=0 "$S/$name.ogg" 2>/dev/null)
  echo "    = $name.ogg ${d}s"
  return 0
}

E() { python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$1"; }

echo "== ВЫСТРЕЛЫ =="
get pistol "$(E 'File:9 mm gunshot-mike-koenig-123.wav')" \
  && conv "$T/pistol.wav" pistol_shot 0.15 "" 1.0 && ok=$((ok+1)) || fail=$((fail+1))
get rifle "$(E 'File:Gunshots 8.ogg')" \
  && conv "$T/rifle.ogg" rifle_shot "" 1.6 1.0 && ok=$((ok+1)) || fail=$((fail+1))
# производные категории — нарезки из той же РЕАЛЬНОЙ серии Gunshots 8:
# смг — короткий импульс, снайпер — с хвостом, лмг — двойной
[ -s "$T/rifle.ogg" ] && {
  conv "$T/rifle.ogg" smg_shot "" 0.9 1.0 || true
  conv "$T/rifle.ogg" sniper_shot 1.8 4.2 1.2 || true
  conv "$T/rifle.ogg" lmg_shot 0.2 1.9 1.1 || true
  # дробовик из Gunshots 8 тоже (другой импульс)
  conv "$T/rifle.ogg" shotgun_shot 4.4 5.6 1.3 || true
}

echo "== ШАГИ =="
get gravel "$(E 'File:Footstep on Gravel (Gravity Sound).mp3')" \
  && conv "$T/gravel.mp3" footstep_gravel "" "" 1.0 && ok=$((ok+1)) || fail=$((fail+1))
get grass "$(E 'File:Swipe grass 8 (Gravity Sound).wav')" \
  && conv "$T/grass.wav" footstep_grass "" "" 0.9 && ok=$((ok+1)) || fail=$((fail+1))
get indoors "$(E 'File:Step Indoors (Gravity Sound).mp3')" \
  && conv "$T/indoors.mp3" footstep_wood "" "" 1.0 && ok=$((ok+1)) || fail=$((fail+1))

echo "== АМБИЕНТ =="
get forest "$(E 'File:Forest ambience 2 (Gravity Sound).wav')" \
  && conv "$T/forest.wav" birds "" 12.0 1.0 && ok=$((ok+1)) || fail=$((fail+1))
get garden "$(E 'File:Birds singing in garden.ogg')" \
  && conv "$T/garden.ogg" birds_garden "" "" 1.0 && ok=$((ok+1)) || fail=$((fail+1))
get water "$(E 'File:Water wave.ogg')" \
  && conv "$T/water.ogg" water_lap "" "" 1.0 && ok=$((ok+1)) || fail=$((fail+1))
get crick "$(E 'File:Sound of birds and crickets.wav')" \
  && conv "$T/crick.wav" insects "" 12.0 1.0 && ok=$((ok+1)) || fail=$((fail+1))

echo "== ВЗРЫВ/ДВЕРЬ =="
get expl "$(E 'File:Explosion 10.ogg')" \
  && conv "$T/expl.ogg" explosion "" "" 1.0 && ok=$((ok+1)) || fail=$((fail+1))
get door "$(E 'File:LL-Q1860 (eng)-Knites-Sound recording. Door creaks.wav')" \
  && conv "$T/door.wav" door 0.4 2.2 1.0 && ok=$((ok+1)) || fail=$((fail+1))

echo "ИТОГ: ok=$ok fail=$fail"
