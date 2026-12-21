import * as THREE from 'three'
import { canvasTex, wallpaper } from './canvas'
import { PAD_T } from './peripherals'
import { anchor, emit, markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

/** ASUS TUF VG34WQML5A: 80,78 × 54,06 × 25 cm com o pé; painel de 36,39 cm de altura, 11,1 cm de profundidade. */
const W = 0.8078
const PANEL_H = 0.3639
const PANEL_Y = 0.5406 - PANEL_H // base do painel: 17,67 cm do tampo
export const R = 1.5 // curvatura 1500R
export const THICK = 0.057
const ARC = W / R
export const SHIFT_Z = -0.0125 // centra a pegada (pé até a frente, coluna atrás)

function body(): THREE.Mesh {
  // setor anular (vista de cima) extrudado na altura do painel: frente côncava, fundo convexo
  const s = new THREE.Shape()
  const pt = (rad: number, a: number): [number, number] => [rad * Math.sin(a), -(R - rad * Math.cos(a))] // y da shape = −z do mundo
  const n = 36
  const inner = Array.from({ length: n + 1 }, (_, i) => pt(R, -ARC / 2 + (ARC * i) / n))
  const outer = Array.from({ length: n + 1 }, (_, i) => pt(R + THICK, ARC / 2 - (ARC * i) / n))
  s.moveTo(...inner[0])
  for (const p of inner.slice(1)) s.lineTo(...p)
  for (const p of outer) s.lineTo(...p)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: PANEL_H - 0.012, bevelEnabled: true, bevelSize: 0.005, bevelOffset: -0.005, bevelThickness: 0.006, bevelSegments: 3, curveSegments: 4 })
  geo.rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#111113', roughness: 0.5, metalness: 0.05 }))
  m.position.y = PANEL_Y + 0.006
  return m
}

function screen(): THREE.Mesh {
  const borderSide = 0.007
  const chin = 0.0225
  const top = 0.007
  const sw = W - borderSide * 2
  const sh = PANEL_H - chin - top
  const tex = canvasTex('asus-screen', 1376, 576, (c, w, h) => {
    wallpaper(c, w, h, '#06080f', '#101830', 'rgba(60,110,255,0.35)')
    c.fillStyle = 'rgba(255,255,255,0.08)'
    c.fillRect(w * 0.04, h * 0.08, w * 0.12, 4)
  })
  tex.wrapS = THREE.RepeatWrapping
  tex.repeat.x = -1
  tex.offset.x = 1
  const arc = sw / (R - 0.001)
  // cilindro aberto com o centro da curva à frente; visto de dentro, por isso BackSide
  const geo = new THREE.CylinderGeometry(R - 0.001, R - 0.001, sh, 48, 1, true, Math.PI - arc / 2, arc)
  const m = new THREE.Mesh(
    geo,
    emit(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.85, roughness: 0.2, side: THREE.BackSide }), 'monitor-screen'),
  )
  m.position.set(0, PANEL_Y + chin + sh / 2, R)
  return m
}

function monitor(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'monitor'
  const root = new THREE.Group()
  root.position.set(0, PAD_T, SHIFT_Z)
  g.add(root)
  const plastic = new THREE.MeshStandardMaterial({ color: '#121214', roughness: 0.62 })
  root.add(body(), screen())
  root.add(anchor('screen', [0, PANEL_Y + 0.19, 0.03], [0, -0.15, 1]))
  // logotipo pequeno e botão sob o queixo
  root.add(rbox(0.026, 0.0035, 0.001, 0.0008, new THREE.MeshStandardMaterial({ color: '#8f9399', metalness: 0.9, roughness: 0.4 }), 0, PANEL_Y + 0.0105, 0.0012))
  root.add(rbox(0.012, 0.004, 0.006, 0.002, plastic, 0.05, PANEL_Y - 0.002, -0.02))
  // pé: coluna com tampa de cabos atrás do painel + dois braços em V
  root.add(rbox(0.072, 0.29, 0.04, 0.008, plastic, 0, 0.18, -THICK - 0.04, 'column'))
  root.add(rbox(0.05, 0.2, 0.006, 0.002, new THREE.MeshStandardMaterial({ color: '#0c0c0e', roughness: 0.7 }), 0, 0.2, -THICK - 0.0625))
  root.add(rbox(0.1, 0.034, 0.085, 0.012, plastic, 0, 0.026, -THICK - 0.04, 'hub'))
  const zBack = -THICK - 0.04
  const zFront = 0.125
  const span = 0.3
  for (const s of [-1, 1]) {
    const dx = s * span
    const dz = zFront - zBack
    const len = Math.hypot(dx, dz)
    const leg = rbox(0.034, 0.012, len, 0.004, plastic, dx / 2, 0.006, zBack + dz / 2, 'foot')
    leg.rotation.y = Math.atan2(dx, dz)
    root.add(leg)
    // ponta chanfrada
    const tip = rbox(0.04, 0.014, 0.03, 0.005, plastic, dx, 0.007, zFront)
    tip.rotation.y = Math.atan2(dx, dz) + s * 0.5
    root.add(tip)
  }
  markShadows(g)
  return g
}

export const monitorAsus: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'monitor',
  label: 'Monitor ASUS 34" curvo',
  kind: 'small',
  attachedTo: 'desk',
  footprint: { w: 0.81, d: 0.25 },
  defaultOn: true,
  solid: false,
  baseY: 0.75,
  materialSlots: [],
  build: monitor,
}
