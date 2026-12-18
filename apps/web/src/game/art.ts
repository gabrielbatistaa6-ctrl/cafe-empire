import type { Rotation } from '@cafe-empire/core'
import type Phaser from 'phaser'

export const TW = 64
export const TH = 32

export function iso(x: number, y: number, z = 0) {
  return { x: ((x - y) * TW) / 2, y: ((x + y) * TH) / 2 - z }
}

export function shade(color: number, k: number): number {
  const ch = (s: number) => {
    const v = (color >> s) & 255
    return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k) << s
  }
  return ch(16) | ch(8) | ch(0)
}

type G = Phaser.GameObjects.Graphics
const poly = (g: G, pts: { x: number; y: number }[], color: number, alpha = 1) => {
  g.fillStyle(color, alpha)
  g.fillPoints(pts as Phaser.Math.Vector2[], true)
}

/** Prisma isométrico: [x0,x1] × [y0,y1] em células, [z0,z1] em pixels de altura. */
export function box(g: G, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, color: number) {
  poly(g, [iso(x0, y1, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x0, y1, z1)], shade(color, -0.18))
  poly(g, [iso(x1, y0, z0), iso(x1, y1, z0), iso(x1, y1, z1), iso(x1, y0, z1)], shade(color, -0.34))
  poly(g, [iso(x0, y0, z1), iso(x1, y0, z1), iso(x1, y1, z1), iso(x0, y1, z1)], shade(color, 0.12))
}

function disc(g: G, x: number, y: number, z: number, r: number, color: number, alpha = 1) {
  const p = iso(x, y, z)
  g.fillStyle(color, alpha)
  g.fillEllipse(p.x, p.y, r * TW * 1.41, r * TH * 1.41)
}

type Part = [number, number, number, number, number, number, number]

/** Desenha caixas definidas numa célula 1×1, giradas em passos de 90°, de trás para frente. */
function parts(g: G, x: number, y: number, rot: Rotation, list: Part[]) {
  const turned = list.map(([a, b, c, d, z0, z1, color]) => {
    let r: [number, number, number, number] = [a, b, c, d]
    for (let i = 0; i < rot; i++) r = [1 - r[3], r[0], 1 - r[1], r[2]]
    return { r, z0, z1, color }
  })
  turned.sort((p, q) => {
    const overlap = p.r[0] < q.r[2] && q.r[0] < p.r[2] && p.r[1] < q.r[3] && q.r[1] < p.r[3]
    return overlap ? p.z0 - q.z0 : p.r[0] + p.r[1] + p.r[2] + p.r[3] - (q.r[0] + q.r[1] + q.r[2] + q.r[3])
  })
  for (const { r, z0, z1, color } of turned) box(g, x + r[0], y + r[1], x + r[2], y + r[3], z0, z1, color)
}

