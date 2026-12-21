import * as THREE from 'three'
import { R, SHIFT_Z, THICK } from './monitorAsus'
import { MONITOR_TOP, PAD_T } from './peripherals'
import { anchor, emit, markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

/** Quntis, barra de luz curva de 45 cm: presa no topo do monitor, luz quente para a mesa, controle redondo sobre a mesa. */
const BAR_W = 0.45
const BAR_H = 0.019
const ARC = BAR_W / R
const FRONT = 0.014 // quanto passa à frente da tela
const BACK = 0.018

/** Setor anular na vertical (mesma curva do monitor), extrudado na altura. */
function sector(rIn: number, rOut: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape()
  const pt = (rad: number, a: number): [number, number] => [rad * Math.sin(a), -(R - rad * Math.cos(a))]
  const n = 24
  const inner = Array.from({ length: n + 1 }, (_, i) => pt(rIn, -ARC / 2 + (ARC * i) / n))
  const outer = Array.from({ length: n + 1 }, (_, i) => pt(rOut, ARC / 2 - (ARC * i) / n))
  s.moveTo(...inner[0])
  for (const p of inner.slice(1)) s.lineTo(...p)
  for (const p of outer) s.lineTo(...p)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 2 })
  geo.rotateX(-Math.PI / 2)
  return geo
}

function build(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'lightBar'
  const root = new THREE.Group()
  root.position.set(0, PAD_T, SHIFT_Z)
  g.add(root)
  const body = new THREE.MeshStandardMaterial({ color: '#26272a', roughness: 0.55, metalness: 0.35 })
  const dark = new THREE.MeshStandardMaterial({ color: '#0e0e10', roughness: 0.6 })
  const y0 = MONITOR_TOP
  // corpo curvo e a faixa de LEDs quentes na face de baixo
  const bar = new THREE.Mesh(sector(R - FRONT, R + BACK, BAR_H), body)
  bar.position.set(0, y0, R * 0 + 0)
  root.add(bar)
  const strip = new THREE.Mesh(sector(R - FRONT + 0.003, R - FRONT + 0.016, 0.0015), emit(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc480').multiplyScalar(2.2) }), 'bar-front'))
  strip.position.set(0, y0 - 0.0008, 0)
  root.add(strip)
  // faixa traseira (luz RGB para a parede), na face de trás do corpo
  const back = new THREE.Mesh(sector(R + BACK - 0.0012, R + BACK + 0.0006, 0.011), emit(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9a4a').multiplyScalar(2) }), 'bar-back'))
  back.position.set(0, y0 + 0.004, 0)
  root.add(back)
  root.add(anchor('barFront', [0, y0 - 0.004, 0.012], [0, -0.7, 0.7]))
  root.add(anchor('barBack', [0, y0 + 0.01, -THICK - 0.012], [0, 0.1, -1]))
  // painel de toque
  root.add(rbox(0.09, 0.0012, 0.008, 0.0004, dark, 0, y0 + BAR_H + 0.0001, -0.003))
  // garra: sobre o topo, desce pela traseira do monitor
  root.add(rbox(0.05, 0.006, 0.07, 0.002, dark, 0, y0 - 0.003 + 0.0, -THICK / 2 - 0.01))
  root.add(rbox(0.05, 0.075, 0.008, 0.003, dark, 0, y0 - 0.04, -THICK - 0.008))
  // controle redondo na mesa, ao lado do teclado
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.02, 40), new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.4, metalness: 0.3 }))
  puck.position.set(-0.3, 0.01, 0.1)
  root.add(puck)
  const power = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0009, 8, 24), emit(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9a4a').multiplyScalar(1.6) }), 'bar-puck'))
  power.rotation.x = -Math.PI / 2
  power.position.set(-0.3, 0.0207, 0.1)
  root.add(power)
  markShadows(g)
  strip.castShadow = false
  back.castShadow = false
  return g
}

export const lightBar: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'lightBar',
  label: 'Barra de luz Quntis',
  kind: 'small',
  attachedTo: 'desk',
  footprint: { w: 0.45, d: 0.08 },
  defaultOn: true,
  solid: false,
  baseY: 0.75,
  materialSlots: [],
  build,
}
