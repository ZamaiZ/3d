import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { rbox } from './parts'
import { HEADBOARD_D, HEADBOARD_NS } from './headboard'
import type { FurnitureDef } from './types'

const W = 1.38 // colchão de casal padrão
const D = 1.88
const H = 0.2

/** Colchão de casal no chão, colcha patchwork e travesseiro preto. Cabeceira em -z local. */
function build(slots: Record<string, MaterialId>): THREE.Group {
  const cover = getMaterial(slots.cover ?? 'patchwork')
  const g = new THREE.Group()
  g.name = 'bed'
  g.add(rbox(W, H, D, 0.05, getMaterial('whiteLacquer'), 0, H / 2, 0))
  const top = rbox(W - 0.01, 0.06, D - 0.01, 0.025, cover, 0, H - 0.01, 0)
  g.add(top)
  // dobra da colcha pendurada nas laterais
  g.add(rbox(W + 0.03, 0.1, D - 0.06, 0.04, cover, 0, H - 0.07, 0.02))
  const pillow = rbox(0.6, 0.13, 0.38, 0.05, getMaterial('blackPlastic'), -0.3, H + 0.045, -D / 2 + 0.28)
  pillow.rotation.x = -0.06
  g.add(pillow)
  g.add(rbox(0.55, 0.05, 0.3, 0.02, new THREE.MeshStandardMaterial({ color: '#c9b3ad', roughness: 0.95 }), -0.25, H + 0.012, -D / 2 + 0.2))
  return g
}

export const bed: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'bed',
  label: 'Cama',
  kind: 'main',
  footprint: { w: W, d: D },
  group: 'bed',
  inheritPlacement: true,
  defaultOn: true,
  solid: true,
  baseY: 0,
  // cabeceira encostada na cabeceira da cama e abajur sobre o criado-mudo da direita
  attachSlots: { headboard: [0, -(D / 2 + HEADBOARD_D / 2)], abajur: [HEADBOARD_NS.x, -(D / 2 + HEADBOARD_D / 2) + HEADBOARD_NS.z] },
  materialSlots: [{ slot: 'cover', label: 'Colcha', allowed: ['patchwork', 'whiteLacquer', 'blackPlastic'], current: 'patchwork' }],
  build,
}
