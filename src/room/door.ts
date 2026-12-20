import * as THREE from 'three'
import { getMaterial } from '../materials/library'
import { rbox } from '../furniture/parts'

/**
 * Porta na parede de trás (z = 3,6), no meio. A soleira de granito fica a 0,28 m do piso do quarto,
 * com dois degraus de mármore cinza na frente. `height` é medida a partir da soleira. Medidas estimadas pelas fotos.
 */
export const DOOR = { width: 0.72, height: 1.9, centerX: 1.75, step: 0.28 } as const

const brown = '#46301f'

/** Porta sanfonada (PVC marrom) quase toda recolhida num dos lados: um feixe de nervuras verticais e a fechadura. */
function foldedDoor(): THREE.Group {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: brown, roughness: 0.55 })
  const ribs = 9
  const total = 0.2
  for (let i = 0; i < ribs; i++) {
    const x = (i / (ribs - 1)) * total
    const rib = rbox(0.028, DOOR.height - 0.04, 0.03 + (i % 2) * 0.02, 0.006, mat, x, DOOR.height / 2, (i % 2) * 0.01)
    g.add(rib)
  }
  g.add(rbox(0.03, 0.12, 0.02, 0.008, new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.4 }), 0.02, 1.0, 0.06))
  return g
}

/**
 * Moldura de madeira escura, soleira de granito, dois degraus de mármore e, atrás, um corredor aquecido.
 * O grupo fica no piso do quarto, no centro da abertura; local +z aponta para dentro do quarto, x acompanha a parede.
 */
export function buildDoor(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'door'
  const wood = new THREE.MeshStandardMaterial({ color: brown, roughness: 0.5 })
  const { width: W, height: H, step } = DOOR
  const t = 0.05
  const add = (m: THREE.Mesh) => {
    m.castShadow = m.receiveShadow = true
    g.add(m)
    return m
  }
  // moldura: duas laterais e a verga, apoiadas na soleira
  add(rbox(t, H, 0.14, 0.008, wood, -W / 2 - t / 2, step + H / 2, -0.06))
  add(rbox(t, H, 0.14, 0.008, wood, W / 2 + t / 2, step + H / 2, -0.06))
  add(rbox(W + 2 * t, t, 0.14, 0.008, wood, 0, step + H + t / 2, -0.06))

  // soleira de granito escuro e dois degraus de mármore
  const granite = new THREE.MeshStandardMaterial({ color: '#4c4a47', roughness: 0.32, metalness: 0.05 })
  add(rbox(W + 0.12, 0.03, 0.16, 0.008, granite, 0, step - 0.015, -0.02))
  const marble = new THREE.MeshStandardMaterial({ color: '#b3b5b7', roughness: 0.28 })
  const stepW = W + 0.34
  add(rbox(stepW, step - 0.03, 0.26, 0.01, marble, 0, (step - 0.03) / 2, 0.13))
  add(rbox(stepW + 0.02, step / 2 - 0.015, 0.28, 0.01, marble, 0, (step / 2 - 0.015) / 2, 0.26 + 0.14 - 0.0))

  // porta sanfonada recolhida do lado direito de quem olha de dentro
  const door = foldedDoor()
  door.position.set(W / 2 - 0.2, step, -0.08)
  g.add(door)

  // corredor: paredes laranja de reboco, forro de madeira, piso bege e uma arandela acesa
  const wall = getMaterial('plaster').clone()
  wall.color.set('#d9915a')
  const ceil = getMaterial('honeyWood').clone()
  ceil.color.set('#ffe2ae')
  const floor = getMaterial('porcelain').clone()
  floor.color.set('#e8d5b4')
  const dark = new THREE.MeshStandardMaterial({ color: '#17110d', roughness: 1 })
  const hall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, H + 0.1, 1.6), [wall, wall, ceil, floor, dark, dark].map((m) => {
    const c = m.clone()
    c.side = THREE.BackSide
    return c
  }))
  hall.position.set(0, step + (H + 0.1) / 2, -0.9)
  g.add(hall)

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.04, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb25a').multiplyScalar(4) }),
  )
  lamp.position.set(-(W + 0.5) / 2 + 0.06, step + 1.65, -0.95)
  g.add(lamp)
  // luz quente do corredor, de alcance curto para não atravessar o quarto
  const glow = new THREE.PointLight('#ffa957', 1.6, 2.4, 2)
  glow.position.set(0, step + 1.7, -0.9)
  g.add(glow)
  return g
}
