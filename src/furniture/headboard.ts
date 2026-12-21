import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'
import { anchor, emit, markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

// Cabeceira Bariloche Flex Regulável Casal/Queen com mesas (cinamomo / off white): 233 L × 120 A × 14,2 P cm.
// Painel ripado central suspenso sobre dois pés, painéis laterais mais baixos e dois criados-mudos com gaveta off white e nicho aberto.
export const HEADBOARD_W = 2.33
export const HEADBOARD_H = 1.2
export const HEADBOARD_D = 0.142

const W = HEADBOARD_W
const H = HEADBOARD_H
const D = HEADBOARD_D
const ZB = -D / 2 // face de trás (encosta na parede)
const TB = 0.018 // espessura das chapas de MDP

// painel ripado central
const RIP_W = 1.5
const RIP_BOTTOM = 0.52 // abaixo dele fica o vão por onde passa a base da cama
const SLATS = 24
// painéis laterais
const SIDE_TOP = 1.09
const SIDE_IN = RIP_W / 2 // começam onde termina o ripado
const SIDE_OUT = W / 2 - 0.054 // e acabam um pouco antes da borda dos criados
// criado-mudo
const NS_W = 0.47 // o vão entre os criados (1,39 m) recebe a cama de casal de 1,38 m
const NS_TOP = 0.525
const NS_BOTTOM = 0.012
const NS_FRONT = D / 2
const NS_BACK = ZB + TB // a frente do painel de fundo
const NS_D = NS_FRONT - NS_BACK
/** Onde o abajur senta no tampo do criado direito (coordenadas locais da cabeceira), um pouco à frente do centro. */
export const HEADBOARD_NS = { x: W / 2 - NS_W / 2, z: (NS_BACK + NS_FRONT) / 2 + 0.02, topY: NS_TOP }

function build(slots: Record<string, MaterialId>): THREE.Group {
  const wood = getMaterial(slots.body ?? 'cinnamonWood')
  const front = getMaterial(slots.front ?? 'offWhiteMatte')
  const inner = new THREE.MeshStandardMaterial({ color: '#2a1810', roughness: 0.9 })
  const g = new THREE.Group()
  g.name = 'headboard'

  // ---- painel ripado: fundo + 24 ripas de dois relevos alternados ----
  const ripH = H - RIP_BOTTOM
  const ripY = RIP_BOTTOM + ripH / 2
  g.add(rbox(RIP_W, ripH, TB, 0.003, wood, 0, ripY, ZB + TB / 2, 'ripado-fundo'))
  const pitch = RIP_W / SLATS
  for (let i = 0; i < SLATS; i++) {
    const wide = i % 2 === 0
    const w = wide ? 0.046 : 0.03
    const d = wide ? 0.044 : 0.028
    g.add(rbox(w, ripH, d, 0.004, wood, -RIP_W / 2 + pitch * (i + 0.5), ripY, ZB + TB + d / 2, 'ripa'))
  }

  // ---- faixa de LED atrás da cabeceira (entre ela e a parede): só se vê o brilho que lava a parede ----
  const ledMat = emit(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc98a').multiplyScalar(2) }), 'strip')
  const stripZ = ZB - 0.004
  g.add(new THREE.Mesh(new THREE.BoxGeometry(RIP_W, 0.012, 0.006), ledMat).translateX(0).translateY(H - 0.01).translateZ(stripZ))
  for (const s of [-1, 1]) g.add(new THREE.Mesh(new THREE.BoxGeometry(SIDE_OUT - SIDE_IN, 0.012, 0.006), ledMat).translateX(s * (SIDE_IN + (SIDE_OUT - SIDE_IN) / 2)).translateY(SIDE_TOP - 0.01).translateZ(stripZ))
  g.add(anchor('strip', [0, H + 0.005, stripZ], [0, 1, -0.35]))

  // ---- pés do painel central (descem até o chão) ----
  for (const s of [-1, 1]) g.add(rbox(0.12, RIP_BOTTOM, 0.06, 0.004, wood, s * 0.6, RIP_BOTTOM / 2, ZB + 0.03, 'pe'))

  for (const s of [-1, 1]) {
    // ---- painel lateral liso, atrás do criado ----
    const sideW = SIDE_OUT - SIDE_IN
    g.add(rbox(sideW, SIDE_TOP, TB, 0.003, wood, s * (SIDE_IN + sideW / 2), SIDE_TOP / 2, ZB + TB / 2, 'lateral'))

    // ---- criado-mudo ----
    const cx = s * (W / 2 - NS_W / 2)
    const zc = (NS_BACK + NS_FRONT) / 2
    const bodyH = NS_TOP - NS_BOTTOM
    const iw = NS_W - 2 * TB // vão entre as laterais
    // fundo, laterais, tampo, tábua de baixo e divisória sob a gaveta
    g.add(rbox(NS_W, bodyH, 0.01, 0.002, wood, cx, NS_BOTTOM + bodyH / 2, NS_BACK + 0.005, 'criado-fundo'))
    for (const t of [-1, 1]) g.add(rbox(TB, bodyH, NS_D, 0.003, wood, cx + t * (NS_W / 2 - TB / 2), NS_BOTTOM + bodyH / 2, zc, 'criado-lado'))
    g.add(rbox(NS_W, 0.025, NS_D, 0.004, wood, cx, NS_TOP - 0.0125, zc, 'criado-tampo'))
    g.add(rbox(iw, 0.028, NS_D + 0.006, 0.004, wood, cx, NS_BOTTOM + 0.014, zc + 0.003, 'criado-base'))
    g.add(rbox(iw, 0.018, NS_D - 0.01, 0.003, wood, cx, 0.27, zc - 0.005, 'criado-divisoria'))
    // caixa da gaveta por trás da frente (evita ver através) e a própria frente off white
    g.add(rbox(iw - 0.004, 0.2, NS_D - 0.03, 0.002, inner, cx, 0.385, zc - 0.015, 'gaveta-corpo'))
    g.add(rbox(0.41, 0.19, TB, 0.004, front, cx, 0.38, NS_FRONT - TB / 2, 'gaveta-frente'))
    // puxador em barra de madeira, afastado da frente por dois calços
    for (const t of [-1, 1]) g.add(rbox(0.02, 0.016, 0.016, 0.003, wood, cx + t * 0.105, 0.38, NS_FRONT + 0.006, 'puxador-calco'))
    g.add(rbox(0.24, 0.016, 0.012, 0.004, wood, cx, 0.38, NS_FRONT + 0.016, 'puxador'))
  }

  markShadows(g)
  return g
}

export const headboard: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'headboard',
  label: 'Cabeceira Bariloche com criados (233 cm)',
  kind: 'main',
  footprint: { w: W, d: D },
  attachedTo: 'bed', // acompanha a cama que estiver ligada
  defaultOn: true,
  solid: false,
  baseY: 0,
  materialSlots: [
    { slot: 'body', label: 'Madeira', allowed: ['cinnamonWood', 'pine', 'honeyWood', 'whiteLacquer'], current: 'cinnamonWood' },
    { slot: 'front', label: 'Gaveta', allowed: ['offWhiteMatte', 'whiteLacquer', 'cinnamonWood', 'pine'], current: 'offWhiteMatte' },
  ],
  build,
}
