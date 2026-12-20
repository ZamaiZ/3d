import * as THREE from 'three'
import { ROOM } from '../config'
import { getMaterial } from '../materials/library'
import { buildDoor, DOOR } from './door'
import { buildWindow, WINDOW } from './window'

const T = 0.12 // espessura das paredes (para fora do cômodo)

/** Parede com furo opcional. O shape fica em metros: u ao longo da parede, v para cima; a face de dentro é o topo da extrusão (+z local). */
function wall(len: number, hole?: { u: number; v: number; w: number; h: number }, mat = getMaterial('plaster')): THREE.Mesh {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.lineTo(len, 0)
  s.lineTo(len, ROOM.height)
  s.lineTo(0, ROOM.height)
  s.closePath()
  if (hole) {
    const p = new THREE.Path()
    p.moveTo(hole.u - hole.w / 2, hole.v)
    p.lineTo(hole.u + hole.w / 2, hole.v)
    p.lineTo(hole.u + hole.w / 2, hole.v + hole.h)
    p.lineTo(hole.u - hole.w / 2, hole.v + hole.h)
    p.closePath()
    s.holes.push(p)
  }
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }), mat)
  m.castShadow = m.receiveShadow = true
  return m
}

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  return m
}

/** Tomada ou interruptor: placa branca com o miolo mais escuro, na face interna da parede. */
function outlet(): THREE.Group {
  const g = new THREE.Group()
  const plate = new THREE.MeshStandardMaterial({ color: '#ecebe6', roughness: 0.45 })
  g.add(box(0.1, 0.07, 0.012, plate, 0, 0, 0.006))
  g.add(box(0.03, 0.03, 0.008, new THREE.MeshStandardMaterial({ color: '#2a2a2c', roughness: 0.6 }), 0, 0, 0.014))
  return g
}

export function roomBounds() {
  return { minX: 0, maxX: ROOM.width, minZ: 0, maxZ: ROOM.depth }
}

/**
 * Casca do cômodo: piso, teto, quatro paredes, rodapé, janela (direita), porta (atrás) e azulejo em X (esquerda).
 * Origem no canto frontal esquerdo do piso; x ao longo da frente, z ao longo da lateral.
 */
export function buildRoom(): THREE.Group {
  const room = new THREE.Group()
  room.name = 'room'
  const { width: W, depth: D, height: H } = ROOM

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), getMaterial('porcelain'))
  floor.name = 'floor'
  floor.rotation.x = -Math.PI / 2
  floor.position.set(W / 2, 0, D / 2)
  floor.receiveShadow = true
  room.add(floor)

  const ceilGeo = new THREE.PlaneGeometry(W, D)
  const uv = ceilGeo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W, uv.getY(i) * D)
  const ceiling = new THREE.Mesh(ceilGeo, getMaterial('ceiling'))
  ceiling.name = 'ceiling'
  ceiling.rotation.x = Math.PI / 2
  ceiling.position.set(W / 2, H, D / 2)
  ceiling.receiveShadow = true
  room.add(ceiling)

  // frente (z = 0): face interna voltada para +z
  const front = wall(W)
  front.name = 'wall-front'
  front.position.set(0, 0, -T)
  room.add(front)

  // trás (z = D): porta
  const back = wall(W, { u: DOOR.centerX, v: DOOR.step, w: DOOR.width, h: DOOR.height })
  back.name = 'wall-back'
  back.rotation.y = Math.PI
  back.position.set(W, 0, D + T)
  room.add(back)

  // esquerda (x = 0): u cresce para -z
  const left = wall(D)
  left.name = 'wall-left'
  left.rotation.y = Math.PI / 2
  left.position.set(-T, 0, D)
  room.add(left)

  // direita (x = W): janela, u = z
  const right = wall(D, { u: WINDOW.centerZ, v: WINDOW.sill, w: WINDOW.width, h: WINDOW.height })
  right.name = 'wall-right'
  right.rotation.y = -Math.PI / 2
  right.position.set(W + T, 0, 0)
  room.add(right)

  // rodapé cinza pintado
  const base = new THREE.Group()
  base.name = 'baseboard'
  const bm = getMaterial('baseboard')
  const bh = 0.08
  const bt = 0.014
  base.add(box(W, bh, bt, bm, W / 2, bh / 2, bt / 2))
  base.add(box(bt, bh, D, bm, bt / 2, bh / 2, D / 2))
  base.add(box(bt, bh, D, bm, W - bt / 2, bh / 2, D / 2))
  const doorL = DOOR.centerX - DOOR.width / 2 - 0.07
  const doorR = DOOR.centerX + DOOR.width / 2 + 0.07
  base.add(box(doorL, bh, bt, bm, doorL / 2, bh / 2, D - bt / 2))
  base.add(box(W - doorR, bh, bt, bm, (W + doorR) / 2, bh / 2, D - bt / 2))
  room.add(base)

  const win = buildWindow()
  win.position.set(W, WINDOW.sill + WINDOW.height / 2, WINDOW.centerZ)
  win.rotation.y = -Math.PI / 2
  room.add(win)

  const door = buildDoor()
  door.position.set(DOOR.centerX, 0, D)
  door.rotation.y = Math.PI
  room.add(door)

  // azulejo em X ao redor do guarda-roupa (parede da esquerda)
  const az = new THREE.Group()
  az.name = 'azulejo'
  const azW = 2.9
  const azH = 2.15
  const azGeo = new THREE.PlaneGeometry(azW, azH)
  const auv = azGeo.attributes.uv
  for (let i = 0; i < auv.count; i++) auv.setXY(i, auv.getX(i) * azW, auv.getY(i) * azH)
  const azMesh = new THREE.Mesh(azGeo, getMaterial('azulejoX'))
  azMesh.rotation.y = Math.PI / 2
  azMesh.position.set(0.006, azH / 2, 1.9)
  azMesh.receiveShadow = true
  az.add(azMesh)
  room.add(az)

  // tomadas e interruptor, nas posições vistas nas fotos (x, altura, z, rotação em Y)
  const places: [number, number, number, number][] = [
    [2.1, 0.45, 0, 0], // frente, à direita do travesseiro, na altura da cabeceira
    [2.6, 1.25, D, Math.PI], // parede da porta, à esquerda de quem olha de dentro (lado da mesa), com interruptor
    [W, 0.32, 1.41, -Math.PI / 2], // parede da direita, abaixo da janela, onde liga o ventilador
    [W, 0.5, 2.95, -Math.PI / 2], // parede da direita, sob a escrivaninha, entre as pernas
    [0, 0.95, 0.55, Math.PI / 2], // parede do guarda-roupa, sobre o azulejo, do lado da frente
  ]
  for (const [x, y, z, ry] of places) {
    const o = outlet()
    o.position.set(x, y, z)
    o.rotation.y = ry
    room.add(o)
  }
  return room
}
