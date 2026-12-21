import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { handle, rbox } from './parts'
import type { FurnitureDef } from './types'

const W = 2.0
const D = 0.55
const H = 2.12

/** Porta almofadada: moldura em relevo e painel central rebaixado. */
function door(mat: THREE.Material, w: number, h: number, x: number, y: number, z: number, name: string): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  g.position.set(x, y, z)
  g.add(rbox(w - 0.008, h - 0.008, 0.026, 0.006, mat))
  g.add(rbox(w - 0.14, h - 0.14, 0.012, 0.005, mat, 0, 0, 0.016))
  return g
}

function build(slots: Record<string, MaterialId>): THREE.Group {
  const mat = getMaterial(slots.body ?? 'pine')
  const g = new THREE.Group()
  g.name = 'wardrobe'
  const colW = W / 4
  const plinth = 0.07
  const lowerTop = 1.5
  const upperBottom = 1.53

  // carcaça: base recuada, corpo inferior, tampo, corpo superior e capitel
  g.add(rbox(W - 0.06, plinth, D - 0.06, 0.01, mat, 0, plinth / 2, 0))
  g.add(rbox(W, lowerTop - plinth, D, 0.01, mat, 0, (lowerTop + plinth) / 2, 0))
  g.add(rbox(W + 0.03, 0.035, D + 0.03, 0.012, mat, 0, (lowerTop + upperBottom) / 2, 0.005))
  g.add(rbox(W - 0.03, H - upperBottom - 0.04, D - 0.12, 0.01, mat, 0, (upperBottom + H - 0.04) / 2, -0.03))
  g.add(rbox(W + 0.03, 0.04, D - 0.06, 0.012, mat, 0, H - 0.02, -0.01))

  const zFront = D / 2 + 0.002
  const lowerH = lowerTop - plinth - 0.02
  // parte de baixo: porta alta, duas colunas com porta + 4 gavetas, porta alta
  g.add(door(mat, colW, lowerH, -1.5 * colW, plinth + 0.01 + lowerH / 2, zFront, 'door-low-0'))
  g.add(door(mat, colW, lowerH, 1.5 * colW, plinth + 0.01 + lowerH / 2, zFront, 'door-low-3'))
  const midDoorH = 0.7
  for (const c of [-0.5, 0.5]) {
    const cx = c * colW
    const top = lowerTop - 0.02
    g.add(door(mat, colW, midDoorH, cx, top - midDoorH / 2, zFront, `door-low-${c < 0 ? 1 : 2}`))
    const drawerH = (top - midDoorH - plinth - 0.03) / 4
    for (let i = 0; i < 4; i++) {
      const y = top - midDoorH - 0.01 - drawerH * (i + 0.5)
      const dr = new THREE.Group()
      dr.name = `drawer-${c < 0 ? 'l' : 'r'}${i}`
      dr.position.set(cx, y, zFront)
      dr.add(rbox(colW - 0.008, drawerH - 0.008, 0.026, 0.006, mat))
      dr.add(rbox(colW - 0.09, drawerH - 0.07, 0.01, 0.004, mat, 0, 0, 0.016))
      dr.add(handle(0, drawerH * 0.18, 0.025))
      g.add(dr)
    }
  }
  // puxadores das portas de baixo (junto à abertura central)
  g.add(handle(-1.5 * colW + colW * 0.38, 0.95, zFront + 0.025, true, 0.1))
  g.add(handle(1.5 * colW - colW * 0.38, 0.95, zFront + 0.025, true, 0.1))
  g.add(handle(-0.5 * colW + colW * 0.38, 1.12, zFront + 0.025, true, 0.1))
  g.add(handle(0.5 * colW - colW * 0.38, 1.12, zFront + 0.025, true, 0.1))

  // parte de cima: 4 portas
  const upH = H - upperBottom - 0.07
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * colW
    g.add(door(mat, colW, upH, x, upperBottom + 0.02 + upH / 2, zFront - 0.06, `door-up-${i}`))
    const hx = i % 2 === 0 ? x + colW * 0.36 : x - colW * 0.36
    g.add(handle(hx, upperBottom + upH / 2, zFront - 0.035, true, 0.08))
  }
  return g
}

export const wardrobe: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'wardrobe',
  label: 'Guarda-roupa',
  kind: 'main',
  footprint: { w: W, d: D },
  group: 'wardrobe',
  inheritPlacement: true,
  defaultOn: true,
  solid: true,
  baseY: 0,
  materialSlots: [{ slot: 'body', label: 'Madeira', allowed: ['pine', 'honeyWood', 'whiteLacquer'], current: 'pine' }],
  build,
}
