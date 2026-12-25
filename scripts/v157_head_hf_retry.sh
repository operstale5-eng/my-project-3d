#!/bin/bash
# v157: повторная HEAD-проверка HuggingFace-ссылок с паузами (429 = rate-limit, не мёртвая ссылка).
set -u
OUT=/home/z/my-project/scripts/v157_head_hf_retry.txt
: > "$OUT"

declare -A HF=(
  [jeep_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-053/5cd3ea8eb94c4f5597cc086b2df40e58.glb"
  [buggy_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-015/b6a04764e3ea42cc9021327fdccd45ab.glb"
  [moto_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-150/7d446ec9135c4e35892714d117b37268.glb"
  [pickup_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-068/e55c3adad31749fa8c78496048f7f191.glb"
  [truck_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-086/b4c755eab3d54436b7ec8f9d2fa772dc.glb"
  [bike_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-054/99d6dce2e49e4ba185ac108ab044524d.glb"
  [boat_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-116/5179fae82dad4ef88fab9fd683bb23bf.glb"
  [rowboat_hf]="https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-057/673b12ee248d4ff5a919f1678517d8be.glb"
)

# порядок фиксированный, пауза 8с между запросами
for key in jeep_hf buggy_hf moto_hf pickup_hf truck_hf bike_hf boat_hf rowboat_hf; do
  url="${HF[$key]}"
  hdr=$(curl -sIL "$url" --max-time 15 2>/dev/null | tr -d '\r')
  code=$(curl -sIL "$url" --max-time 15 -o /dev/null -w '%{http_code}' 2>&1)
  clen=$(echo "$hdr" | grep -i '^content-length:' | tail -1 | awk '{print $2}')
  loc=$(echo "$hdr" | grep -i '^location:' | tail -1 | awk '{print $2}')
  echo "$key|$code|clen=${clen:-na}|loc=${loc:-none}" | tee -a "$OUT"
  sleep 8
done
echo "done -> $OUT"
