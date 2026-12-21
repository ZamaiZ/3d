import * as THREE from 'three'
import { rotatedExtents, type Footprint } from './placement'

export type GizmoPart = 'x' | 'z' | 'xz' | 'y' | 'rot'

export type GizmoTarget = {
  x: number
  z: number
  /** Altura do pé do móvel no mundo (base + elevação). */
  worldY: number
  rotY: number
  footprint: Footprint
  /** Altura do móvel (m). */
  height: number
}

export type DragState = { x: number; z: number; y: number; rotY: number }
export type DragResult = Partial<DragState>

const COLORS: Record<GizmoPart, string> = { x: '#ff5a4f', z: '#4f8bff', y: '#59d27a', xz: '#f4f1ea', rot: '#f0c46a' }
const PRIORITY: Record<GizmoPart, number> = { y: 0, x: 1, z: 1, rot: 2, xz: 3 }

/** Ponto do eixo (origem `o`, direção unitária `d`) mais próximo do raio, em parâmetro ao longo do eixo. */
function closestOnAxis(ray: THREE.Ray, o: THREE.Vector3, d: THREE.Vector3): number {
  const w = new THREE.Vector3().subVectors(o, ray.origin)
  const b = d.dot(ray.direction)
  const dd = d.dot(w)
  const e = ray.direction.dot(w)
  const den = 1 - b * b
  if (Math.abs(den) < 1e-5) return 0 // eixo paralelo ao olhar: sem informação
  return (b * e - dd) / den
}

/**
 * Gizmo de posicionamento: setas X/Z, quadrado central (XZ livre), seta Y (altura) e anel de rotação.
 * Só desenha e calcula o arrasto; quem aplica (e valida) o movimento é o editor.
 */
