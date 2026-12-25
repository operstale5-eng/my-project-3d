'use strict';
// v154_demo_rollback.js — ДЕМОНСТРАЦИЯ ОТКАТА туда-обратно (юзер хочет убедиться):
// Фаза 1: снимаем манифест текущей версии (v153-эра, наследница v149)
// Фаза 2: git reset --hard v97 (реальный откат дерева), чистый рестарт dev, проба через порт 81
// Фаза 3: возврат v153 (git reset --hard cbdf7c8), рестарт, повторная проба
// Манифест: версия-подпись каждого ключевого файла (v149 = audio.rpm, vehicles3d v147/v150, cones v141, подземка v121b...)
const fs = require('fs');
const { execSync } = require('child_process');
const path = require('path');
const ROOT = '/home/z/my-project';

const VERSION_FILES = [
  // [файл, маркер версии]
  ['src/lib/game/audio.ts', m => `rpm-маркеров: ${m ? (m.match(/rpm/g) || []).length : -1} (v149 = звук двигателя по оборотам)`],
  ['src/lib/game/vehicles3d.ts', s => `строк: ${s === null ? -1 : s.split('\n').length} (v147/v150 = новые 3D-машины)`],
  ['src/lib/game/cones.ts', s => `строк: ${s === null ? -1 : s.split('\n').length} (v141 = конусы)`],
  ['src/lib/game/undercity.ts', s => `строк: ${s === null ? -1 : s.split('\n').length} (v113/v121b = подземка)`],
  ['src/lib/game/fearcave.ts', s => `строк: ${s === null ? -1 : s.split('\n').length} (v114 = пещера страха)`],
  ['src/lib/game/fearisland.ts', s => `строк: ${s === null ? -1 : s.split('\n').length} (v115 = остров страха)`],
  ['src/components/game/RadioPanel.tsx', s => `строк: ${s === null ? -1 : s.split('\n').length} (v123 = радиопанель)`],
  ['src/app/api/ai/route.ts', s => `строк: ${s === null ? -1 : s.split('\n').length} (v122 = ИИ-штаб)`],
  ['public/models/vehicles/jeep.glb', () => 'GLB-модель джипа с текстурами (v152-запечка)'],
  ['public/models/vehicles/buggy.glb', () => 'GLB-модель багги (v152-запечка)'],
];

function manifest(label) {
  const lines = [`=== ${label} ===`];
  lines.push(`git HEAD: ${execSync('git log -1 --oneline', { cwd: ROOT }).toString().split(' ')[0]}`);
  for (const [f, desc] of VERSION_FILES) {
    const p = path.join(ROOT, f);
    if (fs.existsSync(p)) {
      const st = fs.statSync(p);
      if (f.endsWith('.glb')) lines.push(`  ✓ ${f} — ${st.size} байт — ${desc(null)}`);
      else lines.push(`  ✓ ${f} — ${desc(fs.readFileSync(p, 'utf8'))}`);
    } else {
      lines.push(`  ✗ ${f} — ОТСУТСТВУЕТ (версия до появления фичи)`);
    }
  }
  return lines.join('\n');
}

const phase = process.argv[2];
if (phase === 'manifest') {
  fs.writeFileSync(process.argv[3], manifest(process.argv[4] || 'состояние'));
  console.log(fs.readFileSync(process.argv[3], 'utf8'));
} else if (phase === 'snapshot') {
  // Снимок дерева v153-эры: src + key public + package — для мгновенного возврата без git-танцев
  execSync(`tar -czf ${ROOT}/cache/vault/v153era.tar.gz src scripts/v153_preview_check.js package.json bun.lock`, { cwd: ROOT, stdio: 'inherit' });
  console.log('снимок v153-эры:', fs.statSync(path.join(ROOT, 'cache/vault/v153era.tar.gz')).size, 'байт');
} else {
  console.log('используй: manifest <файл> <метка> | snapshot');
}
