import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

// Guarda-roupa Casal 6 Portas 6 Gavetas Maximus (Zanzini): 230,1 L × 230,3 A × 46,3 P cm, MDP 12 mm, portas de bater.
const W = 2.301
const H = 2.303
const D = 0.463
const T = 0.018 // espessura das chapas internas e das frentes
const CAP = 0.04 // tampo superior
const PLINTH = 0.062 // rodapé recuado
const WI = W - 2 * T // vão entre as laterais
const ZF = D / 2 - 0.006 // face da frente (portas/gavetas)

function build(slots: Record<string, MaterialId>): THREE.Group {
  const body = getMaterial(slots.body ?? 'cinnamonWood')
  const front = getMaterial(slots.front ?? 'offWhiteMatte')
  const metal = getMaterial('chrome')
  const g = new THREE.Group()
  g.name = 'wardrobeMaximus'

  const sideH = H - CAP
  const innerZ0 = -D / 2 + 0.006 // frente do fundo
  const innerZ1 = ZF - T - 0.002 // atrás das frentes
  const shelfD = innerZ1 - innerZ0
  const shelfZ = (innerZ0 + innerZ1) / 2

  // carcaça: laterais, tampo, fundo, rodapé recuado
  for (const s of [-1, 1]) g.add(rbox(T, sideH, D, 0.003, body, s * (W / 2 - T / 2), sideH / 2, 0, 'side'))
  g.add(rbox(W, CAP, D, 0.004, body, 0, H - CAP / 2, 0, 'top'))
  g.add(rbox(WI, sideH - PLINTH, 0.006, 0.001, body, 0, PLINTH + (sideH - PLINTH) / 2, -D / 2 + 0.003, 'back'))
  g.add(rbox(WI, PLINTH, D - 0.02, 0.003, body, 0, PLINTH / 2, -0.01, 'plinth'))

  // divisórias alinhadas aos pares de portas: 3 seções
  const secX = [-WI / 6, WI / 6]
  const floorY = 0.606 // piso do vão das portas (acima das gavetas)
  const topY = sideH
  for (const x of secX) g.add(rbox(T, topY - PLINTH, shelfD, 0.002, body, x, PLINTH + (topY - PLINTH) / 2, shelfZ, 'divider'))
  g.add(rbox(WI, T, shelfD, 0.002, body, 0, floorY + T / 2, shelfZ, 'cavity-floor'))

  // seções: [x início, x fim]
  const edges = [-WI / 2, secX[0] - T / 2, secX[0] + T / 2, secX[1] - T / 2, secX[1] + T / 2, WI / 2]
  const secs: [number, number][] = [
    [edges[0], edges[1]],
    [edges[2], edges[3]],
    [edges[4], edges[5]],
  ]
  const shelfTop = 1.8
  secs.forEach(([a, b], i) => {
    const w = b - a
    const cx = (a + b) / 2
    g.add(rbox(w, T, shelfD, 0.002, body, cx, shelfTop, shelfZ, `shelf-top-${i}`)) // prateleira alta
    if (i === 1) {
      for (const y of [1.45, 1.05]) g.add(rbox(w, T, shelfD, 0.002, body, cx, y, shelfZ, 'shelf-mid'))
    } else {
      // cabideiro metálico logo abaixo da prateleira alta
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, w, 20), metal)
      rod.rotation.z = Math.PI / 2
      rod.position.set(cx, shelfTop - 0.09, shelfZ)
      rod.name = `rod-${i}`
      g.add(rod)
    }
  })

  // portas: 6 folhas de bater, 3 pares
  const doorBottom = 0.61
  const doorTop = sideH - 0.004
  const dh = doorTop - doorBottom
  const dcy = (doorBottom + doorTop) / 2
  const dw = WI / 6
  for (let i = 0; i < 6; i++) {
    const door = new THREE.Group()
    door.name = `door-${i}`
    door.position.set(-WI / 2 + (i + 0.5) * dw, dcy, ZF - T / 2)
    door.add(rbox(dw - 0.004, dh, T, 0.002, front))
    // puxador vertical de madeira junto ao encontro das folhas
    const hx = (i % 2 === 0 ? 1 : -1) * (dw / 2 - 0.016)
    door.add(rbox(0.011, 0.4, 0.022, 0.003, body, hx, 1.35 - dcy, T / 2 + 0.011))
    g.add(door)
  }

  // gavetas: 2 fileiras × 3 colunas, corrediças telescópicas (caixa interna simples)
  const dc = WI / 3
  const fh = 0.268
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const dr = new THREE.Group()
      dr.name = `drawer-${r}${c}`
      const cy = PLINTH + 0.0 + fh / 2 + r * (fh + 0.004)
      dr.position.set(-WI / 2 + (c + 0.5) * dc, cy, ZF - T / 2)
      dr.add(rbox(dc - 0.004, fh, T, 0.002, front))
      dr.add(rbox(0.3, 0.012, 0.022, 0.003, body, 0, 0.045, T / 2 + 0.011)) // puxador horizontal
      // caixa interna
      const bw = dc - 0.07
      const bh = fh - 0.07
      const bd = 0.36
      const bz = -T / 2 - bd / 2
      dr.add(rbox(bw, 0.012, bd, 0.001, body, 0, -bh / 2, bz))
      dr.add(rbox(0.012, bh, bd, 0.001, body, -bw / 2, 0, bz))
      dr.add(rbox(0.012, bh, bd, 0.001, body, bw / 2, 0, bz))
      dr.add(rbox(bw, bh, 0.012, 0.001, body, 0, 0, bz - bd / 2))
      if (r === 1 && c === 1) {
        // fechadura com chave pequena
        const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.006, 16), metal)
        lock.rotation.x = Math.PI / 2
        lock.position.set(0, fh / 2 - 0.045, T / 2 + 0.003)
        dr.add(lock)
        dr.add(rbox(0.003, 0.022, 0.004, 0.001, metal, 0, fh / 2 - 0.045 - 0.016, T / 2 + 0.003))
      }
      g.add(dr)
    }
  }

  markShadows(g)
  return g
}

export const wardrobeMaximus: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'wardrobeMaximus',
  label: 'Guarda-roupa Maximus (6 portas)',
  kind: 'main',
  footprint: { w: W, d: D },
  group: 'wardrobe',
  inheritPlacement: true,
  defaultOn: false,
  solid: true,
  baseY: 0,
  materialSlots: [
    { slot: 'body', label: 'Madeira', allowed: ['cinnamonWood', 'pine', 'honeyWood', 'whiteLacquer'], current: 'cinnamonWood' },
    { slot: 'front', label: 'Frente', allowed: ['offWhiteMatte', 'whiteLacquer', 'cinnamonWood', 'pine'], current: 'offWhiteMatte' },
  ],
  build,
}
