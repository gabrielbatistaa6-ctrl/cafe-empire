import { lazy, Suspense, useState } from 'react'

const GameView = lazy(() => import('./game/GameView'))
const Hud = lazy(() => import('./game/Hud').then((m) => ({ default: m.Hud })))

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 160 140" aria-hidden="true">
      <g fill="none" stroke="#f3d9b1" strokeWidth="5" strokeLinecap="round">
        <path className="steam" d="M62 42c-12-14 12-20 0-36" />
        <path className="steam s2" d="M82 42c-12-14 12-20 0-36" />
        <path className="steam s3" d="M102 42c-12-14 12-20 0-36" />
      </g>
      <ellipse cx="82" cy="126" rx="74" ry="12" fill="#1d100b" opacity=".5" />
      <path d="M118 72h8a22 22 0 0 1 0 44h-12" fill="none" stroke="#e8a75d" strokeWidth="10" />
      <path d="M36 56h92v34a42 42 0 0 1-42 42h-8a42 42 0 0 1-42-42Z" fill="#e8a75d" />
      <ellipse cx="82" cy="57" rx="46" ry="10" fill="#6b3b22" stroke="#f3d9b1" strokeWidth="4" />
    </svg>
  )
}

export function App() {
  const [playing, setPlaying] = useState(false)

  if (playing) {
    return (
      <main className="game">
        <Suspense fallback={<p className="note">Carregando…</p>}>
          <GameView />
          <Hud onExit={() => setPlaying(false)} />
        </Suspense>
      </main>
    )
  }

  return (
    <main className="home">
      <Logo />
      <h1>Café Empire</h1>
      <p>De uma xícara a um império.</p>
      <button className="play" onClick={() => setPlaying(true)}>Jogar</button>
      <small>Versão em desenvolvimento · primeira versão jogável</small>
    </main>
  )
}
