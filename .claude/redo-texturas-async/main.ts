import * as THREE from 'three'
import { createCameraRig } from './camera'
import { materialSheet } from './debug'
import { createEditor } from './editor/editor'
import { defaultLayout, loadFromStorage, parseLayout, saveToStorage, serializeLayout, type LayoutState } from './editor/layout'
import { mountPanel } from './editor/panel'
import { createLighting } from './lighting/manager'
import { loadLighting } from './lighting/state'
import './editor/panel.css'
import { createComposer } from './post'
import { createFrameGate } from './frameGate'
import { createPerfOverlay } from './perf'
import { createRenderer, setShadowQuality } from './renderer'
import { applyFinishes, loadFinishes, saveFinishes, type Finishes } from './room/finishes'
import { bakeStatus, onBakeProgress, setBakeSlice } from './materials/pbr'
import { createWorld } from './scene'

/** Sombras são refeitas no máximo ~8×/s: o arrasto de um móvel gerava 6 passes de cubo por quadro. */
let invalidate: () => void = () => {}
let shadowTimer = 0
let shadowLast = 0
function markShadowsDirty(r: { shadowMap: { needsUpdate: boolean } }) {
  const wait = 120 - (performance.now() - shadowLast)
  if (wait <= 0) {
    shadowLast = performance.now()
    r.shadowMap.needsUpdate = true
  } else if (!shadowTimer) {
    shadowTimer = window.setTimeout(() => {
      shadowTimer = 0
      shadowLast = performance.now()
      r.shadowMap.needsUpdate = true
      invalidate()
    }, wait)
  }
}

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
    let panelReady = false
    const editor = createEditor({
      scene: world.scene,
      root: world.furnitureRoot,
      camera,
      dom: canvas,
      rig,
      layout: loadFromStorage(localStorage),
      onDirty: () => markShadowsDirty(renderer),
      onChange: (l) => {
        persist(l)
        if (panelReady) panel.refresh() // a migração do layout chama onChange antes de o painel existir
      },
    })
    const lighting = createLighting({
      scene: world.scene,
      root: world.furnitureRoot,
      renderer,
      lights: world.lights,
      store: localStorage,
      initial: loadLighting(localStorage),
      onDirty: () => markShadowsDirty(renderer),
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
      edit: editor.enterEdit,
      resetItem: editor.resetPosition,
      undo: editor.undo,
      redo: editor.redo,
      reset() {
        editor.setLayout(defaultLayout())
        persist(editor.getLayout())
        panel.refresh()
      },
      setQuality(q) {
        post.setQuality(q)
        world.lights.setQuality(q)
        lighting.setQuality(q)
        setShadowQuality(renderer, world.scene, q)
        renderer.shadowMap.needsUpdate = true
      },
      lighting: { state: lighting.getState, update: lighting.update, preset: lighting.applyPreset },
      setPreset: rig.setPreset,
      setCameraMode(m) {
        if (m !== 'orbita') editor.exitEdit() // o modo edição só existe em órbita
        rig.setMode(m)
      },
      exportJson: () => serializeLayout(editor.getLayout()),
      importJson(json) {
        editor.setLayout(parseLayout(json))
        persist(editor.getLayout())
        panel.refresh()
      },
    })
    panelReady = true
    editor.onSelect(panel.highlight)
    editor.onHistory(panel.setHistory)
    panel.setHistory(editor.canUndo(), editor.canRedo())

    const gate = createFrameGate({ camera, isAnimating: lighting.isAnimating, setScale: post.setScale })
    invalidate = gate.invalidate
    // qualquer entrada ou mudança de painel pode alterar a imagem: o próximo quadro é desenhado
    for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'wheel', 'input', 'change', 'click', 'dblclick'])
      window.addEventListener(ev, gate.invalidate, { passive: true, capture: true })

    // as texturas procedurais são assadas em segundo plano: uma cortina curta cobre os cinzas do começo
    const boot = document.createElement('div')
    boot.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#0b0a09;color:#e8e2d6;font:14px system-ui,sans-serif;z-index:50;transition:opacity .35s'
    document.body.appendChild(boot)
    let booting = true
    setBakeSlice(45) // com a cortina na frente não há o que desenhar: a CPU vai toda para as texturas
    const bootUpdate = (pending: number, total: number) => {
      boot.textContent = pending ? `Preparando materiais… ${Math.round(((total - pending) / Math.max(1, total)) * 100)}%` : ''
      gate.invalidate()
      if (!pending) {
        booting = false
        setBakeSlice(7)
        boot.style.opacity = '0'
        window.setTimeout(() => boot.remove(), 400)
        off()
      }
    }
    const off = onBakeProgress(bootUpdate)
    onBakeProgress(() => gate.invalidate()) // textura nova pronta (troca de material): redesenha
    {
      const st = bakeStatus()
      bootUpdate(st.pending, st.total)
    }

    const resize = () => {
      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()
      post.setSize(window.innerWidth, window.innerHeight)
      gate.invalidate()
    }
    window.addEventListener('resize', resize)
    resize()
    ;(window as unknown as { __quarto: unknown }).__quarto = { world, rig, post, camera, editor, lighting, renderer }
    const perf = new URLSearchParams(location.search).has('perf') ? createPerfOverlay(renderer) : null
    const clock = new THREE.Clock()
    let pending = 0 // tempo acumulado dos quadros não desenhados, para os efeitos de LED andarem na velocidade certa
    renderer.setAnimationLoop((now) => {
      const dt = Math.min(clock.getDelta(), 0.1)
      rig.update(dt)
      editor.frame()
      pending += dt
      if (booting || !gate.shouldRender(now)) return
      lighting.frame(pending)
      post.render(pending)
      pending = 0
      gate.rendered(now)
      perf?.tick()
    })
  }
}
