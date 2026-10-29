'use client'

import dynamic from 'next/dynamic'

const GameShell = dynamic(() => import('@/components/game/GameShell'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 bg-neutral-950 flex items-center justify-center font-mono text-white/60 text-sm tracking-[0.3em]">
      ЗАГРУЗКА ОСТРОВА...
    </div>
  ),
})

export default function Home() {
  return <GameShell />
}
