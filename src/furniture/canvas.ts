import * as THREE from 'three'

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void

const cache = new Map<string, THREE.CanvasTexture>()

/** Textura desenhada em canvas, guardada por chave: refazer o móvel (troca de material) não gera textura nova. */
export function canvasTex(key: string, w: number, h: number, draw: Draw, srgb = true): THREE.CanvasTexture {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = 8
  cache.set(key, t)
  return t
}

export function roundRectPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** Papel de parede escuro e neutro para as telas (sem marca de terceiros). */
export function wallpaper(g: CanvasRenderingContext2D, w: number, h: number, a: string, b: string, glow: string) {
  const grad = g.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, a)
  grad.addColorStop(1, b)
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const r = g.createRadialGradient(w * 0.62, h * 0.55, 0, w * 0.62, h * 0.55, w * 0.45)
  r.addColorStop(0, glow)
  r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
  g.strokeStyle = 'rgba(255,255,255,0.05)'
  g.lineWidth = Math.max(1, w / 500)
  for (let i = 0; i < 6; i++) {
    g.beginPath()
    g.ellipse(w * 0.62, h * 0.55, w * (0.1 + i * 0.07), h * (0.12 + i * 0.07), -0.4, 0, Math.PI * 2)
    g.stroke()
  }
}
