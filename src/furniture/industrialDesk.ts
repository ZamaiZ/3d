import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { markShadows, rbox } from './parts'
import { SETUP_SLOTS } from './setupSlots'
import type { FurnitureDef } from './types'

type Def = Omit<FurnitureDef, 'defaultPlacement'>

/**
 * Mesa Escrivaninha Industrial 170 cm com gaveteiro (esquema do fabricante):
 * mesa 170 × 70 × 73,5 cm; gaveteiro móvel 36 de frente × 50 de profundidade × 65 de altura (com rodízios).
 */
const W = 1.7
const D = 0.7
const H = 0.735
const TOP_T = 0.03

const PW = 0.36
const PD = 0.5
const PH = 0.65

const rubber = () => new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.8 })
const steel = () => new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.9, roughness: 0.26 })

function roundedRect(p: THREE.Path, x: number, y: number, w: number, h: number, rb: number, rt: number) {
  p.moveTo(x + rb, y)
  p.lineTo(x + w - rb, y)
  p.quadraticCurveTo(x + w, y, x + w, y + rb)
  p.lineTo(x + w, y + h - rt)
  p.quadraticCurveTo(x + w, y + h, x + w - rt, y + h)
  p.lineTo(x + rt, y + h)
  p.quadraticCurveTo(x, y + h, x, y + h - rt)
  p.lineTo(x, y + rb)
  p.quadraticCurveTo(x, y, x + rb, y)
}

/** Pé em "O" (aro retangular de tubo com cantos arredondados), no plano z–y; espessura em x. */
function legFrame(mat: THREE.Material, xCenter: number): THREE.Mesh {
  const depth = D - 0.08
  const hgt = H - TOP_T - 0.012
  const post = 0.055
  const rail = 0.046
  const shape = new THREE.Shape()
  roundedRect(shape, -depth / 2, 0, depth, hgt, 0.04, 0.012)
  const hole = new THREE.Path()
  roundedRect(hole, -depth / 2 + post, rail, depth - post * 2, hgt - rail - 0.05, 0.014, 0.01)
  shape.holes.push(hole)
  const t = 0.04
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: t - 0.006,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.rotateY(Math.PI / 2) // x da forma → -z; extrusão → +x
  geo.translate(xCenter - t / 2 + 0.003, 0.012, 0)
  const m = new THREE.Mesh(geo, mat)
  m.castShadow = m.receiveShadow = true
  return m
}

function industrialDesk(slots: Record<string, MaterialId>): THREE.Group {
  const top = getMaterial(slots.top ?? 'blackMelamine')
  const frame = getMaterial(slots.frame ?? 'blackMetal')
  const g = new THREE.Group()
  g.name = 'deskIndustrial'

  // tampo de 3 cm, quinas levemente arredondadas
  g.add(rbox(W, TOP_T, D, 0.006, top, 0, H - TOP_T / 2, 0, 'top'))

  // pés em O, recuados 2 cm da borda do tampo
  const fx = W / 2 - 0.02 - 0.02
  g.add(legFrame(frame, -fx), legFrame(frame, fx))
  // sapatas de borracha
  for (const x of [-fx, fx]) {
    for (const z of [-(D - 0.08) / 2 + 0.03, (D - 0.08) / 2 - 0.03]) g.add(rbox(0.04, 0.012, 0.05, 0.004, rubber(), x, 0.006, z))
  }

  // painel frontal-traseiro ("saia"): fecha o fundo sob o tampo, entre os pés
  const inner = fx * 2 - 0.04
  g.add(rbox(inner, 0.25, 0.018, 0.004, top, 0, H - TOP_T - 0.125, -D / 2 + 0.04))
  // cantoneiras de fixação do painel ao tampo
  g.add(rbox(inner, 0.02, 0.03, 0.003, getMaterial('blackMetal'), 0, H - TOP_T - 0.01, -D / 2 + 0.068))

  markShadows(g)
  return g
}

