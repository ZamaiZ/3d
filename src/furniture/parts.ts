import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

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
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.max(rr, 0.0005)), mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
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
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true
  })
}
