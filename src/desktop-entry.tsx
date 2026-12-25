// v184: точка входа десктоп-приложения (без next/dynamic).
// Ядро игры — тот же GameShell, что и в веб-версии.
import ReactDOM from 'react-dom/client'
import GameShell from '@/components/game/GameShell'

const root = ReactDOM.createRoot(document.getElementById('root')!)
root.render(<GameShell />)
