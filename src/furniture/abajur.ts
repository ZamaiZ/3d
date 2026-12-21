import * as THREE from 'three'
import { anchor, emit, markShadows } from './parts'
import type { FurnitureDef } from './types'

// Abajur de cabeceira: base de cerâmica bege canelada, cúpula de linho cru que acende por dentro. ~38 cm de altura.
const BASE_H = 0.17
const SHADE_H = 0.21
const SHADE_R0 = 0.105 // embaixo
const SHADE_R1 = 0.08 // em cima
const BASE_K = 0.61 // escala do vaso: o tampo do criado tem só 12 cm de fundo

function build(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'abajur'
  const ceramic = new THREE.MeshStandardMaterial({ color: '#cdbfa6', roughness: 0.42 })
  const brass = new THREE.MeshStandardMaterial({ color: '#b08d4f', metalness: 0.85, roughness: 0.35 })

  // vaso canelado: perfil de torno com 20 caneluras
  const prof: THREE.Vector2[] = []
  const pts: [number, number][] = [[0, 0], [0.052, 0], [0.066, 0.012], [0.074, 0.05], [0.07, 0.1], [0.05, 0.145], [0.028, BASE_H - 0.01], [0.022, BASE_H]]
  for (const [r, y] of pts) prof.push(new THREE.Vector2(r * BASE_K, y))
  const lathe = new THREE.LatheGeometry(prof, 72)
  const pos = lathe.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const th = Math.atan2(z, x)
    const k = 1 + 0.045 * Math.cos(th * 20)
    pos.setX(i, x * k)
    pos.setZ(i, z * k)
  }
  lathe.computeVertexNormals()
  g.add(new THREE.Mesh(lathe, ceramic))

  // pescoço de latão e soquete
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.05, 20), brass)
  neck.position.y = BASE_H + 0.02
  g.add(neck)

  // cúpula tronco-cônica de linho, translúcida: emissivo tingido pelo estado do abajur
  const shadeMat = emit(
    new THREE.MeshStandardMaterial({ color: '#ece0c8', roughness: 0.95, emissive: new THREE.Color('#ffcf8a'), emissiveIntensity: 1, side: THREE.DoubleSide }),
    'lamp-shade',
  )
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(SHADE_R1, SHADE_R0, SHADE_H, 56, 1, true), shadeMat)
  shade.position.y = BASE_H + 0.1 + SHADE_H / 2 - 0.05
  g.add(shade)
  // aros de latão fino nas bordas da cúpula
  for (const [y, r] of [[shade.position.y - SHADE_H / 2, SHADE_R0], [shade.position.y + SHADE_H / 2, SHADE_R1]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0012, 6, 56), brass)
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
    g.add(ring)
  }
  // lâmpada visível através do linho
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 16, 12), emit(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0cf').multiplyScalar(2) }), 'lamp-bulb'))
  bulb.position.y = shade.position.y
  g.add(bulb)

  g.add(anchor('lamp', [0, shade.position.y, 0], [0, 1, 0]))
  g.add(anchor('lampDown', [0, shade.position.y - SHADE_H / 2, 0], [0, -1, 0]))
  markShadows(g)
  shade.castShadow = false
  bulb.castShadow = false
  return g
}

export const abajur: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'abajur',
  label: 'Abajur de cabeceira (cerâmica e linho)',
  kind: 'small',
  footprint: { w: 0.18, d: 0.18 },
  attachedTo: 'bed',
  defaultOn: true,
  solid: false,
  baseY: 0.525, // tampo do criado-mudo da cabeceira
  materialSlots: [],
  build,
}
