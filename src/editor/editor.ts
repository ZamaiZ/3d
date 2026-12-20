import * as THREE from 'three'
import type { CameraRig } from '../camera'
import { FURNITURE } from '../furniture/registry'
import type { FurnitureDef } from '../furniture/types'
import type { MaterialId } from '../materials/library'
import type { LayoutState } from './layout'
import { clampToRoom, resolvePlacement, snap, stepRotation, type Placed } from './placement'

const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)

/** Ponto do piso (ou de um plano na altura `y`) sob o cursor em coordenadas normalizadas; null se o raio não bate. */
export function pickAtFloor(ndc: { x: number; y: number }, camera: THREE.Camera, y = 0): { x: number; z: number } | null {
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera)
  const plane = y === 0 ? FLOOR : new THREE.Plane(new THREE.Vector3(0, 1, 0), -y)
  const hit = ray.ray.intersectPlane(plane, new THREE.Vector3())
  return hit ? { x: hit.x, z: hit.z } : null
}

export type EditorApi = {
  getLayout(): LayoutState
  setLayout(l: LayoutState): void
  select(id: string | null): void
  setOn(id: string, on: boolean): void
  setMaterial(id: string, slot: string, m: MaterialId): void
  onSelect(cb: (id: string | null) => void): void
  dispose(): void
}

