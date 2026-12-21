import * as THREE from 'three'
import { canvasTex, roundRectPath } from './canvas'
import { anchor, emit, markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

type Def = Omit<FurnitureDef, 'defaultPlacement'>
const none: Def['materialSlots'] = []
/** O mousepad tem 3 mm: teclado, mouse, monitor e webcam ficam em cima dele. */
export const PAD_T = 0.003

const std = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
const glow = (color: string, k = 2.5) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) })

// ───────────────────────── Mousepad BullPad Ultra 120×60 ─────────────────────────
const PAD_W = 1.2
const PAD_D = 0.6

function padShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

function mousepad(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'mousepad'
  const shape = padShape(PAD_W, PAD_D, 0.02)
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: PAD_T, bevelEnabled: false, curveSegments: 6 }), std('#08080a', 0.95))
  body.geometry.rotateX(-Math.PI / 2)
  g.add(body)

  const tex = canvasTex('pad-black', 2048, 1024, (c, w, h) => {
    c.fillStyle = '#101012'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 90000; i++) {
      const v = 8 + Math.random() * 20
      c.fillStyle = `rgb(${v},${v},${v + 2})`
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2)
    }
    const px = w / PAD_W
    const inset = 0.014 * px
    c.strokeStyle = '#34353a'
    c.lineWidth = 3
    c.setLineDash([16, 10])
    roundRectPath(c, inset, inset, w - inset * 2, h - inset * 2, 0.014 * px)
    c.stroke()
    c.setLineDash([])
    c.font = '700 46px sans-serif'
    c.textAlign = 'right'
    c.fillStyle = '#050506'
    c.fillText('BULLPAD', w - 0.06 * px, h - 0.05 * px + 2)
    c.fillStyle = '#25262a'
    c.fillText('BULLPAD', w - 0.06 * px, h - 0.05 * px)
  })
  const top = new THREE.Mesh(
    new THREE.ShapeGeometry(shape, 6),
    new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.6, roughness: 0.5, metalness: 0 }),
  )
  const uv = top.geometry.attributes.uv as THREE.BufferAttribute
  const pos = top.geometry.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + PAD_W / 2) / PAD_W, (pos.getY(i) + PAD_D / 2) / PAD_D)
  top.geometry.rotateX(-Math.PI / 2)
  top.position.y = PAD_T + 0.0002
  g.add(top)
  markShadows(g)
  body.castShadow = false
  top.castShadow = false
  return g
}

// ───────────────────────── Teclado Redragon BS-8772 BK ─────────────────────────
const KB_W = 0.362
const KB_D = 0.126

type KbKey = [string | null, number, string?]

/**
 * Layout do teclado do Eduardo, conferido na foto: ABNT2 completo com numpad de 3 colunas, 18 unidades de largura.
 * Linha 1 começa em Esc; Enter é a tecla alta em L (linhas 2 e 3); sem Ins/Home/PgUp soltos (ficam como 2ª função).
 * O terceiro item é a legenda pequena da 2ª função (F1…F12, PrtSc, Home…).
 */
const keyRows = (): KbKey[][] => {
  const k = (s: string | null, w = 1, sub?: string): KbKey => [s, w, sub]
  const fn = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']
  const nums = ['1!', '2@', '3#', '4$', '5%', '6¨', '7&', '8*', '9(', '0)', '-_', '=+']
  const letters = (s: string) => s.split('').map((c) => k(c))
  return [
    [k('Esc'), ...nums.map((n, i) => k(n, 1, fn[i])), k('Bksp', 2), k('Num'), k('+'), k('-')],
    [k('Tab', 1.5), ...letters('QWERTYUIO'), k('P', 1, 'PrtSc'), k('´`', 1, 'ScrLk'), k('[{', 1, 'Pause'), k('↵', 1.5), k('7', 1, 'Home'), k('8', 1, '↑'), k('9', 1, 'PgUp')],
    [k('Caps', 1.75), ...letters('ASDFGHJK'), k('L', 1, 'Insert'), k('Ç', 1, 'Home'), k('~^', 1, 'End'), k(']}'), k(null, 1.25), k('4', 1, '←'), k('5'), k('6', 1, '→')],
    [k('Shift', 1.25), k('\\|'), ...letters('ZXCVBNM'), k(',<', 1, 'Delete'), k('.>', 1, 'PgUp'), k(';:', 1, 'PgDn'), k('/?', 1.75), k('↑'), k('1', 1, 'End'), k('2', 1, '↓'), k('3', 1, 'PgDn')],
    [k('Ctrl', 1.25), k('Win', 1.25), k('Alt', 1.25), k('', 6.25), k('Alt'), k('Fn'), k('Ctrl'), k('←'), k('↓'), k('→'), k('0', 1, 'Ins'), k('.', 1, 'Del')],
  ]
}
const KB_UNITS = 18

