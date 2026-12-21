import * as THREE from 'three'
import { clamp01 } from './noise'

/** Mapa de altura → mapa de normais, linhas [y0, y1). As bordas dão a volta, então a textura repete sem emenda. */
export function heightToNormalRows(h: Float32Array, w: number, hgt: number, strength: number, out: Uint8ClampedArray, y0: number, y1: number) {
  for (let y = y0; y < y1; y++) {
    const rowU = ((y - 1 + hgt) % hgt) * w
    const rowC = y * w
    const rowD = ((y + 1) % hgt) * w
    for (let x = 0; x < w; x++) {
      const xl = x === 0 ? w - 1 : x - 1
      const xr = x === w - 1 ? 0 : x + 1
      const dx = (h[rowC + xr] - h[rowC + xl]) * 0.5 * strength
      const dy = (h[rowD + x] - h[rowU + x]) * 0.5 * strength
      const len = Math.sqrt(dx * dx + dy * dy + 1)
      const i = (y * w + x) * 4
      out[i] = (-dx / len) * 127.5 + 127.5
      out[i + 1] = (dy / len) * 127.5 + 127.5
      out[i + 2] = (1 / len) * 127.5 + 127.5
      out[i + 3] = 255
    }
  }
}

export type PbrSpec = {
  size: number
  /** Uma amostra do material em (u,v) ∈ [0,1): cor sRGB 0..1, altura 0..1, roughness 0..1 e AO opcional. */
  sample: (u: number, v: number) => { albedo: [number, number, number]; height: number; roughness: number; ao?: number }
  normalStrength: number
  repeat: [number, number]
}

export type PbrSet = {
  map: THREE.CanvasTexture
  normalMap: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  aoMap: THREE.CanvasTexture
}

function texture(c: HTMLCanvasElement, repeat: [number, number], srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat[0], repeat[1])
  t.anisotropy = 8
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  return t
}

function blankCanvas(size: number, fill: string): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = fill
  g.fillRect(0, 0, size, size)
  return c
}

// ---- fila de assadura: cada textura é calculada em fatias de poucos ms entre quadros, sem travar a tela ----
type Job = { step(budgetEnd: number): boolean }
const queue: Job[] = []
let total = 0
let running = false
const listeners = new Set<(pending: number, total: number) => void>()
let sliceMs = 7
/** Fatia de CPU por passo da fila: pequena durante o uso (sem engasgar), grande na tela de carregamento. */
export const setBakeSlice = (ms: number) => {
  sliceMs = ms
}

/** Quantas texturas ainda estão sendo assadas (para a tela de carregamento). */
export const bakeStatus = () => ({ pending: queue.length, total })
export const onBakeProgress = (cb: (pending: number, total: number) => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

function pump() {
  if (running) return
  running = true
  const tick = () => {
    const end = performance.now() + sliceMs
    while (queue.length && performance.now() < end) {
      if (queue[0].step(end)) queue.shift()
    }
    listeners.forEach((cb) => cb(queue.length, total))
    if (queue.length) setTimeout(tick, 0)
    else {
      running = false
      total = 0
    }
  }
  setTimeout(tick, 0)
}

/**
 * "Assa" as quatro texturas de um material PBR a partir de funções (u,v) em [0,1].
 * Devolve já as texturas (cinza neutro) e as preenche em segundo plano; quando terminam, sobem para a GPU.
 */
export function bakePbr(spec: PbrSpec): PbrSet {
  const n = spec.size
  const cMap = blankCanvas(n, '#7a7a7a')
  const cNormal = blankCanvas(n, '#8080ff')
  const cRough = blankCanvas(n, '#ffffff')
  const cAo = blankCanvas(n, '#ffffff')
  const set: PbrSet = {
    map: texture(cMap, spec.repeat, true),
    normalMap: texture(cNormal, spec.repeat, false),
    roughnessMap: texture(cRough, spec.repeat, false),
    aoMap: texture(cAo, spec.repeat, false),
  }
  const h = new Float32Array(n * n)
  const col = new Uint8ClampedArray(n * n * 4)
  const rough = new Uint8ClampedArray(n * n * 4)
  const ao = new Uint8ClampedArray(n * n * 4)
  let normal: Uint8ClampedArray | null = null
  let y = 0
  let ny = 0
  let stage = 0
  const job: Job = {
    step(end) {
      if (stage === 0) {
        while (y < n) {
          for (let x = 0; x < n; x++) {
            const i = (y * n + x) * 4
            const s = spec.sample(x / n, y / n)
            const hv = s.height
            h[y * n + x] = hv
            const [r, g, b] = s.albedo
            col[i] = clamp01(r) * 255
            col[i + 1] = clamp01(g) * 255
            col[i + 2] = clamp01(b) * 255
            col[i + 3] = 255
            const rv = clamp01(s.roughness) * 255
            rough[i] = rough[i + 1] = rough[i + 2] = rv
            rough[i + 3] = 255
            const av = clamp01(s.ao ?? 0.7 + 0.3 * hv) * 255
            ao[i] = ao[i + 1] = ao[i + 2] = av
            ao[i + 3] = 255
          }
          y++
          if (performance.now() >= end) return false
        }
        normal = new Uint8ClampedArray(n * n * 4)
        stage = 1
      }
      if (stage === 1) {
        while (ny < n) {
          heightToNormalRows(h, n, n, spec.normalStrength, normal!, ny, ny + 1)
          ny++
          if (performance.now() >= end) return false
        }
        stage = 2
      }
      for (const [c, data] of [[cMap, col], [cNormal, normal!], [cRough, rough], [cAo, ao]] as const) {
        c.getContext('2d')!.putImageData(new ImageData(data as unknown as Uint8ClampedArray<ArrayBuffer>, n, n), 0, 0)
      }
      for (const t of Object.values(set)) t.needsUpdate = true
      return true
    },
  }
  queue.push(job)
  total++
  pump()
  return set
}
