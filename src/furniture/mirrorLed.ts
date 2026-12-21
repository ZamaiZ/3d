import * as THREE from 'three'
import { anchor, emit, markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

// Espelho de corpo inteiro com LED frontal embutido, 180 × 80 cm, encostado na parede.
const MW = 0.8
const MH = 1.8
const MT = 0.03
const FOOT_D = 0.1 // pegada: espaço do espelho + inclinação
const TILT = 0.033 // rad: topo encostado na parede, base um pouco à frente

function build(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'mirrorLed'
  const white = new THREE.MeshStandardMaterial({ color: '#f1f1ef', roughness: 0.5 })
  const frosted = new THREE.MeshStandardMaterial({ color: '#c9cccd', roughness: 0.55, metalness: 0.5 })
  const glass = new THREE.MeshStandardMaterial({ color: '#aab4b8', emissive: new THREE.Color('#2a3236'), roughness: 0.08, metalness: 0.2 })
  const led = emit(new THREE.MeshStandardMaterial({ color: '#fff8ea', emissive: new THREE.Color('#fff1d6'), emissiveIntensity: 1.8, roughness: 0.4 }), 'mirror-led')

  const p = new THREE.Group() // painel inclinado, pivô na base
  p.position.set(0, 0, FOOT_D / 2 - MT / 2 - 0.015)
  p.rotation.x = -TILT
  g.add(p)

  const zf = MT / 2
  p.add(rbox(MW, MH, MT, 0.004, white, 0, MH / 2, 0, 'frame')) // caixa/moldura branca
  const bw = 0.065 // faixa jateada
  const lw = 0.03 // anel de LED
  p.add(rbox(MW - 0.012, MH - 0.012, 0.002, 0.001, frosted, 0, MH / 2, zf + 0.001))
  const lx = MW / 2 - bw - lw / 2
  const ly = MH / 2 - bw - lw / 2
  const lz = zf + 0.003
  for (const s of [-1, 1]) {
    p.add(rbox(lw, MH - 2 * bw, 0.004, 0.001, led, s * lx, MH / 2, lz))
    p.add(rbox(MW - 2 * bw, lw, 0.004, 0.001, led, 0, MH / 2 + s * ly, lz))
  }
  const iw = MW - 2 * (bw + lw)
  const ih = MH - 2 * (bw + lw)
  p.add(rbox(iw, ih, 0.003, 0.001, glass, 0, MH / 2, zf + 0.002, 'mirror'))
  p.add(anchor('mirror', [0, MH / 2, zf + 0.012], [0, 0, 1]))
  // botão touch discreto
  p.add(rbox(0.02, 0.02, 0.002, 0.003, led, 0, 0.14, zf + 0.0025))

  markShadows(g)
  return g
}

export const mirrorLed: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'mirrorLed',
  label: 'Espelho LED 180 × 80',
  kind: 'small',
  footprint: { w: MW, d: FOOT_D },
  defaultOn: true,
  solid: false,
  baseY: 0,
  materialSlots: [],
  build,
}