/** Gaveteiro móvel de 3 gavetas, fechadura com chave e 4 rodízios; sem puxadores, frentes lisas. */
function pedestal(slots: Record<string, MaterialId>): THREE.Group {
  const body = getMaterial(slots.body ?? 'blackMelamine')
  const g = new THREE.Group()
  g.name = 'pedestal'
  const casterH = 0.05
  const bodyTop = PH - 0.022
  const bodyH = bodyTop - casterH

  // caixa e tampo (que sobra 5 mm em cada lado)
  g.add(rbox(PW - 0.004, bodyH, PD - 0.004, 0.006, body, 0, casterH + bodyH / 2, 0))
  g.add(rbox(PW + 0.01, 0.022, PD + 0.01, 0.006, body, 0, PH - 0.011, 0))

  // fundo escuro entre as frentes: as frestas ficam quase pretas
  const reveal = new THREE.MeshStandardMaterial({ color: '#030304', roughness: 0.9 })
  const frontZ = PD / 2
  g.add(rbox(PW - 0.012, bodyH - 0.006, 0.01, 0.002, reveal, 0, casterH + bodyH / 2, frontZ - 0.008))
  const heights = [0.145, 0.145, bodyH - 0.145 * 2 - 0.016]
  let y = bodyTop - 0.004
  heights.forEach((h, i) => {
    const d = new THREE.Group()
    d.name = `drawer-${i}`
    d.add(rbox(PW - 0.016, h, 0.018, 0.004, body, 0, 0, 0))
    d.position.set(0, y - h / 2, frontZ - 0.002)
    g.add(d)
    y -= h + 0.004
  })

  // fechadura na gaveta de cima (à direita), com a chave
  const top = g.getObjectByName('drawer-0')!
  const lx = PW / 2 - 0.075
  const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.012, 24), steel())
  lock.rotation.x = Math.PI / 2
  lock.position.set(lx, 0.03, 0.012)
  top.add(lock)
  const slot = rbox(0.002, 0.009, 0.002, 0.0006, new THREE.MeshStandardMaterial({ color: '#050505' }), lx, 0.03, 0.0185)
  top.add(slot)
  const bow = rbox(0.02, 0.026, 0.005, 0.004, new THREE.MeshStandardMaterial({ color: '#17181b', roughness: 0.5 }), lx, 0.03 - 0.014, 0.025)
  bow.rotation.z = 0.25
  top.add(bow)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0016, 8, 20), steel())
  ring.position.set(lx + 0.004, 0.03 - 0.034, 0.025)
  top.add(ring)

  // rodízios: base presa na caixa, garfo e roda de borracha
  const fork = new THREE.MeshStandardMaterial({ color: '#2a2b2e', metalness: 0.7, roughness: 0.4 })
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const c = new THREE.Group()
      c.position.set(sx * (PW / 2 - 0.05), 0, sz * (PD / 2 - 0.055))
      c.add(rbox(0.045, 0.004, 0.045, 0.002, fork, 0, casterH - 0.002, 0))
      c.add(rbox(0.004, 0.034, 0.026, 0.0015, fork, 0.012, 0.03, 0), rbox(0.004, 0.034, 0.026, 0.0015, fork, -0.012, 0.03, 0))
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 20), rubber())
      wheel.rotation.z = Math.PI / 2
      wheel.position.set(0, 0.02, 0)
      c.add(wheel)
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.0185, 12), steel())
      hub.rotation.z = Math.PI / 2
      hub.position.set(0, 0.02, 0)
      c.add(hub)
      g.add(c)
    }
  }

  markShadows(g)
  return g
}

export const deskIndustrial: Def = {
  id: 'deskIndustrial',
  label: 'Escrivaninha industrial 170',
  kind: 'main',
  footprint: { w: W, d: D },
  defaultOn: false,
  solid: true,
  baseY: 0,
  group: 'desk',
  inheritPlacement: true,
  surfaceY: H,
  attachSlots: {
    ...SETUP_SLOTS,
    pedestal: [0.59, 0.05],
  },
  materialSlots: [
    { slot: 'top', label: 'Tampo', allowed: ['blackMelamine', 'whiteLacquer', 'honeyWood', 'pine'], current: 'blackMelamine' },
    { slot: 'frame', label: 'Pés', allowed: ['blackMetal', 'aluminum'], current: 'blackMetal' },
  ],
  build: industrialDesk,
}

export const deskPedestal: Def = {
  id: 'pedestal',
  label: 'Gaveteiro móvel',
  kind: 'small',
  attachedTo: 'deskIndustrial',
  footprint: { w: PW, d: PD },
  defaultOn: true,
  solid: false,
  baseY: 0,
  materialSlots: [{ slot: 'body', label: 'Acabamento', allowed: ['blackMelamine', 'whiteLacquer', 'blackMetal'], current: 'blackMelamine' }],
  build: pedestal,
}
