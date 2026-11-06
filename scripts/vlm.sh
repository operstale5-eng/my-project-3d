#!/bin/bash
# vlm.sh <image> <prompt> — анализ снимка, ответ текстом
z-ai vision -p "$2" -i "$1" -o /tmp/v41/_vlm.json >/dev/null 2>&1
python3 - << 'EOF'
import json
with open('/tmp/v41/_vlm.json') as f:
    d = json.load(f)
print(d['choices'][0]['message']['content'])
EOF
