import { build } from 'esbuild'
const r = await build({
  entryPoints: ['src/components/game/HUD.tsx'],
  bundle: true, format: 'esm', platform: 'browser', minify: false,
  outfile: '/tmp/hud_bundle.js',
  alias: { '@': '/home/z/my-project/src' },
  loader: { '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl', '.css': 'empty' },
  external: ['react', 'react-dom', 'three', 'zustand', 'next/*', '@/store/*', '@/lib/*'],
  logLevel: 'silent',
})
console.log('esbuild ok')