/** Caminho de polígono com cantos arredondados. */
function polyRound(c: CanvasRenderingContext2D, pts: [number, number][], r: number) {
  const n = pts.length
  c.beginPath()
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const v1 = [p0[0] - p1[0], p0[1] - p1[1]]
    const v2 = [p2[0] - p1[0], p2[1] - p1[1]]
    const l1 = Math.hypot(v1[0], v1[1])
    const l2 = Math.hypot(v2[0], v2[1])
    const rr = Math.min(r, l1 / 2, l2 / 2)
    const a: [number, number] = [p1[0] + (v1[0] / l1) * rr, p1[1] + (v1[1] / l1) * rr]
    const b: [number, number] = [p1[0] + (v2[0] / l2) * rr, p1[1] + (v2[1] / l2) * rr]
    if (i === 0) c.moveTo(a[0], a[1])
    else c.lineTo(a[0], a[1])
    c.quadraticCurveTo(p1[0], p1[1], b[0], b[1])
  }
  c.closePath()
}

function keyboardFace(emissive: boolean) {
  return canvasTex(emissive ? 'kb-emit' : 'kb-albedo', 1448, 504, (c, w, h) => {
    c.fillStyle = emissive ? '#000' : '#09090b'
    c.fillRect(0, 0, w, h)
    const u = 76
    const rows = keyRows()
    const ox = (w - KB_UNITS * u) / 2
    const oy = (h - 5 * u) / 2
    rows.forEach((row, r) => {
      let cx = 0
      row.forEach(([label, kw, sub]) => {
        if (label !== null) {
          const x = ox + cx * u + 2
          const y = oy + r * u + 2
          const ww = kw * u - 4
          const tall = label === '↵' // Enter alto em L: ocupa as linhas 2 e 3, com o recorte de 0,25u à esquerda
          if (tall) {
            polyRound(
              c,
              [
                [x, y],
                [x + ww, y],
                [x + ww, y + 2 * u - 4],
                [x + 0.25 * u, y + 2 * u - 4],
                [x + 0.25 * u, y + u - 4 + 4],
                [x, y + u],
              ],
              9,
            )
          } else roundRectPath(c, x, y, ww, u - 4, 9)
          if (emissive) {
            c.strokeStyle = 'rgba(40,110,255,0.45)'
            c.lineWidth = 3
            c.stroke()
          } else {
            const gr = c.createLinearGradient(0, y, 0, y + u)
            gr.addColorStop(0, '#24262c')
            gr.addColorStop(1, '#17181c')
            c.fillStyle = gr
            c.fill()
          }
          const ly = tall ? y + u : y + (u - 4) / 2
          const lx = tall ? x + 0.25 * u + (ww - 0.25 * u) / 2 : x + ww / 2
          if (label) {
            c.font = `600 ${label.length > 2 ? 21 : label.length === 2 ? 24 : 29}px sans-serif`
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillStyle = emissive ? '#35e6ff' : '#1d6f7c'
            c.fillText(label, lx, ly + (sub ? -5 : 1))
          }
          if (sub) {
            c.font = '500 13px sans-serif'
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillStyle = emissive ? 'rgba(53,230,255,0.38)' : '#164a54'
            c.fillText(sub, lx, y + u - 17)
          }
        }
        cx += kw
      })
    })
    if (emissive) {
      // marca luminosa curta no centro da barra de espaço
      c.fillStyle = '#18d5ff'
      c.fillRect(ox + (3.75 + 3.125 - 0.4) * u, oy + 4 * u + 8, 0.8 * u, 4)
    }
  })
}