export function createGizmo(scene: THREE.Scene, camera: THREE.Camera) {
  const root = new THREE.Group()
  root.visible = false
  root.name = 'gizmo'
  scene.add(root)

  const mats = new Map<GizmoPart, THREE.MeshBasicMaterial[]>()
  const solid = (part: GizmoPart) => {
    const m = new THREE.MeshBasicMaterial({ color: COLORS[part], depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 })
    mats.set(part, [...(mats.get(part) ?? []), m])
    return m
  }
  const ghost = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false })
  const mark = <T extends THREE.Object3D>(o: T, part: GizmoPart, pick = false): T => {
    o.renderOrder = 999
    o.userData.part = part
    if (pick) o.userData.pick = true
    return o
  }

  // braço: haste + ponta de seta, apontando para +Y local; o pai gira para o eixo certo
  type Arm = { group: THREE.Group; shaft: THREE.Mesh; cone: THREE.Mesh; hit: THREE.Mesh }
  const arm = (part: GizmoPart): Arm => {
    const group = new THREE.Group()
    const shaft = mark(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), solid(part)), part)
    const cone = mark(new THREE.Mesh(new THREE.ConeGeometry(1, 1, 18), solid(part)), part)
    const hit = mark(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), ghost), part, true)
    group.add(shaft, cone, hit)
    root.add(group)
    return { group, shaft, cone, hit }
  }
  const arms = {
    xp: arm('x'),
    xn: arm('x'),
    zp: arm('z'),
    zn: arm('z'),
    y: arm('y'),
  }
  arms.xp.group.rotation.z = -Math.PI / 2
  arms.xn.group.rotation.z = Math.PI / 2
  arms.zp.group.rotation.x = Math.PI / 2
  arms.zn.group.rotation.x = -Math.PI / 2

  const center = mark(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), solid('xz')), 'xz', true)
  center.rotation.x = -Math.PI / 2
  ;(center.material as THREE.MeshBasicMaterial).opacity = 0.55
  root.add(center)

  const ring = mark(new THREE.Mesh(new THREE.TorusGeometry(1, 1, 8, 96), solid('rot')), 'rot')
  ring.rotation.x = Math.PI / 2
  const ringHit = mark(new THREE.Mesh(new THREE.TorusGeometry(1, 1, 6, 64), ghost), 'rot', true)
  ringHit.rotation.x = Math.PI / 2
  const front = mark(new THREE.Mesh(new THREE.ConeGeometry(1, 1, 3), solid('rot')), 'rot') // marca a frente do móvel
  root.add(ring, ringHit, front)

  // área ocupada no piso (verde = válida, vermelha = bloqueada)
  const areaMat = new THREE.MeshBasicMaterial({ color: '#59d27a', transparent: true, opacity: 0.16, depthTest: false, depthWrite: false })
  const area = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), areaMat)
  area.rotation.x = -Math.PI / 2
  area.renderOrder = 990
  const edgeMat = new THREE.LineBasicMaterial({ color: '#59d27a', depthTest: false, depthWrite: false })
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), edgeMat)
  edge.rotation.x = -Math.PI / 2
  edge.renderOrder = 991
  const footGroup = new THREE.Group()
  footGroup.add(area, edge)
  root.add(footGroup)

  const pickables: THREE.Object3D[] = []
  root.traverse((o) => {
    if (o.userData.pick) pickables.push(o)
  })

  let ringKey = ''
  let target: GizmoTarget | null = null
  let hovered: GizmoPart | null = null
  let active: GizmoPart | null = null
  const ray = new THREE.Raycaster()
  const tmp = new THREE.Vector3()

  const paint = () => {
    for (const [part, list] of mats) {
      const on = part === (active ?? hovered)
      for (const m of list) {
        m.color.set(on ? '#ffffff' : COLORS[part])
        m.opacity = part === 'xz' ? (on ? 0.9 : 0.55) : on ? 1 : 0.92
      }
    }
  }

  /** Redimensiona e posiciona tudo: tamanho constante na tela, comprimento conforme o móvel. */
  function layout() {
    if (!target) return
    const t = target
    const dist = camera.position.distanceTo(tmp.set(t.x, t.worldY, t.z))
    const sf = THREE.MathUtils.clamp(dist / 3.2, 0.55, 2.4)
    const { hw, hd } = rotatedExtents(t.footprint, t.rotY)
    const floorY = 0.012

    root.position.set(t.x, 0, t.z)

    // braços X/Z ao nível do piso (ou do pé do móvel, se elevado), saindo da borda da caixa
    const armY = Math.max(t.worldY, 0) + 0.03
    const L = 0.34 * sf
    const gap = 0.06 * sf
    const place = (a: Arm, baseLen: number, thick: number) => {
      a.shaft.scale.set(thick, baseLen, thick)
      a.shaft.position.y = baseLen / 2
      const headH = 0.13 * sf
      a.cone.scale.set(thick * 3.2, headH, thick * 3.2)
      a.cone.position.y = baseLen + headH / 2
      const total = baseLen + headH
      a.hit.scale.set(thick * 5, total, thick * 5)
      a.hit.position.y = total / 2
    }
    const th = 0.011 * sf
    place(arms.xp, L, th)
    place(arms.xn, L, th)
    place(arms.zp, L, th)
    place(arms.zn, L, th)
    arms.xp.group.position.set(hw + gap, armY - 0, 0)
    arms.xn.group.position.set(-(hw + gap), armY, 0)
    arms.zp.group.position.set(0, armY, hd + gap)
    arms.zn.group.position.set(0, armY, -(hd + gap))
    // seta de altura: acima do topo do móvel
    place(arms.y, 0.3 * sf, th)
    arms.y.group.position.set(0, t.worldY + t.height + 0.05 * sf, 0)

    const cs = 0.2 * sf
    center.scale.set(cs, cs, 1)
    center.position.set(0, armY, 0)

    const R = Math.max(hw, hd) + 0.3 * sf
    ring.position.y = floorY + 0.005
    ringHit.position.y = ring.position.y
    const key = `${R.toFixed(2)}|${(Math.round(sf * 10) / 10).toFixed(1)}`
    if (key !== ringKey) {
      ringKey = key
      const rs = Math.round(sf * 10) / 10
      ring.geometry.dispose()
      ring.geometry = new THREE.TorusGeometry(R, 0.009 * rs, 8, 96)
      ringHit.geometry.dispose()
      ringHit.geometry = new THREE.TorusGeometry(R, 0.07 * rs, 6, 64)
    }
    // frente do móvel (+z local) no anel
    front.scale.set(0.05 * sf, 0.11 * sf, 0.05 * sf)
    front.position.set(Math.sin(t.rotY) * R, ring.position.y, Math.cos(t.rotY) * R)
    front.rotation.set(Math.PI / 2, 0, 0)
    front.rotation.order = 'YXZ'
    front.rotation.y = t.rotY
    front.rotation.x = Math.PI / 2

    footGroup.position.set(0, floorY, 0)
    footGroup.rotation.y = t.rotY
    footGroup.scale.set(t.footprint.w, 1, t.footprint.d)
  }

  /** Mantém ring/front dentro da conta de geometria só quando o alvo muda de tamanho. */
  return {
    root,
    get active() {
      return active
    },
    setTarget(t: GizmoTarget | null) {
      target = t
      root.visible = !!t
      if (t) layout()
    },
    setValid(ok: boolean) {
      const c = ok ? '#59d27a' : '#ff5a4f'
      areaMat.color.set(c)
      edgeMat.color.set(c)
      areaMat.opacity = ok ? 0.16 : 0.3
    },
    /** Chamar a cada quadro: o tamanho na tela depende da distância da câmera. */
    frame() {
      if (target && root.visible) layout()
    },
    pick(ndc: { x: number; y: number }): GizmoPart | null {
      if (!target || !root.visible) return null
      root.updateMatrixWorld(true)
      ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera)
      const hits = ray.intersectObjects(pickables, false)
      let best: GizmoPart | null = null
      for (const h of hits) {
        const p = h.object.userData.part as GizmoPart
        if (best === null || PRIORITY[p] < PRIORITY[best]) best = p
      }
      return best
    },
    hover(part: GizmoPart | null) {
      if (hovered === part) return
      hovered = part
      paint()
    },
    /** Começa um arrasto; devolve uma função que, dado o cursor, calcula a posição desejada. */
    begin(part: GizmoPart, ndc: { x: number; y: number }, cur: DragState, worldY: number, grabY?: number) {
      active = part
      paint()
      const r = new THREE.Raycaster()
      const rayAt = (n: { x: number; y: number }) => {
        r.setFromCamera(new THREE.Vector2(n.x, n.y), camera)
        return r.ray
      }
      // ao agarrar o móvel por um ponto alto (topo do guarda-roupa), o plano do arrasto passa por esse ponto:
      // assim o ponto agarrado fica sempre sob o cursor, sem o deslizamento causado pela perspectiva
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(part === 'xz' && grabY !== undefined ? grabY : part === 'rot' ? 0.017 : worldY))
      const onPlane = (n: { x: number; y: number }) => rayAt(n).intersectPlane(plane, new THREE.Vector3())
      const origin = new THREE.Vector3(cur.x, worldY, cur.z)
      const p0 = onPlane(ndc)
      const dx = p0 ? cur.x - p0.x : 0
      const dz = p0 ? cur.z - p0.z : 0
      const axis = part === 'x' ? new THREE.Vector3(1, 0, 0) : part === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0)
      const t0 = part === 'x' || part === 'z' || part === 'y' ? closestOnAxis(rayAt(ndc), origin, axis) : 0
      const a0 = p0 ? Math.atan2(-(p0.z - cur.z), p0.x - cur.x) : 0
      return (n: { x: number; y: number }): DragResult => {
        if (part === 'xz') {
          const p = onPlane(n)
          return p ? { x: p.x + dx, z: p.z + dz } : {}
        }
        if (part === 'x') return { x: cur.x + closestOnAxis(rayAt(n), origin, axis) - t0 }
        if (part === 'z') return { z: cur.z + closestOnAxis(rayAt(n), origin, axis) - t0 }
        if (part === 'y') return { y: cur.y + closestOnAxis(rayAt(n), origin, axis) - t0 }
        const p = onPlane(n)
        if (!p) return {}
        const a = Math.atan2(-(p.z - cur.z), p.x - cur.x)
        return { rotY: cur.rotY + (a - a0) }
      }
    },
    end() {
      active = null
      paint()
    },
    dispose() {
      scene.remove(root)
      root.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
      })
    },
  }
}

export type Gizmo = ReturnType<typeof createGizmo>
