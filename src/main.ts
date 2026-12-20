import * as THREE from 'three'
import { createCameraRig } from './camera'
import { materialSheet } from './debug'
import { createEditor } from './editor/editor'
import { defaultLayout, loadFromStorage, parseLayout, saveToStorage, serializeLayout, type LayoutState } from './editor/layout'
import { mountPanel } from './editor/panel'
import './editor/panel.css'
import { createComposer } from './post'
import { createRenderer } from './renderer'
import { applyFinishes, loadFinishes, saveFinishes, type Finishes } from './room/finishes'
import { createWorld } from './scene'

const canvas = document.getElementById('app') as HTMLCanvasElement
const renderer = createRenderer(canvas)

if (renderer) {
  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 50)
  if (new URLSearchParams(location.search).get('debug') === 'materials') {
    const scene = new THREE.Scene()
    materialSheet(scene, camera)
    renderer.setAnimationLoop(() => renderer.render(scene, camera))
  } else {
    const world = createWorld(renderer)
    const rig = createCameraRig(camera, canvas, world.room.getObjectByName('ceiling') ?? undefined)
    const post = createComposer(renderer, world.scene, camera, 'media')

    let finishes: Finishes = loadFinishes(localStorage)
    applyFinishes(world.room, finishes)

    let saveTimer = 0
    const persist = (l: LayoutState) => {
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => saveToStorage(l, localStorage), 300)
    }
    const editor = createEditor({
      scene: world.scene,
      root: world.furnitureRoot,
      camera,
      dom: canvas,
      rig,
      layout: loadFromStorage(localStorage),
      onDirty: () => (renderer.shadowMap.needsUpdate = true),
      onChange: (l) => {
        persist(l)
        panel.refresh()
      },
    })
    const panel = mountPanel(document.getElementById('panel')!, {
      layout: editor.getLayout,
      finishes: () => finishes,
      setFinishes(f) {
        finishes = f
        applyFinishes(world.room, f)
        saveFinishes(f, localStorage)
        renderer.shadowMap.needsUpdate = true
      },
      setOn: editor.setOn,
      setMaterial: editor.setMaterial,
      select: editor.select,
      reset() {
        editor.setLayout(defaultLayout())
        persist(editor.getLayout())
        panel.refresh()
      },
      setQuality(q) {
        post.setQuality(q)
        world.lights.setQuality(q)
        renderer.shadowMap.needsUpdate = true
      },
      setLight(m) {
        world.lights.setMode(m)
        renderer.shadowMap.needsUpdate = true
      },
      setPreset: rig.setPreset,
      setCameraMode: rig.setMode,
      exportJson: () => serializeLayout(editor.getLayout()),
      importJson(json) {
        editor.setLayout(parseLayout(json))
        persist(editor.getLayout())
        panel.refresh()
      },
    })
    editor.onSelect(panel.highlight)

    const resize = () => {
      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()
      post.setSize(window.innerWidth, window.innerHeight)
    }
    window.addEventListener('resize', resize)
    resize()
    ;(window as unknown as { __quarto: unknown }).__quarto = { world, rig, post, camera, editor }
    const clock = new THREE.Clock()
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1)
      rig.update(dt)
      post.render(dt)
    })
  }
}
