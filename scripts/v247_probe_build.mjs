// v247_probe_build.mjs — сборка esbuild-бандлов зонда (probe.ts → probe.bundle.js)
// и запекалки луны (bake.ts → bake.bundle.js). node scripts/v247_probe_build.mjs
import { execFileSync } from 'node:child_process'

const ROOT = '/home/z/my-project'
const ESBUILD = ROOT + '/node_modules/.bin/esbuild'
const common = ['--bundle', '--format=esm', '--platform=browser', '--target=es2020', '--alias:@=./src', '--log-level=warning']

function build(src, out) {
  const t0 = Date.now()
  execFileSync(ESBUILD, [ROOT + src, ...common, '--outfile=' + ROOT + out], { stdio: 'inherit' })
  console.log('собрано', out, 'за', ((Date.now() - t0) / 1000).toFixed(1), 'с')
}

build('/scripts/v247_probe_src/probe.ts', '/_probe247/probe.bundle.js')
build('/scripts/v247_bake_src/bake.ts', '/_probe247/bake.bundle.js')
