/** Estado de posição de um móvel: é o que o desfazer/refazer guarda (material fica de fora). */
export type ItemSnap = { x: number; z: number; y: number; rotY: number; on: boolean }
export type Snapshot = Record<string, ItemSnap>
export type Command = { label: string; before: Snapshot; after: Snapshot }

const EPS = 1e-6
const sameSnap = (a: ItemSnap, b: ItemSnap) =>
  a.on === b.on && Math.abs(a.x - b.x) < EPS && Math.abs(a.z - b.z) < EPS && Math.abs(a.y - b.y) < EPS && Math.abs(a.rotY - b.rotY) < EPS

/** Fica só com o que mudou entre antes e depois; vazio = nada a registrar. */
export function diffSnapshots(before: Snapshot, after: Snapshot): { before: Snapshot; after: Snapshot } | null {
  const b: Snapshot = {}
  const a: Snapshot = {}
  for (const id of Object.keys(after)) {
    if (before[id] && !sameSnap(before[id], after[id])) {
      b[id] = before[id]
      a[id] = after[id]
    }
  }
  return Object.keys(a).length ? { before: b, after: a } : null
}

export type History = {
  push(cmd: Command): void
  undo(): Command | null
  redo(): Command | null
  canUndo(): boolean
  canRedo(): boolean
  clear(): void
}

export function createHistory(limit = 200): History {
  const past: Command[] = []
  const future: Command[] = []
  return {
    push(cmd) {
      past.push(cmd)
      if (past.length > limit) past.shift()
      future.length = 0
    },
    undo() {
      const c = past.pop()
      if (!c) return null
      future.push(c)
      return c
    },
    redo() {
      const c = future.pop()
      if (!c) return null
      past.push(c)
      return c
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    clear() {
      past.length = 0
      future.length = 0
    },
  }
}
