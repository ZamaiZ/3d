import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { QUALITY, ROOM, type QualityName } from './config'
import { kelvinColor } from './lighting/state'

export type LightMode = 'noite' | 'dia'

export type Lights = {
  group: THREE.Group
  setMode(m: LightMode): void
  /** Lâmpada do teto: liga/desliga, nível (0 a 1) e temperatura em K. */
  setCeiling(c: { on: boolean; level: number; kelvin: number }): void
  /** Onde fica a lâmpada (para o halo). */
  ceilingPos: THREE.Vector3
  setQuality(q: QualityName): void
}

/**
 * Luz do quarto: lâmpada de teto (ponto, ~2700 K, sombras suaves), luz da janela (direcional, forte só de dia),
 * um ambiente gerado por código (RoomEnvironment) para reflexos discretos e um preenchimento fraco.
 */
export function buildLights(scene: THREE.Scene, renderer: THREE.WebGLRenderer, mode: LightMode = 'noite'): Lights {
  const group = new THREE.Group()
  group.name = 'lights'

  const CEILING_MAX = 14
  const lamp = new THREE.PointLight('#ffd9a8', 0, 0, 2)
  lamp.position.set(ROOM.width / 2, ROOM.height - 0.16, ROOM.depth / 2)
  lamp.castShadow = true
  lamp.shadow.bias = -0.0006
  lamp.shadow.normalBias = 0.02
  lamp.shadow.radius = 9 // sombra bem difusa: a luz do teto é de ambiente, não de holofote
  lamp.shadow.blurSamples = 16
  lamp.shadow.camera.near = 0.1
  lamp.shadow.camera.far = 8
  group.add(lamp)

  // luminária: base branca e bulbo que brilha (o bloom pega aqui)
  const fixture = new THREE.Group()
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.07, 0.03, 24),
    new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.5 }),
  )
  base.position.y = ROOM.height - 0.015
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 24, 16),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d6').multiplyScalar(6) }),
  )
  bulb.position.y = ROOM.height - 0.08
  fixture.add(base, bulb)
  fixture.position.set(ROOM.width / 2, 0, ROOM.depth / 2)
  group.add(fixture)

  // luz que entra pela janela (direita, x = 3,5)
  const win = new THREE.DirectionalLight('#cfe0ff', 0)
  win.position.set(ROOM.width + 6, 4.2, 1.9)
  win.target.position.set(1.2, 0.4, 1.9)
  win.castShadow = true
  win.shadow.bias = -0.0004
  win.shadow.normalBias = 0.02
  win.shadow.radius = 4
  const sc = win.shadow.camera
  sc.left = -4
  sc.right = 4
  sc.top = 4
  sc.bottom = -4
  sc.near = 0.5
  sc.far = 16
  group.add(win, win.target)

  const fill = new THREE.HemisphereLight('#c8d0ff', '#4a3f35', 0.12)
  group.add(fill)

  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  pmrem.dispose()

  const setMode = (m: LightMode) => {
    if (m === 'noite') {
      win.intensity = 0
      scene.environmentIntensity = 0.1
      fill.intensity = 0.1
    } else {
      win.intensity = 2.6
      win.color.set('#fff4e0')
      scene.environmentIntensity = 0.25
      fill.intensity = 0.2
    }
  }
  const setCeiling = (c: { on: boolean; level: number; kelvin: number }) => {
    const p = c.on ? c.level : 0
    kelvinColor(c.kelvin, lamp.color)
    lamp.intensity = CEILING_MAX * p
    const glowCol = kelvinColor(c.kelvin).multiplyScalar(c.on ? 0.6 + 4 * c.level : 0.25)
    ;(bulb.material as THREE.MeshBasicMaterial).color.copy(glowCol)
  }
  const setQuality = (q: QualityName) => {
    const s = QUALITY[q].shadowMapSize
    for (const l of [lamp, win]) {
      l.shadow.mapSize.set(s, s)
      l.shadow.map?.dispose()
      l.shadow.map = null
    }
  }
  setMode(mode)
  setCeiling({ on: true, level: 0.24, kelvin: 3200 })
  setQuality('media')
  return { group, setMode, setCeiling, ceilingPos: lamp.position, setQuality }
}
