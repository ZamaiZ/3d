import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** Menor dimensão maior (m) para uma peça projetar sombra. */
const SHADOW_MIN = 0.1

const boxCache = new Map<string, THREE.BufferGeometry>()
/**
 * Geometria de caixa arredondada compartilhada: peças iguais (gavetas, teclas, pés) reusam a mesma.
 * Segmentos por tamanho do raio: quina de 1–2 mm não precisa de curva, e só raios grandes mostram facetas.
 */
function roundedBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}|${r.toFixed(4)}`
  let g = boxCache.get(key)
  if (!g) {
    const seg = r < 0.003 ? 1 : r < 0.012 ? 2 : 3
    g = new RoundedBoxGeometry(w, h, d, seg, r)
    g.userData.shared = true
    boxCache.set(key, g)
  }
  return g
}

/** Caixa com quinas arredondadas: nada de aresta viva, é o que tira o ar de "CG". */
export function rbox(
  w: number,
  h: number,
  d: number,
  r: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  name?: string,
): THREE.Mesh {
  const rr = Math.max(Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4), 0.0005)
  const m = new THREE.Mesh(roundedBox(w, h, d, rr), mat)
  m.position.set(x, y, z)
  m.receiveShadow = true
  m.castShadow = Math.max(w, h, d) >= SHADOW_MIN // parafusos, teclas e puxadores não projetam: só custam passes de sombra
  if (name) m.name = name
  return m
}

const metal = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.9, roughness: 0.28 })

/** Puxador prateado em barra, saindo da frente (+z) da peça. */
export function handle(x: number, y: number, z: number, vertical = false, len = 0.09): THREE.Mesh {
  const m = rbox(vertical ? 0.014 : len, vertical ? len : 0.014, 0.02, 0.006, metal, x, y, z)
  return m
}

export function markShadows(g: THREE.Object3D) {
  const size = new THREE.Vector3()
  g.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    o.receiveShadow = true
    mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox()
    mesh.geometry.boundingBox!.getSize(size)
    o.castShadow = Math.max(size.x * o.scale.x, size.y * o.scale.y, size.z * o.scale.z) >= SHADOW_MIN
  })
}

/**
 * Marca um material como emissor de um canal de luz (`kb-keys`, `monitor-screen`…): o gerenciador de iluminação
 * liga, apaga e tinge o brilho dele sem reconstruir o móvel.
 */
export function emit<T extends THREE.Material>(m: T, channel: string): T {
  m.userData.emit = channel
  return m
}

/** Ponto de luz dentro do móvel: posição e direção (+z local do ponto) onde o gerenciador de iluminação coloca luz, halo e feixe. */
export function anchor(name: string, pos: [number, number, number], dir: [number, number, number] = [0, 0, 1]): THREE.Object3D {
  const a = new THREE.Object3D()
  a.name = `anchor:${name}`
  a.position.set(...pos)
  a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...dir).normalize())
  return a
}
