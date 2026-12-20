/** Gerador pseudoaleatório determinístico (mulberry32): mesma semente, mesma sequência, valores em [0,1). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Noise2D = (x: number, y: number) => number

/** Ruído de valor suave (0..1) numa grade 256×256 que se repete. */
export function valueNoise2D(seed: number): Noise2D {
  const r = makeRng(seed)
  const g = new Float32Array(256 * 256)
  for (let i = 0; i < g.length; i++) g[i] = r()
  const at = (x: number, y: number) => g[((y & 255) << 8) | (x & 255)]
  return (x, y) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const fx = x - xi
    const fy = y - yi
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx
    return a + (b - a) * sy
  }
}

/** Soma de oitavas de ruído, normalizada para ficar em [0,1]. */
export function fbm(n: Noise2D, x: number, y: number, octaves: number): number {
  let amp = 1
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * n(x * freq + i * 17.3, y * freq + i * 9.1)
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return sum / norm
}

/**
 * Ruído fractal que se repete a cada 1.0 em u e v (para texturas sem emenda).
 * `period` é a frequência base em ciclos por textura; cada oitava dobra a frequência.
 */
export function makeTileFbm(seed: number, period: number, octaves: number): (u: number, v: number) => number {
  const grids: Float32Array[] = []
  const periods: number[] = []
  for (let o = 0; o < octaves; o++) {
    const p = period * 2 ** o
    const r = makeRng(seed + o * 101)
    const g = new Float32Array(p * p)
    for (let i = 0; i < g.length; i++) g[i] = r()
    grids.push(g)
    periods.push(p)
  }
  return (u, v) => {
    let amp = 1
    let sum = 0
    let norm = 0
    for (let o = 0; o < octaves; o++) {
      const p = periods[o]
      const g = grids[o]
      const x = u * p
      const y = v * p
      const xi = Math.floor(x)
      const yi = Math.floor(y)
      const fx = x - xi
      const fy = y - yi
      const sx = fx * fx * (3 - 2 * fx)
      const sy = fy * fy * (3 - 2 * fy)
      const x0 = ((xi % p) + p) % p
      const y0 = ((yi % p) + p) % p
      const x1 = (x0 + 1) % p
      const y1 = (y0 + 1) % p
      const a = g[y0 * p + x0] + (g[y0 * p + x1] - g[y0 * p + x0]) * sx
      const b = g[y1 * p + x0] + (g[y1 * p + x1] - g[y1 * p + x0]) * sx
      sum += amp * (a + (b - a) * sy)
      norm += amp
      amp *= 0.5
    }
    return sum / norm
  }
}

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
