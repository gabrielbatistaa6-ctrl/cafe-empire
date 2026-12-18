import { cellsOf } from './commands'
import { GRID, type Furniture } from './state'

export interface Cell { x: number; y: number }

export function blockedCells(furniture: readonly Furniture[]): Set<number> {
  const out = new Set<number>()
  for (const f of furniture) for (const c of cellsOf(f)) out.add(c.y * GRID + c.x)
  return out
}

/** Busca em largura, 4 direções. O destino pode estar bloqueado (ex.: uma cadeira). Retorna as células após `from`. */
export function findPath(blocked: ReadonlySet<number>, from: Cell, to: Cell): Cell[] | null {
  const start = from.y * GRID + from.x
  const goal = to.y * GRID + to.x
  if (start === goal) return []
  const prev = new Map<number, number>([[start, -1]])
  const queue = [start]
  for (const cur of queue) {
    const x = cur % GRID
    const y = (cur - x) / GRID
    for (const [nx, ny] of [[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]] as const) {
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue
      const n = ny * GRID + nx
      if (prev.has(n) || (blocked.has(n) && n !== goal)) continue
      prev.set(n, cur)
      if (n === goal) {
        const path: Cell[] = []
        for (let p = n; p !== start; p = prev.get(p)!) path.push({ x: p % GRID, y: Math.floor(p / GRID) })
        return path.reverse()
      }
      queue.push(n)
    }
  }
  return null
}