function keyboard(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'keyboard'
  const tilt = new THREE.Group()
  tilt.position.y = PAD_T
  tilt.rotation.x = 0.1
  g.add(tilt)
  tilt.add(rbox(KB_W, 0.016, KB_D, 0.006, std('#0c0c0e', 0.55, 0.1), 0, 0.012, 0, 'case'))
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(KB_W - 0.008, KB_D - 0.008),
    emit(
      new THREE.MeshStandardMaterial({
        map: keyboardFace(false),
        bumpMap: keyboardFace(false),
        bumpScale: 1.6,
        emissiveMap: keyboardFace(true),
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.9,
        roughness: 0.42,
      }),
      'kb-keys',
    ),
  )
  plate.rotation.x = -Math.PI / 2
  plate.position.y = 0.0205
  tilt.add(plate)
  // brilho azul sob a borda frontal e os dois LEDs vermelhos da lateral esquerda
  const strip = new THREE.Mesh(new THREE.BoxGeometry(KB_W - 0.02, 0.0016, 0.0016), emit(glow('#2a6bff', 2), 'kb-under'))
  strip.position.set(0, 0.0045, KB_D / 2 + 0.0006)
  tilt.add(strip)
  for (const dz of [-0.012, 0.004]) {
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.003, 0.004), emit(glow('#ff2a2a', 2.5), 'kb-led'))
    led.position.set(-KB_W / 2 - 0.0004, 0.014, dz)
    tilt.add(led)
  }
  tilt.add(anchor('keys', [0, 0.03, 0], [0, 1, 0]), anchor('under', [0, 0.0045, KB_D / 2 + 0.012], [0, -0.3, 1]))
  markShadows(g)
  plate.castShadow = false
  return g
}

// ───────────────────────── Mouse Logitech MX Vertical ─────────────────────────
function mouse(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'mouse'
  const graphite = std('#26272b', 0.58)
  const silver = std('#b9bcc1', 0.3, 0.85)
  const dark = std('#121316', 0.7)
  const root = new THREE.Group()
  root.position.y = PAD_T
  g.add(root)
  // frente do mouse em −z (para o monitor); leva a "aleta" inclinada ~57° e o lado do polegar para cima
  root.add(rbox(0.088, 0.008, 0.12, 0.004, dark, 0.004, 0.004, 0)) // base
  const fin = new THREE.Group()
  fin.position.set(0.004, 0.04, 0.0)
  fin.rotation.z = -0.58
  root.add(fin)
  fin.add(rbox(0.05, 0.085, 0.118, 0.02, graphite, 0, 0, 0, 'body'))
  fin.add(rbox(0.004, 0.072, 0.098, 0.0018, silver, -0.0255, 0.0, 0.0, 'plate'))
  fin.add(rbox(0.0035, 0.01, 0.082, 0.0012, dark, -0.0275, -0.034, 0.0)) // frisos
  // botões e roda do polegar na região frontal, sulco entre eles
  fin.add(rbox(0.0035, 0.002, 0.04, 0.001, dark, 0.0215, 0.0, -0.035))
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.008, 18), std('#0f1012', 0.6))
  wheel.rotation.z = Math.PI / 2
  wheel.position.set(0.0, 0.0425, -0.04)
  fin.add(wheel)
  fin.add(rbox(0.004, 0.026, 0.008, 0.002, silver, 0.0, 0.0425, -0.017))
  // apoio do dedo (lado direito) com textura emborrachada
  fin.add(rbox(0.006, 0.06, 0.09, 0.003, std('#18191c', 0.85), 0.027, -0.004, 0.006))
  markShadows(g)
  return g
}

// ───────────────────────── Microfone Fire Phoenix BK-AM8 Pro ─────────────────────────
function microphone(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'microphone'
  const black = std('#101012', 0.45, 0.2)
  const matte = std('#17171a', 0.7)
  const foam = new THREE.MeshStandardMaterial({
    color: '#0a0a0b',
    roughness: 1,
    bumpMap: canvasTex('foam', 128, 128, (c, w, h) => {
      c.fillStyle = '#777'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 2500; i++) {
        const v = Math.random() * 255
        c.fillStyle = `rgb(${v},${v},${v})`
        c.fillRect(Math.random() * w, Math.random() * h, 2, 2)
      }
    }, false),
    bumpScale: 1.2,
  })
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.022, 48), black)
  base.position.y = 0.011
  g.add(base)
  const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.004, 48), matte)
  topPlate.position.y = 0.024
  g.add(topPlate)
  // anel RGB na lateral da base
  const ringTex = canvasTex('mic-ring', 256, 8, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, 0)
    for (const [t, col] of [[0, '#ff3b6b'], [0.25, '#ffb13b'], [0.5, '#3bff9a'], [0.75, '#3b8cff'], [1, '#ff3b6b']] as const) gr.addColorStop(t, col)
    c.fillStyle = gr
    c.fillRect(0, 0, w, h)
  })
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0585, 0.0585, 0.004, 64, 1, true), emit(new THREE.MeshBasicMaterial({ map: ringTex, toneMapped: false }), 'mic-ring'))
  ring.position.y = 0.012
  ring.scale.setScalar(1.002)
  g.add(ring)
  g.add(anchor('ring', [0, 0.02, 0.0], [0, 0.4, 1]))
  // botões giratórios (volume e eco) e botão de liga/desliga na frente
  for (const x of [-0.026, 0.0]) {
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.01, 0.012, 20), std('#2a2b30', 0.4, 0.8))
    k.position.set(x, 0.032, 0.03)
    g.add(k)
  }
  const power = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 14), emit(glow('#ff2a2a', 1.6), 'mic-power'))
  power.position.set(0.027, 0.027, 0.032)
  g.add(power)
  // haste em U, com os pivôs laterais
  const yokeH = 0.19
  for (const s of [-1, 1]) {
    g.add(rbox(0.007, yokeH - 0.02, 0.012, 0.003, black, s * 0.047, 0.02 + (yokeH - 0.02) / 2, -0.006))
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 16), std('#2a2b30', 0.4, 0.8))
    pivot.rotation.z = Math.PI / 2
    pivot.position.set(s * 0.0505, 0.155, -0.006)
    g.add(pivot)
  }
  g.add(rbox(0.1, 0.01, 0.014, 0.004, black, 0, 0.026, -0.006))
  // cabeça: corpo cilíndrico com espuma e a tampa esférica
  const head = new THREE.Group()
  head.position.set(0, 0.155, -0.006)
  const bodyLen = 0.1
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.0365, 0.0365, bodyLen, 36, 1, true), foam)
  head.add(cyl)
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0365, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), foam)
  cap.position.y = bodyLen / 2
  head.add(cap)
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.0365, 0.0285, 0.016, 36), black)
  bottom.position.y = -bodyLen / 2 - 0.008
  head.add(bottom)
  const bandTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0378, 0.0378, 0.004, 36), black)
  bandTop.position.y = bodyLen / 2 - 0.004
  head.add(bandTop)
  g.add(head)
  markShadows(g)
  ring.castShadow = false
  return g
}

