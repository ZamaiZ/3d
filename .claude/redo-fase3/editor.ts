import * as THREE from 'three'
import type { CameraRig } from '../camera'
import { ROOM } from '../config'
import { FURNITURE } from '../furniture/registry'
import type { FurnitureDef } from '../furniture/types'
import type { MaterialId } from '../materials/library'
import { createEditHud, type HudAction, type HudField, type HudInfo } from './editHud'
import { createGizmo, type DragResult, type GizmoPart, type GizmoTarget } from './gizmo'
import { createHistory, diffSnapshots, type Snapshot } from './history'
import { SETUP_VERSION, type LayoutState } from './layout'
import { approach, magnet, nearestWall, overlaps, resolvePlacement, snap, stepRotation, wallGaps, type Placed } from './placement'

const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const TAU = Math.PI * 2
const norm = (a: number) => ((a % TAU) + TAU) % TAU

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
  /** Modo edição de posicionamento (gizmo + barra); Esc sai e devolve a câmera. */
  enterEdit(id: string): void
  exitEdit(): void
  /** Posição, giro e altura originais do móvel (desfazível). */
  resetPosition(id: string): void
  readonly editing: string | null
  undo(): void
  redo(): void
  canUndo(): boolean
  canRedo(): boolean
  onHistory(cb: (canUndo: boolean, canRedo: boolean) => void): void
  /** Chamar a cada quadro: tamanho do gizmo e rótulos de distância seguem a câmera. */
  frame(): void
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
  let editing: string | null = null
  let savedCam: { mode: 'orbita' | 'primeira-pessoa'; pos: THREE.Vector3; quat: THREE.Quaternion } | null = null
  const objects = new Map<string, THREE.Group>()
  const heights = new Map<string, number>()
  const selectCbs: ((id: string | null) => void)[] = []
  const histCbs: ((u: boolean, r: boolean) => void)[] = []
  const helper = new THREE.BoxHelper(new THREE.Object3D(), 0xffc857)
  helper.visible = false
  scene.add(helper)
  const history = createHistory(200)
  const gizmo = createGizmo(scene, camera)

  const def = (id: string): FurnitureDef => FURNITURE.find((f) => f.id === id)!
  /** Móvel a que `id` está preso. Se `attachedTo` é um grupo (as escrivaninhas), vale o membro que estiver ligado. */
  const parentOf = (id: string): string | undefined => {
    const t = def(id).attachedTo
    if (!t) return undefined
    const members = FURNITURE.filter((f) => f.group === t)
    if (!members.length) return t
    return (members.find((m) => layout.items[m.id].on) ?? members[0]).id
  }
  /** Visível se está ligado e, quando acompanha outro móvel (monitor na escrivaninha), se o móvel-pai também está. */
  const visible = (id: string): boolean => {
    if (!layout.items[id].on) return false
    const parent = parentOf(id)
    return parent ? visible(parent) : true
  }
  const attachments = (id: string) => FURNITURE.filter((f) => parentOf(f.id) === id)
  /** Altura de apoio: objetos presos a um grupo de escrivaninha ficam na altura do tampo daquela mesa. */
  const baseY = (id: string): number => {
    const d = def(id)
    const parent = parentOf(id)
    if (parent && d.attachedTo !== parent) return def(parent).surfaceY ?? d.baseY
    return d.baseY
  }
  /** Elevação máxima: o móvel não passa do teto. */
  const maxLift = (id: string) => Math.max(0, ROOM.height - baseY(id) - (heights.get(id) ?? 0))
  /** Mantém no máximo um membro ligado por grupo (layout importado ou salvo à mão). */
  function normalizeGroups() {
    const seen = new Set<string>()
    for (const f of FURNITURE) {
      if (!f.group || !layout.items[f.id].on) continue
      if (seen.has(f.group)) layout.items[f.id].on = false
      else seen.add(f.group)
    }
  }
  /** Põe quem acompanha o móvel nas posições previstas para ele (computador e gaveteiro sobre a mesa certa). */
  function applySlots(id: string) {
    const d = def(id)
    const it = layout.items[id]
    const c = Math.cos(it.rotY)
    const s = Math.sin(it.rotY)
    for (const [childId, [lx, lz]] of Object.entries(d.attachSlots ?? {})) {
      const ci = layout.items[childId]
      if (!ci) continue
      ci.x = it.x + lx * c + lz * s
      ci.z = it.z - lx * s + lz * c
      ci.y = it.y ?? 0
      ci.rotY = it.rotY
    }
  }

  function place(id: string) {
    const o = objects.get(id)
    const it = layout.items[id]
    if (!o) {
      // móvel desligado nunca é construído: só nasce na primeira vez que aparece (build() chama place de novo)
      if (visible(id)) build(id)
      return
    }
    o.position.set(it.x, baseY(id) + (it.y ?? 0), it.z)
    o.rotation.y = it.rotY
    o.visible = visible(id)
    opts.onDirty?.()
  }

  /** Libera a geometria de um móvel descartado (os materiais são compartilhados e ficam). */
  function discard(o: THREE.Object3D) {
    root.remove(o)
    o.traverse((c) => {
      const g = (c as THREE.Mesh).geometry
      if (g && !g.userData.shared) g.dispose() // caixas arredondadas vêm de um cache compartilhado
    })
  }
  const ensure = (id: string) => {
    if (!objects.has(id)) build(id)
  }

  function build(id: string) {
    const old = objects.get(id)
    if (old) discard(old)
    const d = def(id)
    const o = d.build(layout.items[id].materials)
    o.userData.furnitureId = id
    const box = new THREE.Box3().setFromObject(o)
    heights.set(id, Math.max(0.001, box.max.y))
    root.add(o)
    objects.set(id, o)
    place(id)
  }

  function refreshAll() {
    normalizeGroups()
    for (const f of FURNITURE) {
      const old = objects.get(f.id)
      if (old) discard(old)
      objects.delete(f.id)
      heights.delete(f.id)
    }
    for (const f of FURNITURE) if (visible(f.id)) build(f.id)
    updateHelper()
    refreshEdit()
  }

  function updateHelper() {
    const o = selected ? objects.get(selected) : null
    if (o && o.visible) {
      helper.setFromObject(o)
      helper.visible = !editing // no modo edição o gizmo e a área no piso já marcam o móvel
    } else helper.visible = false
  }

  const heightOf = (id: string) => heights.get(id) ?? 1
  /** Tapete e afins (menos de 4 cm de altura) se pisam: nada colide com eles. */
  const isFlat = (id: string) => heightOf(id) < 0.04
  /** Quem pode barrar quem: itens sobre a mesa só colidem entre si (mesma mesa); nunca com o próprio pai. */
  function collidable(a: string, b: string): boolean {
    if (isFlat(a) || isFlat(b)) return false
    const pa = parentOf(a)
    const pb = parentOf(b)
    if (pa === b || pb === a) return false
    if (pa || pb) return pa === pb
    return true
  }
  /** Caixa do móvel no mundo (pegada girada + faixa de altura), opcionalmente numa posição hipotética. */
  function placedOf(id: string, over: { x?: number; z?: number; rotY?: number; y?: number } = {}): Placed {
    const it = layout.items[id]
    const y0 = baseY(id) + (over.y ?? it.y)
    return {
      id,
      footprint: def(id).footprint,
      placement: { x: over.x ?? it.x, z: over.z ?? it.z, rotY: over.rotY ?? it.rotY },
      y0,
      y1: y0 + heightOf(id),
    }
  }
  /** Móveis que barram `id`. Quem já se sobrepõe a ele hoje fica de fora: um par que já nasceu encostado não o prende. */
  function collidersOf(id: string): Placed[] {
    const me = placedOf(id)
    return FURNITURE.filter((f) => f.id !== id && visible(f.id) && collidable(id, f.id))
      .map((f) => placedOf(f.id))
      .filter((o) => !overlaps(me, o))
  }

  /** Move o móvel (e quem acompanha). Devolve true se algo o impediu de chegar exatamente onde se pediu. */
  function move(id: string, desired: { x: number; z: number; rotY: number; y?: number }): boolean {
    const it = layout.items[id]
    const others = collidersOf(id)
    let y = desired.y === undefined ? it.y : Math.min(Math.max(desired.y, 0), maxLift(id))
    const compute = (yy: number) => {
      const self = placedOf(id, { y: yy })
      let n = resolvePlacement(desired, self, others)
      // sem espaço no destino: encosta no obstáculo em vez de ficar parado
      if (Math.abs(n.x - it.x) < 1e-6 && Math.abs(n.z - it.z) < 1e-6 && (Math.abs(desired.x - it.x) > 1e-4 || Math.abs(desired.z - it.z) > 1e-4)) {
        const near = approach({ x: desired.x, z: desired.z, rotY: n.rotY }, self, others)
        if (Math.abs(near.x - it.x) > 1e-6 || Math.abs(near.z - it.z) > 1e-6) n = near
      }
      return n
    }
    let next = compute(y)
    // subir/descer não pode enfiar o móvel dentro de outro
    if (Math.abs(y - it.y) > 1e-6 && others.some((o) => overlaps(placedOf(id, { x: next.x, z: next.z, rotY: next.rotY, y }), o))) {
      y = it.y
      next = compute(y)
    }
    const old = { x: it.x, z: it.z, rotY: it.rotY, y: it.y }
    it.x = next.x
    it.z = next.z
    it.rotY = next.rotY
    const dy = y - old.y
    it.y = y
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
      ci.y += dy
      ci.rotY = norm(ci.rotY + dRot)
      place(child.id)
    }
    place(id)
    updateHelper()
    return Math.abs(next.x - desired.x) > 1e-4 || Math.abs(next.z - desired.z) > 1e-4 || (desired.y !== undefined && Math.abs(y - desired.y) > 1e-4)
  }

  const emit = () => opts.onChange(layout)

  // ---- histórico (desfazer/refazer) ----
  const allIds = () => FURNITURE.map((f) => f.id)
  const affected = (id: string) => [id, ...attachments(id).map((a) => a.id)]
  const capture = (ids: string[]): Snapshot =>
    Object.fromEntries(ids.map((id) => [id, { x: layout.items[id].x, z: layout.items[id].z, y: layout.items[id].y ?? 0, rotY: layout.items[id].rotY, on: layout.items[id].on }]))
  let tx: { label: string; ids: string[]; before: Snapshot } | null = null
  let txTimer = 0
  const histChanged = () => {
    hud.setHistory(history.canUndo(), history.canRedo())
    histCbs.forEach((cb) => cb(history.canUndo(), history.canRedo()))
  }
  function startTx(label: string, ids: string[]) {
    if (tx && tx.label === label && ids.every((i) => tx!.ids.includes(i))) return
    commitTx()
    tx = { label, ids, before: capture(ids) }
  }
  function commitTx() {
    window.clearTimeout(txTimer)
    if (!tx) return
    const d = diffSnapshots(tx.before, capture(tx.ids))
    if (d) {
      history.push({ label: tx.label, ...d })
      histChanged()
    }
    tx = null
  }
  /** Passo que se fecha sozinho depois de uma pausa: sequência de setas ou digitação vira uma ação só. */
  function softTx(label: string, ids: string[]) {
    startTx(label, ids)
    window.clearTimeout(txTimer)
    txTimer = window.setTimeout(commitTx, 600)
  }
  function applySnapshot(s: Snapshot) {
    for (const [id, v] of Object.entries(s)) Object.assign(layout.items[id], v)
    for (const f of FURNITURE) place(f.id)
    updateHelper()
    refreshEdit()
    emit()
  }
  function undo() {
    commitTx()
    const c = history.undo()
    if (!c) return hud.toast('Nada para desfazer')
    applySnapshot(c.before)
    hud.toast(`Desfeito: ${c.label}`)
    histChanged()
  }
  function redo() {
    commitTx()
    const c = history.redo()
    if (!c) return hud.toast('Nada para refazer')
    applySnapshot(c.after)
    hud.toast(`Refeito: ${c.label}`)
    histChanged()
  }

  // ---- modo edição de posicionamento ----
  const hud = createEditHud({
    onField: (f, v) => fieldChanged(f, v),
    onAction: (a) => hudAction(a),
  })
  const labelOf = (id: string) => def(id).label
  const targetOf = (id: string): GizmoTarget => {
    const it = layout.items[id]
    return { x: it.x, z: it.z, worldY: baseY(id) + it.y, rotY: it.rotY, footprint: def(id).footprint, height: heights.get(id) ?? 1 }
  }
  const infoOf = (id: string): HudInfo => {
    const it = layout.items[id]
    return { name: labelOf(id), x: it.x * 100, z: it.z * 100, y: it.y * 100, rotDeg: norm(it.rotY) * (180 / Math.PI) }
  }
  const v3 = new THREE.Vector3()
  function updateLabels() {
    if (!editing) return
    const it = layout.items[editing]
    const fp = def(editing).footprint
    const p = { x: it.x, z: it.z, rotY: it.rotY }
    const g = wallGaps(p, fp)
    const b = { minX: 0, maxX: ROOM.width, minZ: 0, maxZ: ROOM.depth }
    // bordas da caixa: parede + folga
    const edgeMinX = b.minX + g.minX
    const edgeMaxX = b.maxX - g.maxX
    const edgeMinZ = b.minZ + g.minZ
    const edgeMaxZ = b.maxZ - g.maxZ
    const y = 0.06
    const pts: [number, number, number, number][] = [
      [(b.minX + edgeMinX) / 2, it.z, g.minX, 0],
      [(b.maxX + edgeMaxX) / 2, it.z, g.maxX, 1],
      [it.x, (b.minZ + edgeMinZ) / 2, g.minZ, 2],
      [it.x, (b.maxZ + edgeMaxZ) / 2, g.maxZ, 3],
    ]
    const r = dom.getBoundingClientRect()
    hud.setWalls(
      pts.map(([x, z, gap]) => {
        v3.set(x, y, z).project(camera)
        const show = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05 && gap > -0.001
        return { sx: r.left + (v3.x * 0.5 + 0.5) * r.width, sy: r.top + (-v3.y * 0.5 + 0.5) * r.height, text: `${Math.max(0, Math.round(gap * 100))} cm`, show }
      }),
    )
  }
  function refreshEdit() {
    if (!editing) return
    if (!visible(editing)) return exitEdit()
    gizmo.setTarget(targetOf(editing))
    hud.update(infoOf(editing))
    updateLabels()
  }
  function enterEdit(id: string) {
    if (!visible(id) || editing === id) return
    commitTx()
    if (editing === null) {
      savedCam = { mode: rig.mode, pos: camera.position.clone(), quat: camera.quaternion.clone() }
      rig.inputLocked = true
      if (rig.mode !== 'orbita') rig.setMode('orbita')
    }
    editing = id
    setSelected(id)
    gizmo.setValid(true)
    gizmo.setTarget(targetOf(id))
    hud.setBlocked(false)
    hud.show(infoOf(id))
    hud.setHistory(history.canUndo(), history.canRedo())
    updateLabels()
  }
  function exitEdit() {
    if (editing === null) return
    commitTx()
    editing = null
    gizmo.setTarget(null)
    gizmo.hover(null)
    hud.hide()
    dom.style.cursor = ''
    rig.inputLocked = false
    if (savedCam && savedCam.mode === 'primeira-pessoa') {
      rig.setMode('primeira-pessoa')
      camera.position.copy(savedCam.pos)
      camera.quaternion.copy(savedCam.quat)
    }
    savedCam = null
    updateHelper()
  }

  /** Aplica uma posição pedida ao móvel em edição e atualiza gizmo, barra e aviso de bloqueio. */
  function applyEdit(desired: { x: number; z: number; rotY: number; y?: number }) {
    if (!editing) return
    const blocked = move(editing, desired)
    gizmo.setValid(!blocked)
    hud.setBlocked(blocked)
    gizmo.setTarget(targetOf(editing))
    hud.update(infoOf(editing))
    updateLabels()
    emit()
  }
  function fieldChanged(f: HudField, v: number) {
    if (!editing) return
    const it = layout.items[editing]
    const ids = affected(editing)
    const label = { x: 'Mover', z: 'Mover', y: 'Altura de', rot: 'Girar' }[f]
    const cur = { x: it.x * 100, z: it.z * 100, y: it.y * 100, rot: norm(it.rotY) * (180 / Math.PI) }
    if (Math.abs(cur[f] - v) < 0.05) return hud.update(infoOf(editing))
    softTx(`${label} ${labelOf(editing)}`, ids)
    const d = { x: it.x, z: it.z, rotY: it.rotY, y: it.y }
    if (f === 'x') d.x = v / 100
    else if (f === 'z') d.z = v / 100
    else if (f === 'y') d.y = v / 100
    else d.rotY = norm((v * Math.PI) / 180)
    applyEdit(d)
  }
  function removeSelected() {
    if (!selected) return
    const id = selected
    startTx(`Remover ${labelOf(id)}`, affected(id))
    layout.items[id].on = false
    place(id)
    commitTx()
    exitEdit()
    updateHelper()
    emit()
    setSelected(null)
  }
  /** Volta o móvel à posição, giro e altura originais; se o lugar estiver ocupado, encosta o mais perto possível. */
  function resetPosition(id: string) {
    commitTx()
    startTx(`Posição original de ${labelOf(id)}`, affected(id))
    const p = def(id).defaultPlacement
    const blocked = move(id, { x: p.x, z: p.z, y: 0, rotY: p.rotY })
    commitTx()
    if (editing === id) {
      gizmo.setValid(!blocked)
      hud.setBlocked(blocked)
    }
    refreshEdit()
    emit()
    hud.toast(blocked ? 'Lugar original ocupado: parei o mais perto possível' : `${labelOf(id)}: posição original`)
  }
  function hudAction(a: HudAction) {
    if (!editing) return
    const id = editing
    const it = layout.items[id]
    switch (a) {
      case 'exit':
        return exitEdit()
      case 'undo':
        return undo()
      case 'redo':
        return redo()
      case 'delete':
        return removeSelected()
      case 'rot90':
        softTx(`Girar ${labelOf(id)}`, affected(id))
        return applyEdit({ x: it.x, z: it.z, y: it.y, rotY: norm(it.rotY + Math.PI / 2) })
      case 'wall': {
        commitTx()
        startTx(`Encostar ${labelOf(id)} na parede`, affected(id))
        const w = nearestWall({ x: it.x, z: it.z, rotY: it.rotY })
        // pede além da parede: o ajuste ao cômodo encosta as costas nela
        applyEdit({ x: w.wall === 'minX' ? -10 : w.wall === 'maxX' ? 10 : it.x, z: w.wall === 'minZ' ? -10 : w.wall === 'maxZ' ? 10 : it.z, y: it.y, rotY: w.rotY })
        return commitTx()
      }
      case 'reset':
        return resetPosition(id)
    }
  }

  // ---- seleção ----
  const setSelected = (id: string | null) => {
    selected = id
    updateHelper()
    selectCbs.forEach((cb) => cb(id))
  }
  const select = (id: string | null) => {
    if (id === null) exitEdit()
    else if (editing && id !== editing) return enterEdit(id)
    setSelected(id)
  }

  // ---- arrastar ----
  type Drag = { id: string; part: GizmoPart; fn: (ndc: { x: number; y: number }) => DragResult; start: { x: number; z: number; y: number; rotY: number } }
  let drag: Drag | null = null
  let lastClick = { id: null as string | null, t: 0 }
  const ndcOf = (e: PointerEvent) => {
    const r = dom.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }
  }
  /** Móvel sob o cursor e a altura do ponto exato do clique (o arrasto usa essa altura). */
  const idAt = (ndc: { x: number; y: number }): { id: string; y: number } | null => {
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera)
    const targets = [...objects.values()].filter((o) => o.visible)
    const hit = ray.intersectObjects(targets, true)[0]
    if (!hit) return null
    let o: THREE.Object3D | null = hit.object
    while (o && !o.userData.furnitureId) o = o.parent
    const id = o?.userData.furnitureId as string | undefined
    return id ? { id, y: hit.point.y } : null
  }

  const CURSOR: Record<GizmoPart, string> = { x: 'ew-resize', z: 'ns-resize', y: 'ns-resize', xz: 'move', rot: 'grab' }
  function beginDrag(id: string, part: GizmoPart, ndc: { x: number; y: number }, e: PointerEvent, grabY?: number) {
    const it = layout.items[id]
    const start = { x: it.x, z: it.z, y: it.y, rotY: it.rotY }
    const label = part === 'y' ? 'Altura de' : part === 'rot' ? 'Girar' : 'Mover'
    commitTx() // o arrasto abre a própria ação: não herda a de uma seta recém-apertada, que fecharia no meio do arrasto
    startTx(`${label} ${labelOf(id)}`, affected(id))
    drag = { id, part, start, fn: gizmo.begin(part, ndc, start, baseY(id) + it.y, grabY) }
    rig.orbit.enabled = false
    dom.setPointerCapture(e.pointerId)
    if (editing) dom.style.cursor = 'grabbing'
  }

  const onDown = (e: PointerEvent) => {
    // órbita: botão esquerdo; andar (WASD) com o cursor solto por Esc: botão direito
    const ok = rig.mode === 'orbita' ? e.button === 0 : !rig.locked && e.button === 2
    if (!ok) return
    const ndc = ndcOf(e)
    if (editing) {
      const part = gizmo.pick(ndc)
      if (part) return beginDrag(editing, part, ndc, e)
    }
    const hit = idAt(ndc)
    const id = hit?.id ?? null
    const now = performance.now()
    const dbl = !!id && id === lastClick.id && now - lastClick.t < 380
    lastClick = { id, t: now }
    if (dbl && id) {
      lastClick = { id: null, t: 0 }
      select(id)
      return enterEdit(id)
    }
    if (editing && !id) return // clicar no vazio durante a edição só gira a câmera
    select(id)
    if (!id) return
    beginDrag(id, 'xz', ndc, e, hit?.y)
  }
  const onMove = (e: PointerEvent) => {
    if (!drag) {
      if (editing && e.buttons === 0) {
        const part = gizmo.pick(ndcOf(e))
        gizmo.hover(part)
        dom.style.cursor = part ? CURSOR[part] : ''
      }
      return
    }
    const { id } = drag
    const it = layout.items[id]
    const r = drag.fn(ndcOf(e))
    // Shift = fino (0,5 cm, sem ímã) · Ctrl = grade de 5 cm · padrão: 1 cm com ímã nas bordas
    const fine = e.shiftKey
    const grid = e.ctrlKey || e.metaKey
    const q = fine ? 0.005 : grid ? 0.05 : 0.01
    const d = { x: it.x, z: it.z, y: it.y, rotY: it.rotY }
    if (r.x !== undefined) d.x = snap(r.x, q)
    if (r.z !== undefined) d.z = snap(r.z, q)
    if (r.y !== undefined) d.y = snap(r.y, q)
    if (r.rotY !== undefined) d.rotY = norm(snap(r.rotY, fine ? Math.PI / 180 : Math.PI / 12))
    if (!fine && !grid && (r.x !== undefined || r.z !== undefined)) {
      // ímã nas paredes e nas bordas dos vizinhos; o alcance é de ~10 px na tela, então vale igual perto ou longe
      const dist = camera.position.distanceTo(new THREE.Vector3(it.x, baseY(id), it.z))
      const perPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / Math.max(dom.clientHeight, 1)
      const thr = THREE.MathUtils.clamp(perPx * 10, 0.015, 0.08)
      const m = magnet({ x: d.x, z: d.z, rotY: d.rotY }, def(id).footprint, collidersOf(id), thr)
      if (r.x !== undefined) d.x = m.x
      if (r.z !== undefined) d.z = m.z
    }
    if (editing === id) applyEdit(d)
    else {
      move(id, d)
      updateHelper()
    }
  }
  const onUp = (e: PointerEvent) => {
    if (!drag) return
    drag = null
    gizmo.end()
    commitTx()
    rig.orbit.enabled = rig.mode === 'orbita'
    if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId)
    if (editing) {
      gizmo.setValid(true)
      hud.setBlocked(false)
      const part = gizmo.pick(ndcOf(e))
      gizmo.hover(part)
      dom.style.cursor = part ? CURSOR[part] : ''
      refreshEdit()
    }
    emit()
  }

  /** Eixo do mundo mais próximo do que a câmera vê como "para a frente" e "para a direita". */
  function screenAxes() {
    const dir = new THREE.Vector3()
    camera.getWorldDirection(dir)
    const f = Math.abs(dir.x) > Math.abs(dir.z) ? { x: Math.sign(dir.x), z: 0 } : { x: 0, z: Math.sign(dir.z) || -1 }
    return { f, r: { x: -f.z, z: f.x } }
  }
  const onKey = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return
    if (drag) return // durante o arrasto o mouse manda: teclas fechariam a ação no meio
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.code === 'KeyZ') {
      e.preventDefault()
      return e.shiftKey ? redo() : undo()
    }
    if (mod && e.code === 'KeyY') {
      e.preventDefault()
      return redo()
    }
    if (mod || e.altKey) return
    if (!selected || rig.locked) return
    const it = layout.items[selected]
    const id = selected
    if (e.code === 'Delete' || e.code === 'Backspace') {
      e.preventDefault()
      return removeSelected()
    }
    if (e.code === 'KeyQ' || e.code === 'KeyE') {
      const dir = e.code === 'KeyE' ? 1 : -1
      const rotY = e.shiftKey ? norm(it.rotY + (dir * Math.PI) / 180) : stepRotation(it.rotY, dir as 1 | -1)
      softTx(`Girar ${labelOf(id)}`, affected(id))
      if (editing) applyEdit({ x: it.x, z: it.z, y: it.y, rotY })
      else {
        move(id, { x: it.x, z: it.z, rotY })
        emit()
      }
      return
    }
    if (e.code === 'Escape') {
      if (editing) exitEdit()
      else setSelected(null)
      return
    }
    if (!editing) {
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault()
        enterEdit(id)
      }
      return
    }
    const step = e.shiftKey ? 0.01 : 0.05
    const { f, r } = screenAxes()
    let dx = 0
    let dz = 0
    let dy = 0
    if (e.code === 'ArrowUp') (dx = f.x * step), (dz = f.z * step)
    else if (e.code === 'ArrowDown') (dx = -f.x * step), (dz = -f.z * step)
    else if (e.code === 'ArrowRight') (dx = r.x * step), (dz = r.z * step)
    else if (e.code === 'ArrowLeft') (dx = -r.x * step), (dz = -r.z * step)
    else if (e.code === 'PageUp') dy = step
    else if (e.code === 'PageDown') dy = -step
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault()
      return exitEdit()
    } else return
    e.preventDefault()
    softTx(`${dy ? 'Altura de' : 'Mover'} ${labelOf(id)}`, affected(id))
    applyEdit({ x: snapStep(it.x + dx, dx, step), z: snapStep(it.z + dz, dz, step), y: it.y + dy, rotY: it.rotY })
  }
  /** Passo de seta: alinha à grade quando o movimento é grosso (5 cm) para voltar a números redondos. */
  const snapStep = (v: number, d: number, step: number) => (d === 0 ? v : step >= 0.05 ? snap(v, 0.05) : v)

  const noMenu = (e: Event) => e.preventDefault()
  dom.addEventListener('contextmenu', noMenu)
  dom.addEventListener('pointerdown', onDown)
  dom.addEventListener('pointermove', onMove)
  dom.addEventListener('pointerup', onUp)
  dom.addEventListener('pointercancel', onUp)
  window.addEventListener('keydown', onKey)

  // layout salvo com o computador antigo: põe o setup novo nas posições previstas da mesa em uso, uma vez
  if ((layout.setup ?? 0) < SETUP_VERSION) {
    normalizeGroups()
    const setup = layout.setup ?? 0
    if (setup < 2) {
      const active = FURNITURE.find((f) => f.group === 'desk' && f.attachSlots && layout.items[f.id].on)
      if (active) applySlots(active.id)
    }
    if (setup < 4) {
      // cabeceira e abajur novos: a cama que estava com as costas na parede avança a espessura dela, e a cabeceira entra atrás
      const bedNow = FURNITURE.find((f) => f.group === 'bed' && layout.items[f.id].on)
      if (bedNow) {
        const it = layout.items[bedNow.id]
        const fp = bedNow.footprint
        const p = { x: it.x, z: it.z, rotY: it.rotY }
        const hb = def('headboard').footprint
        if (setup < 3 && Math.abs(norm(it.rotY)) < 1e-3 && wallGaps(p, fp).minZ < 0.02) it.z += hb.d
        applySlots(bedNow.id)
      }
    }
    layout.setup = SETUP_VERSION
    opts.onChange(layout)
  }
  refreshAll()
  histChanged()
  return {
    getLayout: () => layout,
    setLayout(l) {
      commitTx()
      startTx('Restaurar disposição', allIds())
      layout = l
      refreshAll()
      commitTx()
    },
    select,
    setOn(id, on) {
      commitTx()
      const d = def(id)
      startTx(`${on ? 'Ligar' : 'Desligar'} ${d.label}`, allIds())
      const swapFrom = on && d.group ? FURNITURE.find((f) => f.group === d.group && f.id !== id && layout.items[f.id].on) : undefined
      layout.items[id].on = on
      if (on) ensure(id) // a altura real do móvel é preciso já para posicioná-lo e limitar a elevação
      if (swapFrom) {
        const from = layout.items[swapFrom.id]
        const it = layout.items[id]
        from.on = false
        if (d.inheritPlacement) {
          // a nova escrivaninha assume o lugar e a direção da anterior, com as costas na mesma parede
          const back = (swapFrom.footprint.d - d.footprint.d) / 2
          const next = { x: from.x - Math.sin(from.rotY) * back, z: from.z - Math.cos(from.rotY) * back, rotY: from.rotY }
          Object.assign(it, next)
          move(id, next)
        } else move(id, { x: it.x, z: it.z, rotY: it.rotY }) // fica onde estava e só é ajustada se bater em algo
      }
      if (on && d.group && d.attachSlots) applySlots(id)
      for (const f of FURNITURE) place(f.id)
      updateHelper()
      commitTx()
      refreshEdit()
      emit()
    },
    setMaterial(id, slot, m) {
      layout.items[id].materials[slot] = m
      build(id)
      updateHelper()
      refreshEdit()
      emit()
    },
    onSelect: (cb) => void selectCbs.push(cb),
    enterEdit,
    exitEdit,
    resetPosition,
    get editing() {
      return editing
    },
    undo,
    redo,
    canUndo: () => history.canUndo(),
    canRedo: () => history.canRedo(),
    onHistory: (cb) => void histCbs.push(cb),
    frame() {
      if (!editing) return
      gizmo.frame()
      updateLabels()
    },
    dispose() {
      exitEdit()
      dom.removeEventListener('contextmenu', noMenu)
      dom.removeEventListener('pointerdown', onDown)
      dom.removeEventListener('pointermove', onMove)
      dom.removeEventListener('pointerup', onUp)
      dom.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
      scene.remove(helper)
      gizmo.dispose()
      hud.dispose()
    },
  }
}
