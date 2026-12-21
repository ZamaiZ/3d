import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

/**
 * Cadeira presidente com encosto reclinável e apoio de pés (esquema do anúncio):
 * base 60 cm, largura 62 cm entre apoios de braço, assento 50 cm, altura total 100–110 cm (aqui 105),
 * assento a ~45 cm do chão. Apoio de pés recolhido sob o assento: tudo cabe na pegada de 62 × 62 cm.
 * Origem no centro da base, frente (joelhos) em +z.
 */
const FOOT = 0.62

const black = () => new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.55 })
const rubber = () => new THREE.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.7 })

function caster(chrome: THREE.Material): THREE.Group {
  const c = new THREE.Group()
  const plastic = black()
  c.add(rbox(0.04, 0.02, 0.045, 0.008, plastic, 0, 0.062, 0))
  for (const sx of [-1, 1]) c.add(rbox(0.004, 0.044, 0.036, 0.0015, plastic, sx * 0.014, 0.04, 0))
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 20), rubber())
  wheel.rotation.z = Math.PI / 2
  wheel.position.set(0, 0.024, 0)
  c.add(wheel)
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.0215, 16), chrome)
  rim.rotation.z = Math.PI / 2
  rim.position.set(0, 0.024, 0)
  c.add(rim)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.026, 10), chrome)
  stem.position.set(0, 0.08, 0)
  c.add(stem)
  return c
}

function executiveChair(slots: Record<string, MaterialId>): THREE.Group {
  const lea = getMaterial(slots.upholstery ?? 'leatherBrown')
  const chrome = getMaterial('chrome')
  const plastic = black()
  const g = new THREE.Group()
  g.name = 'presidentChair'

  // ---- base estrela de 5 braços cromados, um deles para a frente ----
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.045, 24), chrome)
  hub.position.y = 0.1
  g.add(hub)
  for (let i = 0; i < 5; i++) {
    const arm = new THREE.Group()
    arm.rotation.y = (i / 5) * Math.PI * 2
    const bar = new THREE.Group()
    bar.rotation.x = 0.09 // a ponta desce um pouco
    bar.position.y = 0.09
    bar.add(rbox(0.04, 0.026, 0.27, 0.011, chrome, 0, 0, 0.14))
    arm.add(bar)
    const cs = caster(chrome)
    cs.position.set(0, 0, 0.27)
    cs.rotation.y = i * 0.9 // rodízios apontando para direções diferentes
    arm.add(cs)
    g.add(arm)
  }

  // ---- coluna a gás ----
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.2, 20), plastic)
  col.position.y = 0.2
  g.add(col)
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 16), chrome)
  piston.position.y = 0.33
  g.add(piston)
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.05, 20), plastic)
  boot.position.y = 0.4
  g.add(boot)

  // ---- mecanismo e chapa do assento ----
  g.add(rbox(0.32, 0.03, 0.32, 0.01, plastic, 0, 0.425, 0.02))
  g.add(rbox(0.46, 0.022, 0.5, 0.008, plastic, 0, 0.452, 0.04))
  // alavancas
  g.add(rbox(0.014, 0.05, 0.03, 0.006, plastic, -0.19, 0.405, -0.08), rbox(0.014, 0.05, 0.03, 0.006, plastic, -0.17, 0.4, -0.02))

  // ---- apoio de pés recolhido sob a frente do assento ----
  const foot = new THREE.Group()
  foot.name = 'footrest'
  foot.add(rbox(0.4, 0.075, 0.2, 0.03, lea, 0, 0.395, 0.19))
  foot.add(rbox(0.42, 0.012, 0.012, 0.005, chrome, 0, 0.436, 0.285))
  for (const sx of [-1, 1]) foot.add(rbox(0.012, 0.012, 0.22, 0.005, chrome, sx * 0.2, 0.436, 0.19))
  g.add(foot)

  // ---- assento: camada de base, almofada superior e rolos laterais ----
  const seatZ = 0.04
  g.add(rbox(0.5, 0.1, 0.52, 0.045, lea, 0, 0.51, seatZ))
  g.add(rbox(0.4, 0.05, 0.44, 0.024, lea, 0, 0.568, seatZ + 0.02))
  for (const sx of [-1, 1]) g.add(rbox(0.07, 0.075, 0.48, 0.032, lea, sx * 0.215, 0.58, seatZ))
  g.add(rbox(0.46, 0.065, 0.09, 0.03, lea, 0, 0.55, seatZ + 0.22)) // rolo da frente

  // ---- encosto reclinado ~6°: placa, rolos laterais, gomos centrais e apoio de cabeça ----
  const back = new THREE.Group()
  back.position.set(0, 0.52, -0.17)
  back.rotation.x = -0.1
  const H = 0.53
  back.add(rbox(0.5, H, 0.06, 0.03, lea, 0, H / 2, 0))
  for (const sx of [-1, 1]) back.add(rbox(0.09, H - 0.04, 0.09, 0.04, lea, sx * 0.2, H / 2, 0.03))
  for (let i = 0; i < 4; i++) back.add(rbox(0.28, 0.11, 0.075, 0.035, lea, 0, 0.1 + i * 0.115, 0.035))
  back.add(rbox(0.34, 0.15, 0.1, 0.055, lea, 0, H - 0.065, 0.015)) // cabeceira
  back.add(rbox(0.38, 0.09, 0.07, 0.04, lea, 0, 0.1, 0.075)) // lombar
  g.add(back)

  // ---- apoios de braço: almofada de couro sobre suporte preto articulado ----
  for (const sx of [-1, 1]) {
    const x = sx * 0.272
    g.add(rbox(0.075, 0.05, 0.34, 0.022, lea, x, 0.725, -0.04))
    g.add(rbox(0.036, 0.03, 0.3, 0.012, plastic, x, 0.692, -0.04))
    const post = rbox(0.034, 0.25, 0.07, 0.014, plastic, sx * 0.278, 0.57, -0.15)
    post.rotation.z = sx * 0.05
    g.add(post)
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 20), plastic)
    pivot.rotation.z = Math.PI / 2
    pivot.position.set(sx * 0.276, 0.5, -0.12)
    g.add(pivot)
  }

  markShadows(g)
  return g
}

export const presidentChair: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'presidentChair',
  label: 'Cadeira presidente',
  kind: 'main',
  group: 'chair',
  footprint: { w: FOOT, d: FOOT },
  defaultOn: false,
  solid: true,
  baseY: 0,
  materialSlots: [{ slot: 'upholstery', label: 'Couro', allowed: ['leatherBrown', 'leatherBlack', 'leatherTan'], current: 'leatherBrown' }],
  build: executiveChair,
}
