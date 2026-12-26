#!/usr/bin/env python3
# vlm.py — обёртка над «z-ai vision»: печатает только ответ модели.
# Запуск: python3 scripts/vlm.py <картинка> "<вопрос>"   (ответ = текст)
import json, subprocess, sys

img, prompt = sys.argv[1], sys.argv[2]
raw = subprocess.run(['z-ai', 'vision', '-p', prompt, '-i', img], capture_output=True, text=True, timeout=240).stdout
start = raw.find('{')
try:
    d = json.loads(raw[start:raw.rfind('}') + 1])
    print(d['choices'][0]['message']['content'].strip())
except Exception:
    print('ОТВЕТ НЕ РАЗОБРАН:', raw[-600:])
