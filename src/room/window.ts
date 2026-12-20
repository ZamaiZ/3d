import * as THREE from 'three'
import { getMaterial } from '../materials/library'

/** Janela na parede da direita (x = 3,5). Medidas estimadas pelas fotos. */
export const WINDOW = { width: 1.2, height: 0.9, sill: 1.2, centerZ: 1.9 } as const

const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}

/**
 * Esquadria de alumínio com 4 folhas: veneziana, vidro, vidro, veneziana, grade de ferro e peitoril.
 * O grupo fica no centro da abertura; local +z aponta para dentro do quarto, x acompanha a parede.
 */
export function buildWindow(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'window'
  const alu = getMaterial('aluminum')
  const { width: W, height: H } = WINDOW
  const bar = 0.045
  const depth = 0.07
  // moldura externa
  g.add(box(W, bar, depth, alu, 0, H / 2 - bar / 2, -0.03))
  g.add(box(W, bar, depth, alu, 0, -H / 2 + bar / 2, -0.03))
  g.add(box(bar, H, depth, alu, -W / 2 + bar / 2, 0, -0.03))
  g.add(box(bar, H, depth, alu, W / 2 - bar / 2, 0, -0.03))
  // montantes entre as 4 folhas
  const inner = W - 2 * bar
  const paneW = inner / 4
  for (let i = 1; i < 4; i++) g.add(box(0.03, H - 2 * bar, depth * 0.9, alu, -inner / 2 + i * paneW, 0, -0.03))

  // folhas de veneziana nas pontas (primeira e quarta)
  const slatH = 0.072
  const slats = Math.floor((H - 2 * bar) / slatH)
  const slatMat = new THREE.MeshStandardMaterial({ color: '#c3c5c7', metalness: 0.7, roughness: 0.4 })
  for (const col of [0, 3]) {
    const cx = -inner / 2 + (col + 0.5) * paneW
    for (let s = 0; s < slats; s++) {
      const y = -H / 2 + bar + (s + 0.5) * slatH
      const slat = box(paneW - 0.03, 0.012, 0.075, slatMat, cx, y, -0.03)
      slat.rotation.x = -0.55
      g.add(slat)
    }
  }

  // vidros escuros (noite lá fora) e grade de ferro
  const glass = new THREE.MeshStandardMaterial({
    color: '#0a0e14',
    roughness: 0.06,
    metalness: 0,
    emissive: new THREE.Color('#1a1510'),
    emissiveIntensity: 0.6,
  })
  const iron = new THREE.MeshStandardMaterial({ color: '#d9dadc', roughness: 0.5, metalness: 0.3 })
  for (const col of [1, 2]) {
    const cx = -inner / 2 + (col + 0.5) * paneW
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(paneW - 0.03, H - 2 * bar), glass)
    pane.position.set(cx, 0, -0.025)
    pane.rotation.y = 0
    g.add(pane)
    for (let b = 0; b < 3; b++) g.add(box(0.012, H - 2 * bar, 0.012, iron, cx - paneW * 0.3 + b * paneW * 0.3, 0, 0.012))
    g.add(box(paneW - 0.03, 0.012, 0.012, iron, cx, -0.08, 0.012))
  }

  // peitoril
  g.add(box(W + 0.08, 0.03, 0.14, getMaterial('plaster'), 0, -H / 2 - 0.015, 0.02))
  return g
}
