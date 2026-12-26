#!/usr/bin/env bash
# v174: скачать GLB транспорта с Objaverse-HF (uid Sketchfab = uid Objaverse)
# bruteforce шардов 000-000..000-255 → HEAD 200 → скачать
set -u
UA="Mozilla/5.0 (X11; Linux x86_64) Chrome/120.0 Safari/537.36"
DIR=/home/z/my-project/public/models/vehicles
TMP=/tmp/veh_dl
mkdir -p "$DIR" "$TMP"

# name uid
KINDS=(
  "jeep 5cd3ea8eb94c4f5597cc086b2df40e58"
  "buggy b6a04764e3ea42cc9021327fdccd45ab"
  "moto 7d446ec9135c4e35892714d117b37268"
  "bike 99d6dce2e49e4ba185ac108ab044524d"
)
# pickup/truck — кандидаты David_Holiday (год неизвестен, выберем по манифесту колёс)
PICKUPS=(
  "pickup_1985 739e91e06d4d4aa791c157bfdd34aa25"
  "pickup_2019 a0faa0f4de6d4830b3d2ef34442abae4"
  "pickup_2002 5e0e5ec5ba124af39d7a7d737c70e959"
  "pickup_2013 ca35fb231d03429fa67daf98e6ac445b"
)
TRUCKS=(
  "truck b4c755eab3d54436b7ec8f9d2fa772dc"
)

find_shard() { # $1=uid → echo shard path
  local uid=$1 s
  for s in $(seq 0 255); do
    local p=$(printf "glbs/000-%03d/%s.glb" "$s" "$uid")
    # -L обязателен: HF отдаёт 302 на CDN, без него все ответы «302»
    code=$(curl -s -o /dev/null -w "%{http_code}" -I -L -m 15 -A "$UA" "https://huggingface.co/datasets/allenai/objaverse/resolve/main/$p")
    if [ "$code" = "200" ]; then echo "$p"; return 0; fi
  done
  return 1
}

download() { # $1=name $2=uid
  local name=$1 uid=$2
  [ -s "$TMP/$name.glb" ] && { echo "  cache $name"; return 0; }
  local p=$(find_shard "$uid")
  if [ -z "$p" ]; then echo "  NOSHARD $name ($uid)"; return 1; fi
  curl -s -L -m 600 -A "$UA" "https://huggingface.co/datasets/allenai/objaverse/resolve/main/$p" -o "$TMP/$name.glb"
  if [ -s "$TMP/$name.glb" ] && head -c 4 "$TMP/$name.glb" | grep -q glTF; then
    echo "  OK $name $(du -m "$TMP/$name.glb" | cut -f1)МБ ($p)"
  else echo "  FAIL $name"; rm -f "$TMP/$name.glb"; return 1; fi
}

echo "== основные:"
for k in "${KINDS[@]}"; do download $k; done
echo "== пикапы (кандидаты):"
for k in "${PICKUPS[@]}"; do download $k; done
echo "== самосвал:"
for k in "${TRUCKS[@]}"; do download $k; done
ls -la "$TMP" | tail -12