export function createEditor(opts: {
  scene: THREE.Scene
  root: THREE.Group
  camera: THREE.PerspectiveCamera
  dom: HTMLElement
  rig: CameraRig
  layout: LayoutState
  onChange(s: LayoutState): void
  /** Chamado sempre que algo se move, aparece ou some: é a hora de refazer as sombras. */
  onDirty?(): void
}): EditorApi {
  const { scene, root, camera, dom, rig } = opts
  let layout = opts.layout
  let selected: string | null = null
  const objects = new Map<string, THREE.Group>()
  const selectCbs: ((id: string | null) => void)[] = []
  const helper = new THREE.BoxHelper(new THREE.Object3D(), 0xffc857)
  helper.visible = false
  scene.add(helper)

  const def = (id: string): FurnitureDef => FURNITURE.find((f) => f.id === id)!
  /** Visível se está ligado e, quando acompanha outro móvel (monitor na escrivaninha), se o móvel-pai também está. */
  const visible = (id: string): boolean => {
    if (!layout.items[id].on) return false
    const parent = def(id).attachedTo
    return parent ? visible(parent) : true
  }
  const attachments = (id: string) => FURNITURE.filter((f) => f.attachedTo === id)

  function place(id: string) {
    const o = objects.get(id)
    const it = layout.items[id]
    if (!o) return
    o.position.set(it.x, def(id).baseY, it.z)
    o.rotation.y = it.rotY
    o.visible = visible(id)
    opts.onDirty?.()
  }

  function build(id: string) {
    const old = objects.get(id)
    if (old) root.remove(old)
    const d = def(id)
    const o = d.build(layout.items[id].materials)
    o.userData.furnitureId = id
    root.add(o)
    objects.set(id, o)
    place(id)
  }

  function refreshAll() {
    for (const f of FURNITURE) build(f.id)
    updateHelper()
  }

  function updateHelper() {
    const o = selected ? objects.get(selected) : null
    if (o && o.visible) {
      helper.setFromObject(o)
      helper.visible = true
    } else helper.visible = false
  }

  function placedSolids(): Placed[] {
    return FURNITURE.filter((f) => f.solid && visible(f.id)).map((f) => ({
      id: f.id,
      footprint: f.footprint,
      placement: { x: layout.items[f.id].x, z: layout.items[f.id].z, rotY: layout.items[f.id].rotY },
    }))
  }

  function move(id: string, desired: { x: number; z: number; rotY: number }) {
    const d = def(id)
    const it = layout.items[id]
    const self: Placed = { id, footprint: d.footprint, placement: { x: it.x, z: it.z, rotY: it.rotY } }
    const next = d.solid ? resolvePlacement(desired, self, placedSolids()) : clampToRoom(desired, d.footprint)
    const old = { x: it.x, z: it.z, rotY: it.rotY }
    it.x = next.x
    it.z = next.z
    it.rotY = next.rotY
    // quem acompanha o móvel (computador na escrivaninha) sofre a mesma translação e rotação, em torno do centro dele
    const dRot = next.rotY - old.rotY
    const c = Math.cos(dRot)
    const s = Math.sin(dRot)
    for (const child of attachments(id)) {
      const ci = layout.items[child.id]
      const rx = ci.x - old.x
      const rz = ci.z - old.z
      ci.x = next.x + rx * c + rz * s
      ci.z = next.z - rx * s + rz * c
      ci.rotY = (((ci.rotY + dRot) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
      place(child.id)
    }
    place(id)
    updateHelper()
  }

  const emit = () => opts.onChange(layout)
  const select = (id: string | null) => {
    selected = id
    updateHelper()
    selectCbs.forEach((cb) => cb(id))
  }

  // ---- arrastar ----
  let drag: { id: string; dx: number; dz: number; shift: boolean } | null = null
  const ndcOf = (e: PointerEvent) => {
    const r = dom.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }
  }
  const idAt = (ndc: { x: number; y: number }): string | null => {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera)
    const targets = [...objects.values()].filter((o) => o.visible)
    const hit = ray.intersectObjects(targets, true)[0]
    if (!hit) return null
    let o: THREE.Object3D | null = hit.object
    while (o && !o.userData.furnitureId) o = o.parent
    return (o?.userData.furnitureId as string | undefined) ?? null
  }

  const onDown = (e: PointerEvent) => {
    if (rig.mode !== 'orbita' || e.button !== 0) return
    const ndc = ndcOf(e)
    const id = idAt(ndc)
    select(id)
    if (!id) return
    const p = pickAtFloor(ndc, camera, def(id).baseY)
    if (!p) return
    const it = layout.items[id]
    drag = { id, dx: it.x - p.x, dz: it.z - p.z, shift: e.shiftKey }
    rig.orbit.enabled = false
    dom.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (!drag) return
    const p = pickAtFloor(ndcOf(e), camera, def(drag.id).baseY)
    if (!p) return
    let x = p.x + drag.dx
    let z = p.z + drag.dz
    if (!e.shiftKey) {
      x = snap(x, 0.05)
      z = snap(z, 0.05)
    }
    move(drag.id, { x, z, rotY: layout.items[drag.id].rotY })
  }
  const onUp = (e: PointerEvent) => {
    if (!drag) return
    drag = null
    rig.orbit.enabled = rig.mode === 'orbita'
    if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId)
    emit()
  }
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'SELECT') return
    if (!selected) return
    const it = layout.items[selected]
    if (e.code === 'KeyQ' || e.code === 'KeyE') {
      move(selected, { x: it.x, z: it.z, rotY: stepRotation(it.rotY, e.code === 'KeyE' ? 1 : -1) })
      emit()
    } else if (e.code === 'Delete' || e.code === 'Backspace') {
      it.on = false
      place(selected)
      updateHelper()
      emit()
      select(null)
    } else if (e.code === 'Escape') select(null)
  }
  dom.addEventListener('pointerdown', onDown)
  dom.addEventListener('pointermove', onMove)
  dom.addEventListener('pointerup', onUp)
  window.addEventListener('keydown', onKey)

  refreshAll()
  return {
    getLayout: () => layout,
    setLayout(l) {
      layout = l
      refreshAll()
    },
    select,
    setOn(id, on) {
      layout.items[id].on = on
      place(id)
      attachments(id).forEach((c) => place(c.id))
      updateHelper()
      emit()
    },
    setMaterial(id, slot, m) {
      layout.items[id].materials[slot] = m
      build(id)
      updateHelper()
      emit()
    },
    onSelect: (cb) => void selectCbs.push(cb),
    dispose() {
      dom.removeEventListener('pointerdown', onDown)
      dom.removeEventListener('pointermove', onMove)
      dom.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKey)
      scene.remove(helper)
    },
  }
}
