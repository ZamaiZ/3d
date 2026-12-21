import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js'
import { ROOM } from './config'

export type Preset = 'porta' | 'canto-mesa' | 'cima'
export type CameraMode = 'orbita' | 'primeira-pessoa'

const MARGIN = 0.18
const EYE_HEIGHT = 1.6

const PRESETS: Record<Preset, { pos: [number, number, number]; target: [number, number, number] }> = {
  // de quem está parado na porta olhando para dentro (como descrito no layout)
  porta: { pos: [1.75, 1.55, 3.45], target: [1.75, 1.05, 0.3] },
  'canto-mesa': { pos: [3.3, 1.65, 3.4], target: [0.6, 0.95, 1.0] },
  cima: { pos: [1.75, 2.72, 1.8], target: [1.75, 0, 1.8] },
}

export type CameraRig = {
  orbit: OrbitControls
  setPreset(id: Preset): void
  setMode(m: CameraMode): void
  update(dt: number): void
  readonly mode: CameraMode
  /** Mouse capturado no modo andar (Esc solta e mostra o cursor). */
  readonly locked: boolean
  /** Bloqueia as teclas Z e R da câmera (modo edição de posicionamento). */
  inputLocked: boolean
}

/** Órbita livre (padrão) ou primeira pessoa (WASD + mouse, clique para capturar). A câmera nunca sai do cômodo. */
export function createCameraRig(camera: THREE.PerspectiveCamera, dom: HTMLElement, ceiling?: THREE.Object3D): CameraRig {
  const orbit = new OrbitControls(camera, dom)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.08
  orbit.minDistance = 0.3
  orbit.maxDistance = 4.5
  orbit.maxPolarAngle = Math.PI * 0.92
  orbit.enableZoom = false // o scroll muda o campo de visão (zoom da lente), sem mover a câmera

  const FOV_MIN = 18
  const FOV_MAX = 90
  const FOV_HOME = camera.fov
  let fovTarget = camera.fov
  dom.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 33 : 1 // linhas → pixels
      // exponencial: cada passo é uma fração do FOV atual, então o zoom parece uniforme
      fovTarget = THREE.MathUtils.clamp(fovTarget * Math.exp((e.deltaY * unit) * 0.0012), FOV_MIN, FOV_MAX)
    },
    { passive: false },
  )
  dom.addEventListener('dblclick', (e) => {
    if (e.shiftKey) fovTarget = FOV_HOME
  })

  const fp = new PointerLockControls(camera, dom)
  const keys = new Set<string>()
  window.addEventListener('keydown', (e) => {
    keys.add(e.code)
    const tag = (e.target as HTMLElement)?.tagName
    const free = !rig.inputLocked && !e.ctrlKey && !e.metaKey && tag !== 'SELECT' && tag !== 'INPUT'
    if (e.code === 'KeyR' && !e.repeat && free) {
      fovTarget = FOV_HOME
      if (rig.mode === 'primeira-pessoa') camera.position.y = EYE_HEIGHT
    }
    if (e.code === 'KeyZ' && !e.repeat && free) rig.setMode(rig.mode === 'orbita' ? 'primeira-pessoa' : 'orbita')
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  dom.addEventListener('click', () => {
    if (rig.mode === 'primeira-pessoa' && !fp.isLocked) fp.lock()
  })

  const clampInside = () => {
    const p = camera.position
    p.x = THREE.MathUtils.clamp(p.x, MARGIN, ROOM.width - MARGIN)
    p.z = THREE.MathUtils.clamp(p.z, MARGIN, ROOM.depth - MARGIN)
    p.y = THREE.MathUtils.clamp(p.y, 0.15, ROOM.height - 0.1)
  }

  let mode: CameraMode = 'primeira-pessoa'
  orbit.enabled = false
  const rig: CameraRig = {
    orbit,
    get mode() {
      return mode
    },
    get locked() {
      return fp.isLocked
    },
    inputLocked: false,
    setPreset(id) {
      const pr = PRESETS[id]
      rig.setMode('orbita')
      camera.position.set(...pr.pos)
      orbit.target.set(...pr.target)
      orbit.update()
      if (ceiling) ceiling.visible = id !== 'cima'
    },
    setMode(m) {
      mode = m
      orbit.enabled = m === 'orbita'
      if (m === 'orbita') {
        if (fp.isLocked) fp.unlock()
        const dir = new THREE.Vector3()
        camera.getWorldDirection(dir)
        orbit.target.copy(camera.position).addScaledVector(dir, 1.5)
        orbit.update()
      } else {
        camera.position.y = EYE_HEIGHT
        if (ceiling) ceiling.visible = true
      }
    },
    update(dt) {
      if (Math.abs(camera.fov - fovTarget) > 0.01) {
        camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-12 * dt))
        camera.updateProjectionMatrix()
      }
      if (mode === 'orbita') {
        orbit.update()
      } else if (fp.isLocked) {
        // Q/E: desce e sobe a câmera (na órbita, Q/E giram o móvel selecionado)
        if (keys.has('KeyE')) camera.position.y += 0.9 * dt
        if (keys.has('KeyQ')) camera.position.y -= 0.9 * dt
      }
      if (mode !== 'orbita' && fp.isLocked) {
        const v = 1.6 * dt
        if (keys.has('KeyW') || keys.has('ArrowUp')) fp.moveForward(v)
        if (keys.has('KeyS') || keys.has('ArrowDown')) fp.moveForward(-v)
        if (keys.has('KeyA') || keys.has('ArrowLeft')) fp.moveRight(-v)
        if (keys.has('KeyD') || keys.has('ArrowRight')) fp.moveRight(v)
      }
      clampInside()
    },
  }
  rig.setPreset('porta')
  rig.setMode('primeira-pessoa')
  return rig
}
