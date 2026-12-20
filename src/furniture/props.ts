import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { rbox } from './parts'
import type { FurnitureDef } from './types'

type Def = Omit<FurnitureDef, 'defaultPlacement'>
const none: Def['materialSlots'] = []
const silver = () => new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: 0.8, roughness: 0.32 })

function monitor(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'monitor'
  const bez = silver()
  g.add(rbox(0.74, 0.44, 0.025, 0.008, bez, 0, 0.3, 0))
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.4), getMaterial('screen'))
  scr.position.set(0, 0.3, 0.0135)
  g.add(scr)
  g.add(rbox(0.06, 0.1, 0.03, 0.01, getMaterial('blackPlastic'), 0, 0.06, -0.01))
  g.add(rbox(0.22, 0.012, 0.14, 0.005, getMaterial('blackPlastic'), 0, 0.006, 0))
  return g
}

function keyboard(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'keyboard'
  g.add(rbox(0.6, 0.004, 0.28, 0.002, new THREE.MeshStandardMaterial({ color: '#101012', roughness: 0.95 }), 0, 0.002, 0))
  g.add(rbox(0.44, 0.022, 0.14, 0.008, new THREE.MeshStandardMaterial({ color: '#1c2a52', roughness: 0.5 }), -0.04, 0.015, 0.01))
  const mouse = rbox(0.06, 0.03, 0.1, 0.02, getMaterial('blackPlastic'), 0.22, 0.019, 0.02)
  g.add(mouse)
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.004, 0.01),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a2a').multiplyScalar(3) }),
  )
  led.position.set(0.22, 0.036, 0.01)
  g.add(led)
  return g
}

/** Ventilador de chão de 40 cm (modelo preto com base pequena e grade profunda), inclinado um pouco para cima. */
function fan(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'fan'
  const black = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.5 })
  const glossy = new THREE.MeshStandardMaterial({ color: '#0d0d0f', roughness: 0.25 })
  const R = 0.205
  const depth = 0.1
  // base baixa e arredondada, com o pescoço giratório
  g.add(rbox(0.3, 0.04, 0.23, 0.018, glossy, 0, 0.02, -0.02))
  g.add(rbox(0.12, 0.07, 0.1, 0.03, black, 0, 0.075, -0.03))

  const head = new THREE.Group()
  head.position.set(0, 0.27, 0)
  head.rotation.x = -0.22
  // aros frontal e traseiro da gaiola
  const rimF = new THREE.Mesh(new THREE.TorusGeometry(R, 0.009, 10, 64), black)
  rimF.position.z = depth / 2
  const rimB = new THREE.Mesh(new THREE.TorusGeometry(R * 0.96, 0.008, 10, 64), black)
  rimB.position.z = -depth / 2
  head.add(rimF, rimB)
  // varetas que ligam os dois aros (lateral da gaiola)
  const rodGeo = new THREE.CylinderGeometry(0.0035, 0.0035, depth, 5)
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2
    const rod = new THREE.Mesh(rodGeo, black)
    rod.rotation.x = Math.PI / 2
    rod.position.set(Math.cos(a) * R, Math.sin(a) * R, 0)
    head.add(rod)
  }
  // grade frontal e traseira: anéis concêntricos e raios
  for (const [z, k] of [[depth / 2, 1], [-depth / 2, 0.96]] as const) {
    for (const r of [0.05, 0.085, 0.12, 0.155, 0.185]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * k, 0.0028, 6, 48), black)
      ring.position.z = z
      head.add(ring)
    }
    const spokeGeo = new THREE.CylinderGeometry(0.0028, 0.0028, R * 2 * k, 4)
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Mesh(spokeGeo, black)
      s.rotation.z = (i / 18) * Math.PI
      s.position.z = z
      head.add(s)
    }
  }
  // hélice de 3 pás escura e translúcida, cubo cinza com o logotipo
  const blade = new THREE.MeshStandardMaterial({ color: '#1c1c20', roughness: 0.4, transparent: true, opacity: 0.85 })
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group()
    holder.rotation.z = (i / 3) * Math.PI * 2
    holder.add(rbox(0.1, 0.15, 0.006, 0.003, blade, 0.03, 0.1, 0))
    head.add(holder)
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.03, 24), new THREE.MeshStandardMaterial({ color: '#8a8d92', roughness: 0.4, metalness: 0.4 }))
  hub.rotation.x = Math.PI / 2
  hub.position.z = depth / 2 - 0.012
  head.add(hub)
  // motor atrás
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.09, 20), glossy)
  motor.rotation.x = Math.PI / 2
  motor.position.z = -depth / 2 - 0.04
  head.add(motor)
  g.add(head)
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o.castShadow = true), (o.receiveShadow = true)) : 0))
  return g
}

