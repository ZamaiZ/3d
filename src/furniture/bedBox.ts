import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { markShadows, rbox } from './parts'
import { HEADBOARD_D, HEADBOARD_NS } from './headboard'
import type { FurnitureDef } from './types'

// Base Cama Box Suede Preto (Kingstar), casal 138 × 188 cm, 37 cm de altura total (pés incluídos).
const W = 1.38
const D = 1.88
const BASE_H = 0.37
const FOOT = 0.08
const MATTRESS_H = 0.22

/** Base box com colchão, colcha e travesseiro por cima, como a cama atual. Cabeceira em -z local. */
function build(slots: Record<string, MaterialId>): THREE.Group {
  const cover = getMaterial(slots.cover ?? 'patchwork')
  const suede = getMaterial(slots.base ?? 'suedeBlack')
  const dark = getMaterial('blackMetal')
  const gold = new THREE.MeshStandardMaterial({ color: '#c79a4a', metalness: 0.85, roughness: 0.35 })
  const g = new THREE.Group()
  g.name = 'bedBox'

  // caixa de suede, tampo um pouco recuado com borda em relevo
  const bodyH = BASE_H - FOOT
  g.add(rbox(W, bodyH, D, 0.012, suede, 0, FOOT + bodyH / 2, 0, 'base'))
  g.add(rbox(W - 0.03, 0.012, D - 0.03, 0.004, getMaterial('blackPlastic'), 0, BASE_H - 0.004, 0, 'base-top'))
  // emendas verticais do tecido nas quinas
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(rbox(0.004, bodyH - 0.02, 0.004, 0.001, dark, sx * (W / 2 - 0.12), FOOT + bodyH / 2, sz * (D / 2) + sz * 0.0005))
  // pés cilíndricos pretos: quatro quinas e dois no meio de cada lado maior
  const feet: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [-1, 0],
    [1, 0],
  ]
  for (const [sx, sz] of feet) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, FOOT, 16), dark)
    f.position.set(sx * (W / 2 - 0.06), FOOT / 2, sz * (D / 2 - 0.06))
    g.add(f)
  }
  // cantoneiras de metal com plaquinha dourada nos 4 cantos de baixo
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g.add(rbox(0.07, 0.05, 0.07, 0.012, dark, sx * (W / 2 - 0.035), FOOT + 0.025, sz * (D / 2 - 0.035)))
      const tag = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.004, 16), gold)
      tag.rotation.x = Math.PI / 2
      tag.position.set(sx * (W / 2 - 0.035), FOOT + 0.025, sz * (D / 2 + 0.001))
      g.add(tag)
    }
  }

  // colchão por cima
  const y0 = BASE_H
  // Colchão Anjos Classic 138 × 188 × 22: lateral marrom com friso bege, topo branco matelassê
  const brown = new THREE.MeshStandardMaterial({ color: '#4a2d27', roughness: 0.95 })
  const cream = new THREE.MeshStandardMaterial({ color: '#e4d6bf', roughness: 0.9 })
  g.add(rbox(W - 0.02, MATTRESS_H, D - 0.02, 0.04, brown, 0, y0 + MATTRESS_H / 2, 0))
  g.add(rbox(W - 0.016, 0.03, D - 0.016, 0.012, cream, 0, y0 + MATTRESS_H * 0.45, 0))
  g.add(rbox(W - 0.03, 0.03, D - 0.03, 0.012, getMaterial('whiteLacquer'), 0, y0 + MATTRESS_H - 0.015, 0))
  g.add(rbox(W - 0.03, 0.06, D - 0.03, 0.025, cover, 0, y0 + MATTRESS_H - 0.01, 0))
  g.add(rbox(W + 0.01, 0.1, D - 0.08, 0.04, cover, 0, y0 + MATTRESS_H - 0.07, 0.02))
  const pillow = rbox(0.6, 0.13, 0.38, 0.05, getMaterial('blackPlastic'), -0.3, y0 + MATTRESS_H + 0.045, -D / 2 + 0.28)
  pillow.rotation.x = -0.06
  g.add(pillow)
  g.add(rbox(0.55, 0.05, 0.3, 0.02, new THREE.MeshStandardMaterial({ color: '#c9b3ad', roughness: 0.95 }), -0.25, y0 + MATTRESS_H + 0.012, -D / 2 + 0.2))

  markShadows(g)
  return g
}

export const bedBox: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'bedBox',
  label: 'Cama com base box (suede preto)',
  kind: 'main',
  footprint: { w: W, d: D },
  group: 'bed',
  inheritPlacement: true,
  defaultOn: false,
  solid: true,
  baseY: 0,
  // cabeceira encostada na cabeceira da cama e abajur sobre o criado-mudo da direita
  attachSlots: { headboard: [0, -(D / 2 + HEADBOARD_D / 2)], abajur: [HEADBOARD_NS.x, -(D / 2 + HEADBOARD_D / 2) + HEADBOARD_NS.z] },
  materialSlots: [
    { slot: 'cover', label: 'Colcha', allowed: ['patchwork', 'whiteLacquer', 'blackPlastic'], current: 'patchwork' },
    { slot: 'base', label: 'Base box', allowed: ['suedeBlack', 'blackPlastic', 'leatherBlack'], current: 'suedeBlack' },
  ],
  build,
}
