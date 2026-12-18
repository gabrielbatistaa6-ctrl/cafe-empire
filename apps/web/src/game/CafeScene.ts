import { cellsOf, DOOR, findItem, formatMoney, GRID, staffSpots, type Customer, type Furniture } from '@cafe-empire/core'
import Phaser from 'phaser'
import { box, drawFurniture, drawPerson, iso, shade, TH } from './art'
import { controller, type Snapshot } from './controller'

const WALL_H = 130

interface Actor { body: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Text }

export class CafeScene extends Phaser.Scene {
  private furniture = new Map<number, Phaser.GameObjects.Graphics>()
  private drawnFor: readonly Furniture[] | null = null
  private drawnStaff: unknown = null
  private drawnStaffFurniture: unknown = null
  private staffGfx: Phaser.GameObjects.Graphics[] = []
  private drawnSelection: number | null = null
  private actors = new Map<number, Actor>()
  private overlay!: Phaser.GameObjects.Graphics
  private ghost!: Phaser.GameObjects.Graphics
  private hover: { x: number; y: number } | null = null
  private press: { x: number; y: number; dragged: boolean } | null = null
  private userCamera = false

  constructor() {
    super('cafe')
  }

  create() {
    this.furniture.clear()
    this.actors.clear()
    this.drawnFor = null
    this.drawnStaff = null
    this.drawnStaffFurniture = null
    this.staffGfx = []
    this.drawRoom()
    this.overlay = this.add.graphics().setDepth(-1)
    this.ghost = this.add.graphics().setDepth(10000).setAlpha(0.7)
    this.fit()
    this.scale.on('resize', this.fit, this)

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.press = { x: p.x, y: p.y, dragged: false }
      this.hover = this.cellAt(p)
    })
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.hover = this.cellAt(p)
      if (!this.press || !p.isDown) return
      if (Math.hypot(p.x - this.press.x, p.y - this.press.y) > 8) this.press.dragged = true
      if (this.press.dragged) {
        const cam = this.cameras.main
        cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom
        cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom
        this.userCamera = true
      }
    })
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      const press = this.press
      this.press = null
      if (!press || press.dragged) return
      if (p.rightButtonReleased()) return controller.cancel()
      const cell = this.cellAt(p)
      controller.clickCell(cell.x, cell.y, this.pick(p))
    })
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), 0.35, 2.5))
      this.userCamera = true
    })

    this.events.once('shutdown', () => this.scale.off('resize', this.fit, this))
    this.events.once('destroy', () => this.scale.off('resize', this.fit, this))
    this.game.events.emit('scene-ready')
  }

  private fit() {
    const cam = this.cameras?.main
    if (!cam || this.userCamera) return
    const { width, height } = this.scale
    cam.setZoom(Math.min(1.25, width / (GRID * 64 + 60), (height - 150) / (GRID * TH + WALL_H + 40)))
    cam.centerOn(0, (GRID * TH) / 2 - WALL_H / 2 + 30 / cam.zoom)
  }

  private cellAt(p: Phaser.Input.Pointer) {
    const w = this.cameras.main.getWorldPoint(p.x, p.y)
    return { x: Math.floor(w.y / TH + w.x / 64), y: Math.floor(w.y / TH - w.x / 64) }
  }

  /** Móvel sob o ponteiro, considerando a altura do desenho (clicar na planta, não só no piso). */
  private pick(p: Phaser.Input.Pointer): number | null {
    const w = this.cameras.main.getWorldPoint(p.x, p.y)
    for (const z of [0, 20, 42, 62]) {
      const x = Math.floor((w.y + z) / TH + w.x / 64), y = Math.floor((w.y + z) / TH - w.x / 64)
      const hit = controller.getSnapshot().est.furniture.find((f) => cellsOf(f).some((c) => c.x === x && c.y === y))
      if (hit) return hit.id
    }
    return null
  }

  private drawRoom() {
    const g = this.add.graphics().setDepth(-10)
    const fill = (pts: { x: number; y: number }[], c: number, a = 1) => { g.fillStyle(c, a); g.fillPoints(pts as Phaser.Math.Vector2[], true) }
    box(g, 0, 0, GRID, GRID, -18, 0, 0x6e4329)
    for (let x = 0; x < GRID; x++)
      for (let y = 0; y < GRID; y++) {
        const pts = [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)]
        fill(pts, (x + y) % 2 ? 0xc98f5e : 0xdca774)
        g.lineStyle(1, 0x7a4c2d, 0.25); g.strokePoints(pts as Phaser.Math.Vector2[], true)
      }
    fill([iso(0, 0), iso(0, GRID), iso(0, GRID, WALL_H), iso(0, 0, WALL_H)], 0xf1dfc0)
    fill([iso(0, 0), iso(GRID, 0), iso(GRID, 0, WALL_H), iso(0, 0, WALL_H)], 0xe2c9a1)
    fill([iso(0, 0), iso(0, GRID), iso(0, GRID, 42), iso(0, 0, 42)], 0x5f7f6e)
    fill([iso(0, 0), iso(GRID, 0), iso(GRID, 0, 42), iso(0, 0, 42)], 0x4f6c5d)
    const window_ = (a: number, b: number, left: boolean) => {
      const at = (t: number, z: number) => (left ? iso(0, t, z) : iso(t, 0, z))
      fill([at(a - 0.12, 54), at(b + 0.12, 54), at(b + 0.12, 114), at(a - 0.12, 114)], 0x6e4329)
      fill([at(a, 60), at(b, 60), at(b, 108), at(a, 108)], 0xaedbe8)
      fill([at(a + 0.2, 60), at(a + 0.55, 60), at(a + 1.1, 108), at(a + 0.75, 108)], 0xffffff, 0.35)
    }
    window_(2, 4, true); window_(7, 9, true); window_(2.2, 4.2, false); window_(8.6, 10.6, false)
    box(g, -0.16, 0, 0, GRID, WALL_H, WALL_H + 6, 0x8a5a37)
    box(g, -0.16, -0.16, GRID, 0, WALL_H, WALL_H + 6, 0x8a5a37)
    // entrada
    fill([iso(DOOR.x, DOOR.y), iso(DOOR.x + 1, DOOR.y), iso(DOOR.x + 1, DOOR.y + 1), iso(DOOR.x, DOOR.y + 1)], 0x9e3b32)
    fill([iso(DOOR.x + 0.12, DOOR.y + 0.12), iso(DOOR.x + 0.88, DOOR.y + 0.12), iso(DOOR.x + 0.88, DOOR.y + 0.88), iso(DOOR.x + 0.12, DOOR.y + 0.88)], shade(0x9e3b32, 0.2))
  }

  update(time: number, delta: number) {
    controller.tick(delta)
    const snap = controller.getSnapshot()
    this.syncFurniture(snap)
    this.syncStaff(snap)
    this.syncActors(snap, time)
    this.drawEditing(snap)
    for (const e of controller.events.splice(0)) {
      const p = iso(e.x + 0.5, e.y + 0.5, 90)
      const label = this.add
        .text(p.x, p.y, e.kind === 'paid' ? `+${formatMoney(e.amount)}` : 'Demorou demais!', {
          fontFamily: 'system-ui, sans-serif', fontSize: '17px', fontStyle: 'bold',
          color: e.kind === 'paid' ? '#2f7d32' : '#a3271f', stroke: '#fff8ea', strokeThickness: 4,
        })
        .setOrigin(0.5).setDepth(20000)
      this.tweens.add({ targets: label, y: p.y - 48, alpha: 0, duration: 1500, onComplete: () => label.destroy() })
    }
  }

  private syncFurniture(snap: Snapshot) {
    const hidden = snap.mode.kind === 'moving' ? snap.mode.id : null
    if (snap.est.furniture === this.drawnFor && hidden === this.drawnSelection) return
    this.drawnFor = snap.est.furniture
    this.drawnSelection = hidden
    this.furniture.forEach((g) => g.destroy())
    this.furniture.clear()
    for (const f of snap.est.furniture) {
      const g = this.add.graphics()
      drawFurniture(g, f.type, f.x, f.y, f.rot)
      const cells = cellsOf(f)
      g.setDepth(Math.max(...cells.map((c) => c.x + c.y)) * 10)
      g.setAlpha(f.id === hidden ? 0.25 : 1)
      this.furniture.set(f.id, g)
    }
  }

  /** A equipe fica atrás do balcão. Só desenho: não ocupa célula nem bloqueia caminho. */
  private syncStaff(snap: Snapshot) {
    if (snap.est.employees === this.drawnStaff && snap.est.furniture === this.drawnStaffFurniture) return
    this.drawnStaff = snap.est.employees
    this.drawnStaffFurniture = snap.est.furniture
    this.staffGfx.forEach((g) => g.destroy())
    const spots = staffSpots(snap.est)
    this.staffGfx = snap.est.employees.slice(0, spots.length).map((e, i) => {
      const g = this.add.graphics()
      drawPerson(g, e.id * 37, false, false, 0, true)
      const p = iso(spots[i]!.x + 0.5, spots[i]!.y + 0.5)
      return g.setPosition(p.x, p.y).setDepth((spots[i]!.x + spots[i]!.y) * 10 + 5)
    })
  }

  private syncActors(snap: Snapshot, time: number) {
    const alive = new Set<number>()
    for (const c of controller.live.customers) {
      alive.add(c.id)
      let a = this.actors.get(c.id)
      if (!a) {
        a = { body: this.add.graphics(), icon: this.add.text(0, 0, '', { fontSize: '22px' }).setOrigin(0.5) }
        this.actors.set(c.id, a)
      }
      const seated = c.phase === 'waiting' || c.phase === 'drinking'
      drawPerson(a.body, c.look, seated, !seated && snap.speed > 0, time)
      const p = iso(c.x + 0.5, c.y + 0.5)
      const depth = (c.x + c.y) * 10 + 5
      a.body.setPosition(p.x, p.y).setDepth(depth)
      a.icon.setText(iconFor(c)).setPosition(p.x, p.y - 88 + Math.sin(time / 300 + c.id) * 3).setDepth(15000)
    }
    for (const [id, a] of this.actors)
      if (!alive.has(id)) { a.body.destroy(); a.icon.destroy(); this.actors.delete(id) }
  }

  private drawEditing(snap: Snapshot) {
    const g = this.overlay
    g.clear()
    this.ghost.clear()
    const m = snap.mode
    const tint = (x: number, y: number, color: number) => {
      g.fillStyle(color, 0.45)
      g.fillPoints([iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)] as Phaser.Math.Vector2[], true)
    }
    if (m.kind === 'placing' || m.kind === 'moving') {
      g.lineStyle(1, 0xffffff, 0.35)
      for (let i = 0; i <= GRID; i++) {
        g.lineBetween(iso(i, 0).x, iso(i, 0).y, iso(i, GRID).x, iso(i, GRID).y)
        g.lineBetween(iso(0, i).x, iso(0, i).y, iso(GRID, i).x, iso(GRID, i).y)
      }
      const h = this.hover
      const ghost = h && h.x >= 0 && h.y >= 0 && h.x < GRID && h.y < GRID ? controller.ghost(h.x, h.y) : null
      if (ghost) {
        for (const c of cellsOf(ghost)) tint(c.x, c.y, ghost.valid ? 0x39b54a : 0xe03131)
        drawFurniture(this.ghost, ghost.type, ghost.x, ghost.y, ghost.rot)
      }
    } else if (m.kind === 'selected') {
      const f = snap.est.furniture.find((o) => o.id === m.id)
      if (f && findItem(f.type)) for (const c of cellsOf(f)) tint(c.x, c.y, 0xffd43b)
    }
  }
}

function iconFor(c: Customer): string {
  switch (c.phase) {
    case 'waiting': return c.timer < 10000 ? '😠' : '⏳'
    case 'drinking': return '☕'
    case 'leaving': return c.happy ? '😊' : '😞'
    default: return ''
  }
}
