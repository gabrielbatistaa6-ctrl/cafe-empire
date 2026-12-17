import Phaser from 'phaser'
import { useEffect, useRef } from 'react'
import { FoundationScene } from './FoundationScene'

export default function GameView() {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current!,
      transparent: true,
      scale: { mode: Phaser.Scale.RESIZE },
      scene: [FoundationScene],
    })
    game.events.once('scene-ready', () => host.current?.setAttribute('data-ready', 'true'))
    return () => game.destroy(true)
  }, [])

  return <div ref={host} className="canvas" data-testid="game-canvas" />
}
