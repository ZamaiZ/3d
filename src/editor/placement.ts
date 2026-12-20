import { roomBounds } from '../room/buildRoom'

export type Footprint = { w: number; d: number }
/** Centro do móvel no piso e rotação em Y (radianos, múltiplos de 15°). */
export type Placement = { x: number; z: number; rotY: number }
export type Placed = { id: string; footprint: Footprint; placement: Placement }

const STEP = Math.PI / 12

/** Meia-largura (x) e meia-profundidade (z) da caixa alinhada aos eixos que envolve a pegada girada. */
export function rotatedExtents(fp: Footprint, rotY: number): { hw: number; hd: number } {
  const c = Math.abs(Math.cos(rotY))
  const s = Math.abs(Math.sin(rotY))
  return { hw: (c * fp.w + s * fp.d) / 2, hd: (s * fp.w + c * fp.d) / 2 }
}

export function clampToRoom(p: Placement, fp: Footprint): Placement {
  const b = roomBounds()
  const { hw, hd } = rotatedExtents(fp, p.rotY)
  return {
    x: Math.min(Math.max(p.x, b.minX + hw), b.maxX - hw),
    z: Math.min(Math.max(p.z, b.minZ + hd), b.maxZ - hd),
    rotY: p.rotY,
  }
}

const EPS = 1e-6

/** Duas caixas só encostadas (borda com borda) não contam como sobreposição. */
export function overlaps(a: Placed, b: Placed): boolean {
  const ea = rotatedExtents(a.footprint, a.placement.rotY)
  const eb = rotatedExtents(b.footprint, b.placement.rotY)
  return (
    Math.abs(a.placement.x - b.placement.x) < ea.hw + eb.hw - EPS &&
    Math.abs(a.placement.z - b.placement.z) < ea.hd + eb.hd - EPS
  )
}

/**
 * Posição válida mais próxima do destino: dentro do cômodo e sem sobrepor os outros móveis.
 * Tenta o destino, depois cada eixo separado (deslizar na parede ou no vizinho) e por fim mantém a posição atual.
 */
export function resolvePlacement(desired: Placement, self: Placed, others: Placed[]): Placement {
  const fp = self.footprint
  const ok = (p: Placement) => others.every((o) => o.id === self.id || !overlaps({ ...self, placement: p }, o))
  const target = clampToRoom(desired, fp)
  if (ok(target)) return target
  const cur = self.placement
  const slideX = clampToRoom({ x: target.x, z: cur.z, rotY: target.rotY }, fp)
  if (ok(slideX)) return slideX
  const slideZ = clampToRoom({ x: cur.x, z: target.z, rotY: target.rotY }, fp)
  if (ok(slideZ)) return slideZ
  const stay = clampToRoom({ ...cur, rotY: cur.rotY }, fp)
  return ok(stay) ? stay : cur
}

export const snap = (v: number, step: number) => Math.round(v / step) * step

/** Gira 15° para um lado; o resultado fica sempre em [0, 2π). */
export function stepRotation(rotY: number, dir: 1 | -1): number {
  const full = Math.PI * 2
  return (((rotY + dir * STEP) % full) + full) % full
}
