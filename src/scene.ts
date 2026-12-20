import * as THREE from 'three'
import { buildLights, type Lights } from './lights'
import { buildRoom } from './room/buildRoom'

export type World = { scene: THREE.Scene; room: THREE.Group; lights: Lights; furnitureRoot: THREE.Group }

/** Monta a cena: cômodo, luzes e um grupo vazio onde entram os móveis. */
export function createWorld(renderer: THREE.WebGLRenderer): World {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0b0a09')
  const room = buildRoom()
  scene.add(room)
  const lights = buildLights(scene, renderer, 'noite')
  scene.add(lights.group)
  const furnitureRoot = new THREE.Group()
  furnitureRoot.name = 'furniture'
  scene.add(furnitureRoot)
  return { scene, room, lights, furnitureRoot }
}
