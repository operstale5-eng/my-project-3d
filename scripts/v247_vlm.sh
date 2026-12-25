#!/usr/bin/env bash
# v247_vlm.sh — спросить картинку у VLM и напечатать только текст ответа.
# usage: bash scripts/v247_vlm.sh <image.jpg> "вопрос"
set -euo pipefail
img="$1"; q="$2"
z-ai vision -p "$q" -i "$img" 2>/dev/null | python3 -I -c '
import json, sys
raw = sys.stdin.read()
try:
    raw = raw[raw.index("{"):]
    d = json.loads(raw)
    c = d["choices"][0]["message"]["content"]
    if isinstance(c, list):
        c = " ".join(x.get("text", "") for x in c)
    print(c)
except Exception:
    print("RAW:", raw[-1500:])
'
