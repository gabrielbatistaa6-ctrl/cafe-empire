import Phaser from 'phaser'
import { useEffect, useRef } from 'react'
import { CafeScene } from './CafeScene'

export default function GameView() {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current!,
      transparent: true,
      disableContextMenu: true,
      scale: { mode: Phaser.Scale.RESIZE },
      scene: [CafeScene],
    })
    game.events.once('scene-ready', () => {
      host.current?.setAttribute('data-ready', 'true')
      // Usado pelos testes de tela para clicar em uma célula do salão.
      Object.assign(window, {
        __cellToClient: (x: number, y: number) => {
          const cam = game.scene.getScene('cafe').cameras.main
          const wx = (x - y) * 32, wy = (x + y + 1) * 16
          return {
            x: (wx - cam.worldView.x) * cam.zoom,
            y: (wy - cam.worldView.y) * cam.zoom,
          }
        },
      })
    })
    return () => game.destroy(true)
  }, [])

  return <div ref={host} className="canvas" data-testid="game-canvas" />
}