// ───────────────────────── Webcam OBSBOT Tiny 2 ─────────────────────────
/** Montada sobre o topo do monitor (0,5406 m); o item acompanha o monitor pela mesma posição na mesa. */
export const MONITOR_TOP = 0.5406

function webcam(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'webcam'
  const root = new THREE.Group()
  root.position.set(0.31, MONITOR_TOP + PAD_T, -0.03) // à direita da barra de luz
  g.add(root)
  const black = std('#0f0f11', 0.4, 0.1)
  const gun = std('#6f7277', 0.35, 0.9)
  root.add(rbox(0.058, 0.05, 0.05, 0.012, black, 0, 0.025, 0))
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.025, 0.006, 32), gun)
  disc.position.y = 0.053
  root.add(disc)
  root.add(rbox(0.009, 0.062, 0.022, 0.0035, gun, 0.019, 0.087, 0))
  const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.026, 28), gun)
  pivot.rotation.z = Math.PI / 2
  pivot.position.set(0.0245, 0.118, 0)
  root.add(pivot)
  const headG = new THREE.Group()
  headG.position.set(-0.004, 0.113, 0.004)
  headG.add(rbox(0.04, 0.04, 0.034, 0.011, black, 0, 0, 0))
  headG.add(rbox(0.036, 0.036, 0.002, 0.01, emit(glow('#ff3322', 1.8), 'cam-led'), 0, 0, 0.0175))
  headG.add(anchor('led', [0, 0, 0.022], [0, 0, 1]))
  headG.add(rbox(0.031, 0.031, 0.002, 0.009, std('#050506', 0.15), 0, 0, 0.0185))
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 28), std('#0a0b10', 0.1, 0.3))
  lens.rotation.x = Math.PI / 2
  lens.position.z = 0.0195
  headG.add(lens)
  const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.0108, 0.0012, 8, 28), gun)
  lensRing.position.z = 0.0205
  headG.add(lensRing)
  root.add(headG)
  markShadows(g)
  return g
}

const SETUP = { kind: 'small', attachedTo: 'desk', defaultOn: true, solid: false, baseY: 0.75, materialSlots: none } as const

export const peripherals: Def[] = [
  { ...SETUP, id: 'mousepad', label: 'Mousepad BullPad 120×60', footprint: { w: PAD_W, d: PAD_D }, build: mousepad },
  { ...SETUP, id: 'keyboard', label: 'Teclado Redragon', footprint: { w: KB_W, d: KB_D }, build: keyboard },
  { ...SETUP, id: 'mouse', label: 'Mouse MX Vertical', footprint: { w: 0.09, d: 0.12 }, build: mouse },
  { ...SETUP, id: 'microphone', label: 'Microfone BK-AM8 Pro', footprint: { w: 0.12, d: 0.12 }, build: microphone },
  { ...SETUP, id: 'webcam', label: 'Webcam OBSBOT Tiny 2', footprint: { w: 0.06, d: 0.06 }, build: webcam },
]