export function drawFurniture(g: G, type: string, x: number, y: number, rot: Rotation) {
  const cx = x + 0.5, cy = y + 0.5
  switch (type) {
    case 'table': {
      disc(g, cx, cy, 0, 0.36, 0x000000, 0.18)
      disc(g, cx, cy, 1, 0.2, 0x3b2418)
      box(g, cx - 0.06, cy - 0.06, cx + 0.06, cy + 0.06, 2, 24, 0x4a2e1e)
      disc(g, cx, cy, 24, 0.47, 0x8a5a37)
      disc(g, cx, cy, 28, 0.47, 0xd9a26c)
      disc(g, cx, cy, 28, 0.36, 0xe5b37e)
      break
    }
    case 'table-long': {
      const w = rot % 2 ? 1 : 2, h = rot % 2 ? 2 : 1
      poly(g, [iso(x + 0.05, y + 0.05), iso(x + w, y + 0.05), iso(x + w, y + h), iso(x + 0.05, y + h)], 0x000000, 0.15)
      for (const [lx, ly] of [[0.12, 0.12], [w - 0.22, 0.12], [0.12, h - 0.22], [w - 0.22, h - 0.22]] as const)
        box(g, x + lx, y + ly, x + lx + 0.1, y + ly + 0.1, 0, 24, 0x4a2e1e)
      box(g, x + 0.04, y + 0.04, x + w - 0.04, y + h - 0.04, 24, 29, 0xd9a26c)
      break
    }
    case 'chair': {
      disc(g, cx, cy, 0, 0.3, 0x000000, 0.15)
      const leg = 0x4a2e1e, wood = 0xb8743f
      parts(g, x, y, rot, [
        [0.24, 0.24, 0.32, 0.32, 0, 14, leg], [0.68, 0.24, 0.76, 0.32, 0, 14, leg],
        [0.24, 0.68, 0.32, 0.76, 0, 14, leg], [0.68, 0.68, 0.76, 0.76, 0, 14, leg],
        [0.22, 0.22, 0.78, 0.78, 14, 18, wood], [0.22, 0.2, 0.78, 0.3, 18, 40, wood],
      ])
      break
    }
    case 'armchair': {
      disc(g, cx, cy, 0, 0.42, 0x000000, 0.15)
      const c = 0x4f7d6b
      parts(g, x, y, rot, [
        [0.14, 0.14, 0.86, 0.86, 2, 17, c], [0.14, 0.08, 0.86, 0.28, 17, 42, c],
        [0.06, 0.14, 0.22, 0.86, 17, 28, c], [0.78, 0.14, 0.94, 0.86, 17, 28, c],
      ])
      break
    }
    case 'counter': {
      parts(g, x, y, rot, [
        [0.04, 0.1, 0.96, 0.9, 0, 32, 0x7b4a2b], [0, 0.04, 1, 0.96, 32, 37, 0xf0dfc4],
      ])
      break
    }
    case 'espresso': {
      parts(g, x, y, rot, [
        [0.04, 0.1, 0.96, 0.9, 0, 32, 0x7b4a2b], [0, 0.04, 1, 0.96, 32, 37, 0xf0dfc4],
        [0.16, 0.16, 0.84, 0.5, 37, 66, 0xc8453c], [0.16, 0.5, 0.84, 0.74, 37, 41, 0x9aa1a8],
        [0.16, 0.5, 0.84, 0.7, 56, 66, 0xc8453c],
        [0.3, 0.55, 0.42, 0.67, 41, 49, 0xfdf8ee], [0.58, 0.55, 0.7, 0.67, 41, 49, 0xfdf8ee],
      ])
      break
    }
    case 'display': {
      parts(g, x, y, rot, [
        [0.04, 0.1, 0.96, 0.9, 0, 30, 0x7b4a2b], [0, 0.04, 1, 0.96, 30, 35, 0xf0dfc4],
        [0.14, 0.2, 0.4, 0.5, 35, 46, 0xe8a3b5], [0.54, 0.2, 0.84, 0.5, 35, 48, 0xb9743f],
        [0.3, 0.58, 0.58, 0.84, 35, 44, 0xf3e1a0], [0.7, 0.62, 0.9, 0.86, 35, 42, 0xc8453c],
      ])
      break
    }
    case 'plant': {
      disc(g, cx, cy, 0, 0.32, 0x000000, 0.18)
      box(g, cx - 0.19, cy - 0.19, cx + 0.19, cy + 0.19, 0, 20, 0xc96f4a)
      const p = iso(cx, cy, 20)
      const leaves = [[-13, -12, 14, 0x3f7a43], [13, -15, 15, 0x4d9150], [0, -32, 17, 0x5aa65b], [-6, -48, 12, 0x6cba68], [9, -38, 12, 0x3f7a43]] as const
      for (const [dx, dy, r, c] of leaves) { g.fillStyle(c); g.fillCircle(p.x + dx, p.y + dy, r) }
      break
    }
    case 'lamp': {
      disc(g, cx, cy, 0, 0.55, 0xffd27a, 0.16)
      disc(g, cx, cy, 2, 0.17, 0x2f2a28)
      box(g, cx - 0.035, cy - 0.035, cx + 0.035, cy + 0.035, 2, 72, 0x3b3432)
      const p = iso(cx, cy, 72)
      g.fillStyle(0xffe2a1, 0.22); g.fillCircle(p.x, p.y, 34)
      g.fillStyle(0xf2b84b); g.fillPoints([{ x: p.x - 11, y: p.y - 18 }, { x: p.x + 11, y: p.y - 18 }, { x: p.x + 21, y: p.y + 4 }, { x: p.x - 21, y: p.y + 4 }] as Phaser.Math.Vector2[], true)
      g.fillStyle(0xfff3c4); g.fillEllipse(p.x, p.y + 4, 42, 10)
      break
    }
    case 'shelf': {
      const wood = 0x8a5a37
      const list: Part[] = [[0.04, 0.08, 0.96, 0.52, 0, 78, wood]]
      const books = [0xc8453c, 0xf2b84b, 0x4f7d6b, 0x3d5a80, 0xe9dcc3]
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 5; i++)
          list.push([0.11 + i * 0.165, 0.52, 0.24 + i * 0.165, 0.6, 9 + row * 24, 25 + row * 24, books[(i + row) % 5]!])
      parts(g, x, y, rot, list)
      break
    }
  }
}

const SHIRTS = [0xe4572e, 0x3d5a80, 0x76b041, 0xf2b84b, 0x9b5de5, 0x2a9d8f, 0xd1495b]
const SKINS = [0xf5cba7, 0xe0a87e, 0xc68642, 0x8d5524]
const HAIRS = [0x2b1b12, 0x5a3825, 0xb07d3c, 0x1b1b1f, 0xa33b20]

export function drawPerson(g: G, look: number, seated: boolean, walking: boolean, time: number, staff = false) {
  const shirt = SHIRTS[look % SHIRTS.length]!, skin = SKINS[(look >> 3) % SKINS.length]!, hair = HAIRS[(look >> 5) % HAIRS.length]!
  const swing = walking ? Math.sin(time / 90 + look) : 0
  const lift = seated ? 17 : 12 + Math.abs(swing) * 2
  g.clear()
  if (!seated) {
    g.fillStyle(0x000000, 0.2); g.fillEllipse(0, 0, 30, 13)
    g.fillStyle(0x34302f)
    g.fillRoundedRect(-8, -15 + Math.max(0, swing) * -4, 6, 15, 3)
    g.fillRoundedRect(2, -15 + Math.min(0, swing) * 4, 6, 15, 3)
  }
  g.fillStyle(staff ? 0x4a3a33 : shirt); g.fillRoundedRect(-12, -lift - 25, 24, 28, 10)
  if (staff) { g.fillStyle(0xfdf8ee); g.fillRoundedRect(-9, -lift - 16, 18, 19, 6) }
  g.fillStyle(skin)
  g.fillCircle(-13, -lift - 9 + swing * 3, 4.5); g.fillCircle(13, -lift - 9 - swing * 3, 4.5)
  g.fillCircle(0, -lift - 36, 15)
  g.fillStyle(hair)
  g.slice(0, -lift - 38, 16, Math.PI, 0, false); g.fillPath()
  g.fillStyle(0x221a17); g.fillCircle(-5, -lift - 33, 2); g.fillCircle(5, -lift - 33, 2)
  g.fillStyle(0xe58f8f, 0.6); g.fillCircle(-9, -lift - 28, 2.5); g.fillCircle(9, -lift - 28, 2.5)
}
