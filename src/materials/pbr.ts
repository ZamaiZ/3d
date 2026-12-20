import * as THREE from 'three'
import { clamp01 } from './noise'

/** Mapa de altura → mapa de normais (RGBA codificado). As bordas dão a volta, então a textura repete sem emenda. */
export function heightToNormal(h: Float32Array, w: number, hgt: number, strength: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * hgt * 4)
  const at = (x: number, y: number) => h[((y + hgt) % hgt) * w + ((x + w) % w)]
  for (let y = 0; y < hgt; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * strength
      const len = Math.hypot(dx, dy, 1)
      const i = (y * w + x) * 4
      out[i] = (-dx / len) * 127.5 + 127.5
      out[i + 1] = (dy / len) * 127.5 + 127.5
      out[i + 2] = (1 / len) * 127.5 + 127.5
      out[i + 3] = 255
    }
  }
  return out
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

function canvasOf(size: number, data: Uint8ClampedArray): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  ctx.putImageData(new ImageData(data as unknown as Uint8ClampedArray<ArrayBuffer>, size, size), 0, 0)
  return c
}

function texture(c: HTMLCanvasElement, repeat: [number, number], srgb: boolean): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat[0], repeat[1])
  t.anisotropy = 8
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  return t
}

/** "Assa" as quatro texturas de um material PBR a partir de funções (u,v) em [0,1]. */
export function bakePbr(spec: PbrSpec): PbrSet {
  const n = spec.size
  const h = new Float32Array(n * n)
  const col = new Uint8ClampedArray(n * n * 4)
  const rough = new Uint8ClampedArray(n * n * 4)
  const ao = new Uint8ClampedArray(n * n * 4)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n
      const v = y / n
      const i = (y * n + x) * 4
      const s = spec.sample(u, v)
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
  }
  const normal = heightToNormal(h, n, n, spec.normalStrength)
  return {
    map: texture(canvasOf(n, col), spec.repeat, true),
    normalMap: texture(canvasOf(n, normal), spec.repeat, false),
    roughnessMap: texture(canvasOf(n, rough), spec.repeat, false),
    aoMap: texture(canvasOf(n, ao), spec.repeat, false),
  }
}
