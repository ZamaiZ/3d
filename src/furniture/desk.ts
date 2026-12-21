import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { handle, rbox } from './parts'
import { SETUP_SLOTS } from './setupSlots'
import type { FurnitureDef } from './types'

const W = 1.9
const D = 0.7
const TOP = 0.75

/** Frente em +z local; gavetas à esquerda (-x), cavalete à direita (+x). */
function build(slots: Record<string, MaterialId>): THREE.Group {
  const mat = getMaterial(slots.body ?? 'honeyWood')
  const g = new THREE.Group()
  g.name = 'desk'
  g.add(rbox(W, 0.04, D, 0.012, mat, 0, TOP - 0.02, 0))
  // gaveteiro (3 gavetas) à esquerda
  const pw = 0.44
  const px = -W / 2 + pw / 2 + 0.02
  g.add(rbox(pw, TOP - 0.05, D - 0.06, 0.01, mat, px, (TOP - 0.04) / 2 - 0.0, -0.01))
  const dh = (TOP - 0.13) / 3
  for (let i = 0; i < 3; i++) {
    const y = TOP - 0.08 - dh * (i + 0.5)
    const dr = new THREE.Group()
    dr.name = `drawer-${i}`
    dr.position.set(px, y, D / 2 - 0.03)
    dr.add(rbox(pw - 0.02, dh - 0.015, 0.025, 0.006, mat))
    dr.add(rbox(0.09, 0.05, 0.014, 0.02, new THREE.MeshStandardMaterial({ color: '#8a4f22', roughness: 0.45 }), 0, 0.01, 0.016))
    g.add(dr)
  }
  // lado direito: duas pernas e travessa
  const legX = W / 2 - 0.05
  for (const z of [-D / 2 + 0.07, D / 2 - 0.07]) g.add(rbox(0.06, TOP - 0.04, 0.06, 0.008, mat, legX, (TOP - 0.04) / 2, z))
  g.add(rbox(0.04, 0.1, D - 0.1, 0.008, mat, legX, TOP - 0.1, 0))
  g.add(rbox(0.04, 0.05, D - 0.1, 0.006, mat, legX, 0.12, 0))
  // painel de fundo
  g.add(rbox(W - pw - 0.1, 0.22, 0.015, 0.005, mat, (pw + 0.04) / 2 - 0.0, TOP - 0.15, -D / 2 + 0.03))
  void handle
  return g
}

export const desk: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'desk',
  label: 'Escrivaninha (madeira)',
  group: 'desk',
  inheritPlacement: true,
  surfaceY: TOP,
  attachSlots: SETUP_SLOTS,
  kind: 'main',
  footprint: { w: W, d: D },
  defaultOn: true,
  solid: true,
  baseY: 0,
  materialSlots: [{ slot: 'body', label: 'Madeira', allowed: ['honeyWood', 'pine', 'whiteLacquer'], current: 'honeyWood' }],
  build,
}