function chair(slots: Record<string, MaterialId>): THREE.Group {
  const g = new THREE.Group()
  g.name = 'chair'
  const m = getMaterial(slots.body ?? 'blackPlastic')
  const leg = new THREE.MeshStandardMaterial({ color: '#b7bac0', metalness: 0.9, roughness: 0.3 })
  g.add(rbox(0.46, 0.05, 0.46, 0.02, m, 0, 0.45, 0))
  const back = rbox(0.44, 0.34, 0.04, 0.02, m, 0, 0.7, -0.22)
  back.rotation.x = 0.14
  g.add(back)
  for (const s of [-1, 1]) {
    g.add(rbox(0.04, 0.04, 0.4, 0.015, m, s * 0.24, 0.6, -0.02))
    g.add(rbox(0.04, 0.2, 0.04, 0.012, m, s * 0.24, 0.52, 0.16))
  }
  for (const x of [-0.2, 0.2]) {
    for (const z of [-0.18, 0.18]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.45, 10), leg)
      l.position.set(x, 0.225, z)
      g.add(l)
    }
  }
  g.add(rbox(0.5, 0.012, 0.4, 0.006, new THREE.MeshStandardMaterial({ color: '#cfc7bc', roughness: 1 }), 0, 0.51, -0.1))
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o.castShadow = true), (o.receiveShadow = true)) : 0))
  return g
}

function rug(slots: Record<string, MaterialId>): THREE.Group {
  const g = new THREE.Group()
  g.name = 'rug'
  const geo = new THREE.BoxGeometry(1.2, 0.025, 1.9, 1, 1, 1)
  const m = new THREE.Mesh(geo, getMaterial(slots.surface ?? 'fur').clone())
  const mat = m.material as THREE.MeshStandardMaterial
  for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap]) t?.repeat.set(3, 5)
  m.position.y = 0.0125
  m.receiveShadow = true
  g.add(m)
  return g
}

export const props: Def[] = [
  { id: 'monitor', label: 'Monitor 32"', kind: 'small', attachedTo: 'desk', footprint: { w: 0.75, d: 0.2 }, defaultOn: true, solid: false, baseY: 0.75, materialSlots: none, build: monitor },
  { id: 'keyboard', label: 'Teclado e mouse', kind: 'small', attachedTo: 'desk', footprint: { w: 0.62, d: 0.3 }, defaultOn: true, solid: false, baseY: 0.75, materialSlots: none, build: keyboard },
  { id: 'fan', label: 'Ventilador de chão', kind: 'main', footprint: { w: 0.42, d: 0.34 }, defaultOn: true, solid: true, baseY: 0, materialSlots: none, build: fan },
  {
    id: 'chair',
    label: 'Cadeira',
    kind: 'main',
    footprint: { w: 0.55, d: 0.55 },
    defaultOn: true,
    solid: true,
    baseY: 0,
    materialSlots: [{ slot: 'body', label: 'Plástico', allowed: ['blackPlastic', 'whiteLacquer'], current: 'blackPlastic' }],
    build: chair,
  },
  {
    id: 'rug',
    label: 'Tapete felpudo',
    kind: 'small',
    footprint: { w: 1.2, d: 1.9 },
    defaultOn: true,
    solid: false,
    baseY: 0,
    materialSlots: [{ slot: 'surface', label: 'Tecido', allowed: ['fur', 'patchwork'], current: 'fur' }],
    build: rug,
  },
]
