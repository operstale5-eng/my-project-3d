#!/bin/bash
# v157: HEAD-проверка всех исходных ссылок (Sketchfab страницы + HuggingFace GLB). Только HEAD, без скачивания.
set -u

declare -A URLS=(
  [jeep_sketchfab]="https://sketchfab.com/3d-models/hummer-h2-5cd3ea8eb94c4f5597cc086b2df40e58"
  [buggy_sketchfab]="https://sketchfab.com/3d-models/bmw-m3-need-for-speed-most-wanted-b6a04764e3ea42cc9021327fdccd45ab"
  [moto_sketchfab]="https://sketchfab.com/3d-models/harley-davidson-breakout-7d446ec9135c4e35892714d117b37268"
  [pickup_sketchfab]="https://sketchfab.com/3d-models/chevy-silverado-1500-e55c3adad31749fa8c78496048f7f191"
  [truck_sketchfab]="https://sketchfab.com/3d-models/kenworth-t800-military-construction-b4c755eab3d54436b7ec8f9d2fa772dc"
  [bike_sketchfab]="https://sketchfab.com/3d-models/bike-ardis-verona-28-99d6dce2e49e4ba185ac108ab044524d"
  [boat_sketchfab]="https://sketchfab.com/3d-models/sjark-i-vard-5179fae82dad4ef88fab9fd683bb23bf"
  [rowboat_sketchfab]="https://sketchfab.com/3d-models/meixizhen-3-673b12ee248d4ff5a919f1678517d8be"
  [jeep_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-053/5cd3ea8eb94c4f5597cc086b2df40e58.glb"
  [buggy_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-015/b6a04764e3ea42cc9021327fdccd45ab.glb"
  [moto_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-150/7d446ec9135c4e35892714d117b37268.glb"
  [pickup_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-068/e55c3adad31749fa8c78496048f7f191.glb"
  [truck_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-086/b4c755eab3d54436b7ec8f9d2fa772dc.glb"
  [bike_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-054/99d6dce2e49e4ba185ac108ab044524d.glb"
  [boat_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-116/5179fae82dad4ef88fab9fd683bb23bf.glb"
  [rowboat_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-057/673b12ee248d4ff5a919f1678517d8be.glb"
)

OUT=/home/z/my-project/scripts/v157_head_results.txt
: > "$OUT"

for key in "${!URLS[@]}"; do
  url="${URLS[$key]}"
  # -s тихо, -I HEAD, -L следуем редиректам (HF отдаёт 302 на CDN), --max-time 10
  resp=$(curl -sIL "$url" --max-time 10 -o /dev/null -w '%{http_code} %{content_type} %{size_download}' 2>&1)
  code=$(echo "$resp" | awk '{print $1}')
  # Итоговый код после редиректов; дополнительно вытащим content-length последнего ответа
  hdr=$(curl -sIL "$url" --max-time 10 2>/dev/null | tr -d '\r')
  clen=$(echo "$hdr" | grep -i '^content-length:' | tail -1 | awk '{print $2}')
  echo "$key|$code|${clen:-na}|$url" | tee -a "$OUT"
done
echo "---"
echo "saved -> $OUT"
