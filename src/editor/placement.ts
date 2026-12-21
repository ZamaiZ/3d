import { roomBounds } from '../room/buildRoom'

export type Footprint = { w: number; d: number }
/** Centro do móvel no piso e rotação em Y (radianos, múltiplos de 15°). */
export type Placement = { x: number; z: number; rotY: number }
/** `y0`/`y1`: faixa de altura que o móvel ocupa (m); sem ela, vale do piso ao teto. */
export type Placed = { id: string; footprint: Footprint; placement: Placement; y0?: number; y1?: number }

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

/**
 * Duas caixas só encostadas (borda com borda) não contam como sobreposição.
 * Usa a pegada girada de verdade (teorema dos eixos separadores) e a faixa de altura de cada móvel.
 */
export function overlaps(a: Placed, b: Placed): boolean {
  if (a.y0 !== undefined && a.y1 !== undefined && b.y0 !== undefined && b.y1 !== undefined) {
    if (a.y1 <= b.y0 + EPS || b.y1 <= a.y0 + EPS) return false
  }
  // eixos locais de cada caixa no plano do piso: x local = (cos, −sin), z local = (sin, cos)
  const axes = (p: Placement) => [
    [Math.cos(p.rotY), -Math.sin(p.rotY)],
    [Math.sin(p.rotY), Math.cos(p.rotY)],
  ]
  const A = axes(a.placement)
  const B = axes(b.placement)
  const ha = [a.footprint.w / 2, a.footprint.d / 2]
  const hb = [b.footprint.w / 2, b.footprint.d / 2]
  const dx = b.placement.x - a.placement.x
  const dz = b.placement.z - a.placement.z
  for (const ax of [...A, ...B]) {
    const ra = ha[0] * Math.abs(A[0][0] * ax[0] + A[0][1] * ax[1]) + ha[1] * Math.abs(A[1][0] * ax[0] + A[1][1] * ax[1])
    const rb = hb[0] * Math.abs(B[0][0] * ax[0] + B[0][1] * ax[1]) + hb[1] * Math.abs(B[1][0] * ax[0] + B[1][1] * ax[1])
    if (Math.abs(dx * ax[0] + dz * ax[1]) >= ra + rb - EPS) return false // eixo separador: não se sobrepõem
  }
  return true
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

/**
 * Quando o destino está bloqueado, chega o mais perto possível dele andando em linha reta a partir da posição atual
 * (o móvel "encosta" no obstáculo em vez de ficar parado).
 */
export function approach(desired: Placement, self: Placed, others: Placed[]): Placement {
  const cur = self.placement
  const ok = (p: Placement) => {
    const c = clampToRoom(p, self.footprint)
    return Math.abs(c.x - p.x) < EPS && Math.abs(c.z - p.z) < EPS && others.every((o) => o.id === self.id || !overlaps({ ...self, placement: p }, o))
  }
  const at = (t: number): Placement => ({ x: cur.x + (desired.x - cur.x) * t, z: cur.z + (desired.z - cur.z) * t, rotY: desired.rotY })
  if (!ok(at(0))) return cur
  let lo = 0
  let hi = 1
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2
    if (ok(at(mid))) lo = mid
    else hi = mid
  }
  return at(lo)
}

/** Menor deslocamento (com sinal) que leva alguma das bordas [lo, hi] até um dos alvos, se estiver a menos de `thr`. */
function pull(lo: number, hi: number, targets: number[], thr: number): number | null {
  let best: number | null = null
  for (const t of targets) {
    for (const d of [t - lo, t - hi]) {
      if (Math.abs(d) <= thr && (best === null || Math.abs(d) < Math.abs(best))) best = d
    }
  }
  return best
}

/** Ímã: encosta a caixa nas paredes e nas bordas dos vizinhos quando passa a menos de `thr` metros delas. */
export function magnet(p: Placement, fp: Footprint, others: Placed[], thr = 0.04): Placement {
  const b = roomBounds()
  const { hw, hd } = rotatedExtents(fp, p.rotY)
  const xs = [b.minX, b.maxX]
  const zs = [b.minZ, b.maxZ]
  for (const o of others) {
    const e = rotatedExtents(o.footprint, o.placement.rotY)
    xs.push(o.placement.x - e.hw, o.placement.x + e.hw)
    zs.push(o.placement.z - e.hd, o.placement.z + e.hd)
  }
  const dx = pull(p.x - hw, p.x + hw, xs, thr)
  const dz = pull(p.z - hd, p.z + hd, zs, thr)
  return { x: p.x + (dx ?? 0), z: p.z + (dz ?? 0), rotY: p.rotY }
}

/** Distâncias (m) das bordas da caixa até as quatro paredes. */
export function wallGaps(p: Placement, fp: Footprint): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const b = roomBounds()
  const { hw, hd } = rotatedExtents(fp, p.rotY)
  return { minX: p.x - hw - b.minX, maxX: b.maxX - (p.x + hw), minZ: p.z - hd - b.minZ, maxZ: b.maxZ - (p.z + hd) }
}

/** Parede mais próxima e a rotação que põe a frente (+z local) para dentro do cômodo, com as costas nela. */
export function nearestWall(p: Placement): { wall: 'minX' | 'maxX' | 'minZ' | 'maxZ'; rotY: number } {
  const b = roomBounds()
  const c: [number, 'minX' | 'maxX' | 'minZ' | 'maxZ', number][] = [
    [p.x - b.minX, 'minX', Math.PI / 2],
    [b.maxX - p.x, 'maxX', (3 * Math.PI) / 2],
    [p.z - b.minZ, 'minZ', 0],
    [b.maxZ - p.z, 'maxZ', Math.PI],
  ]
  c.sort((a, d) => a[0] - d[0])
  return { wall: c[0][1], rotY: c[0][2] }
}

export const snap =(v: number, step: number) => Math.round(v / step) * step

/** Gira 15° para um lado; o resultado fica sempre em [0, 2π). */
export function stepRotation(rotY: number, dir: 1 | -1): number {
  const full = Math.PI * 2
  return (((rotY + dir * STEP) % full) + full) % full
}
