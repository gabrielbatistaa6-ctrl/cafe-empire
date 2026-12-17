import Phaser from 'phaser'

const SIZE = 12
const TILE_W = 64
const TILE_H = 32

/** Cena provisória da E0: só prova que o Phaser renderiza um plano isométrico. */
export class FoundationScene extends Phaser.Scene {
  private floor!: Phaser.GameObjects.Graphics

  constructor() {
    super('foundation')
  }

  create() {
    this.floor = this.add.graphics()
    for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y < SIZE; y++) {
        const cx = ((x - y) * TILE_W) / 2
        const cy = ((x + y) * TILE_H) / 2
        const points = [
          new Phaser.Math.Vector2(cx, cy),
          new Phaser.Math.Vector2(cx + TILE_W / 2, cy + TILE_H / 2),
          new Phaser.Math.Vector2(cx, cy + TILE_H),
          new Phaser.Math.Vector2(cx - TILE_W / 2, cy + TILE_H / 2),
        ]
        this.floor.fillStyle((x + y) % 2 ? 0x9b643d : 0xb87b4c)
        this.floor.fillPoints(points, true)
        this.floor.lineStyle(1, 0x4a2819, 0.6)
        this.floor.strokePoints(points, true)
      }
    }
    this.layout()
    this.scale.on('resize', this.layout, this)
    this.events.once('shutdown', () => this.scale.off('resize', this.layout, this))
    this.game.events.emit('scene-ready')
  }

  private layout() {
    const { width, height } = this.scale
    const zoom = Math.min(1.4, (width * 0.92) / (SIZE * TILE_W), (height * 0.75) / (SIZE * TILE_H))
    this.floor.setScale(zoom).setPosition(width / 2, (height - SIZE * TILE_H * zoom) / 2)
  }
}
