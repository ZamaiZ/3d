import * as THREE from 'three'
import { getMaterial, type MaterialId } from './materials/library'

const IDS: MaterialId[] = ['porcelain', 'plaster', 'ceiling', 'baseboard', 'pine', 'honeyWood', 'whiteLacquer', 'patchwork', 'aluminum', 'blackPlastic', 'fur', 'screen', 'azulejoX', 'blackMelamine', 'blackMetal', 'leatherBrown', 'leatherBlack', 'leatherTan', 'chrome', 'cinnamonWood', 'offWhiteMatte', 'suedeBlack']

/** Folha de amostras dos materiais (abrir com ?debug=materials). */
export function materialSheet(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  scene.background = new THREE.Color('#2a2a2e')
  scene.add(new THREE.HemisphereLight('#ffffff', '#555560', 1.1))
  const sun = new THREE.DirectionalLight('#fff1dd', 2.2)
  sun.position.set(2, 3, 4)
  scene.add(sun)
  const cols = 5
  IDS.forEach((id, i) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), getMaterial(id))
    mesh.geometry.setAttribute('uv1', mesh.geometry.attributes.uv)
    mesh.position.set((i % cols) * 1.1 - 2.2, -Math.floor(i / cols) * 1.1 + 1.1, 0)
    mesh.rotation.set(0.35, -0.5, 0)
    scene.add(mesh)
  })
  camera.position.set(0, 0, 5.2)
  camera.lookAt(0, 0, 0)
}