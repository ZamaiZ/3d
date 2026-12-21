import * as THREE from 'three'
import { canvasTex, roundRectPath, wallpaper } from './canvas'
import { anchor, emit, markShadows, rbox } from './parts'
import type { FurnitureDef } from './types'

/** VAIO FE16 (359 × 255,3 × 19,8 mm, grafite) aberto sobre o suporte VLX (bandeja 25 × 21 cm, base 23,5 × 18,5 cm). */
const NB_W = 0.359
const NB_D = 0.2553
const BASE_T = 0.0125
const LID_T = 0.0072
const TRAY_W = 0.25
const TRAY_D = 0.21
const TILT = 0.315
const OPEN = (108 * Math.PI) / 180
const PX = 4 // pixels por mm nas texturas do notebook

type KeyRow = { h: number; keys: [string | null, number][] }
const k = (s: string | null, w = 1): [string | null, number] => [s, w]
const chars = (s: string) => s.split('').map((c) => k(c))

function deckTexture() {
  return canvasTex('vaio-deck', NB_W * 1000 * PX, NB_D * 1000 * PX, (c, w, h) => {
    c.fillStyle = '#1f222a'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 30000; i++) {
      const v = 28 + Math.random() * 10
      c.fillStyle = `rgba(${v},${v + 2},${v + 8},0.5)`
      c.fillRect(Math.random() * w, Math.random() * h, 2, 2)
    }
    const u = 17.2 * PX
    const rows: KeyRow[] = [
      { h: 0.62, keys: [...chars('123456789012'.replace(/./g, ' ')).map(() => k('', 1.1)), k('', 1.4)] },
      { h: 1, keys: [...chars("'1234567890-="), k('', 2)] },
      { h: 1, keys: [k('', 1.5), ...chars('QWERTYUIOP´['), k('', 1.5)] },
      { h: 1, keys: [k('', 1.75), ...chars('ASDFGHJKLÇ~]'), k('', 1.25)] },
      { h: 1, keys: [k('', 1.25), ...chars('\\ZXCVBNM,.;/'), k('', 1.75)] },
      { h: 1, keys: [k('', 1.25), k('', 1.25), k('', 1.25), k('', 6.25), k('', 1.25), k('', 1.25), k('', 2.5)] },
    ]
    const numpad: string[][] = [['', '', '', ''], ['7', '8', '9', '+'], ['4', '5', '6', '-'], ['1', '2', '3', ''], ['0', '0', '.', '']]
    const kbW = 15 * u + 0.4 * u + 4 * u
    const ox = (w - kbW) / 2
    const oy = 0.034 * 1000 * PX
    // moldura do teclado
    roundRectPath(c, ox - 14, oy - 14, kbW + 28, 5.62 * u + 28, 18)
    c.fillStyle = '#0d0e12'
    c.fill()
    let y = oy
    rows.forEach((row, r) => {
      let x = ox
      for (const [label, kw] of row.keys) {
        roundRectPath(c, x + 2, y + 2, kw * u - 4, row.h * u - 4, 8)
        c.fillStyle = '#1a1c21'
        c.fill()
        c.strokeStyle = '#2a2d34'
        c.lineWidth = 2
        c.stroke()
        if (label) {
          c.font = '600 26px sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillStyle = '#8b909c'
          c.fillText(label, x + (kw * u) / 2, y + (row.h * u) / 2)
        }
        x += kw * u
      }
      // teclado numérico
      if (r >= 1) {
        const nx = ox + 15.4 * u
        numpad[r - 1 + 0]?.forEach((label, i) => {
          roundRectPath(c, nx + i * u + 2, y + 2, u - 4, row.h * u - 4, 8)
          c.fillStyle = '#1a1c21'
          c.fill()
          c.strokeStyle = '#2a2d34'
          c.stroke()
          if (label) {
            c.font = '600 26px sans-serif'
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillStyle = '#8b909c'
            c.fillText(label, nx + i * u + u / 2, y + (row.h * u) / 2)
          }
        })
      }
      y += row.h * u
    })
    // touchpad de 119 × 74 mm, centrado, com pouca margem do fundo
    const tw = 119 * PX
    const th = 74 * PX
    const tx = (w - tw) / 2
    const ty = h - th - 17 * PX
    roundRectPath(c, tx, ty, tw, th, 18)
    c.fillStyle = '#272a32'
    c.fill()
    c.strokeStyle = '#3a3e48'
    c.lineWidth = 3
    c.stroke()
  })
}

function screenFace(emissive: boolean) {
  return canvasTex(emissive ? 'vaio-screen-e' : 'vaio-screen', NB_W * 1000 * PX, NB_D * 1000 * PX, (c, w, h) => {
    c.fillStyle = '#050506'
    c.fillRect(0, 0, w, h)
    const x = 2.5 * PX
    const y = 10 * PX
    const sw = w - x * 2
    const sh = h - y - 12 * PX
    c.save()
    c.beginPath()
    c.rect(x, y, sw, sh)
    c.clip()
    c.translate(x, y)
    wallpaper(c, sw, sh, '#0a1470', '#9b1a7a', 'rgba(70,130,255,0.55)')
    c.restore()
    c.fillStyle = emissive ? '#000' : '#16171b'
    c.beginPath()
    c.arc(w / 2, 5 * PX, 1.8 * PX, 0, Math.PI * 2)
    c.fill()
  })
}

function vaioMark() {
  return canvasTex('vaio-mark', 400, 120, (c, w, h) => {
    c.clearRect(0, 0, w, h)
    c.font = '700 84px sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = '#b9bcc2'
    c.fillText('VAIO', w / 2, h / 2)
  })
}

function notebook(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'notebook'
  const shell = new THREE.MeshStandardMaterial({ color: '#1d2027', roughness: 0.55, metalness: 0.25 })
  g.add(rbox(NB_W, BASE_T, NB_D, 0.004, shell, 0, BASE_T / 2, 0))
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(NB_W - 0.002, NB_D - 0.002), new THREE.MeshStandardMaterial({ map: deckTexture(), roughness: 0.6 }))
  deck.rotation.x = -Math.PI / 2
  deck.position.y = BASE_T + 0.0003
  g.add(deck)
  // dobradiça e tampa a 108°
  const hinge = new THREE.Group()
  hinge.position.set(0, BASE_T - 0.0005, -NB_D / 2 + 0.003)
  hinge.rotation.x = -OPEN
  g.add(hinge)
  hinge.add(rbox(NB_W, LID_T, NB_D, 0.003, shell, 0, LID_T / 2, NB_D / 2 - 0.003))
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(NB_W - 0.004, NB_D - 0.004),
    emit(new THREE.MeshStandardMaterial({ map: screenFace(false), emissiveMap: screenFace(true), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.8, roughness: 0.25 }), 'nb-screen'),
  )
  face.rotation.x = Math.PI / 2
  face.position.set(0, -0.0003, NB_D / 2 - 0.003)
  hinge.add(face)
  hinge.add(anchor('screen', [0, -0.02, NB_D / 2 - 0.003], [0, -1, 0]))
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.021), new THREE.MeshStandardMaterial({ map: vaioMark(), transparent: true, metalness: 0.7, roughness: 0.4 }))
  mark.rotation.set(-Math.PI / 2, 0, Math.PI)
  mark.position.set(0, LID_T + 0.0003, NB_D / 2 + 0.012)
  hinge.add(mark)
  const hingeBar = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.26, 14), new THREE.MeshStandardMaterial({ color: '#101114', roughness: 0.5 }))
  hingeBar.rotation.z = Math.PI / 2
  hingeBar.position.set(0, 0.004, 0)
  hinge.add(hingeBar)
  markShadows(g)
  deck.castShadow = false
  face.castShadow = false
  mark.castShadow = false
  return g
}

function trayTexture() {
  return canvasTex(
    'vlx-tray-alpha',
    500,
    420,
    (c, w, h) => {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#000'
      const fans: [number, number][] = [[0.04, -0.05], [-0.04, 0.05]] // x, z em m (z+ = frente)
      const px = w / TRAY_W
      const fanPx = fans.map(([x, z]) => [(x + TRAY_W / 2) * px, (z + TRAY_D / 2) * px] as const)
      for (const [fx, fy] of fanPx) {
        c.beginPath()
        c.arc(fx, fy, 0.034 * px, 0, Math.PI * 2)
        c.fill()
      }
      // losangos
      const pitch = 0.016 * px
      for (let iy = 0; iy * pitch < h; iy++) {
        for (let ix = 0; ix * pitch < w; ix++) {
          const cx = ix * pitch + (iy % 2 ? pitch / 2 : 0)
          const cy = iy * pitch * 0.9
          if (cx < 0.022 * px || cx > w - 0.022 * px || cy < 0.02 * px || cy > h - 0.02 * px) continue
          if (fanPx.some(([fx, fy]) => Math.hypot(cx - fx, cy - fy) < 0.044 * px)) continue
          c.beginPath()
          c.moveTo(cx, cy - pitch * 0.32)
          c.lineTo(cx + pitch * 0.22, cy)
          c.lineTo(cx, cy + pitch * 0.32)
          c.lineTo(cx - pitch * 0.22, cy)
          c.closePath()
          c.fill()
        }
      }
    },
    false,
  )
}

function fanFace() {
  return canvasTex('vlx-fan', 256, 256, (c, w, h) => {
    c.fillStyle = '#060607'
    c.beginPath()
    c.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = '#2a2b2f'
    c.lineWidth = 10
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2
      c.beginPath()
      c.moveTo(w / 2 + Math.cos(a) * 30, h / 2 + Math.sin(a) * 30)
      c.quadraticCurveTo(w / 2 + Math.cos(a + 0.6) * 70, h / 2 + Math.sin(a + 0.6) * 70, w / 2 + Math.cos(a + 0.9) * 118, h / 2 + Math.sin(a + 0.9) * 118)
      c.stroke()
    }
    c.fillStyle = '#17181b'
    c.beginPath()
    c.arc(w / 2, h / 2, 30, 0, Math.PI * 2)
    c.fill()
  })
}

function stand(): THREE.Group {
  const g = new THREE.Group()
  g.name = 'stand'
  g.rotation.y = 0.42 // virado para quem senta na cadeira, a tela fica visível
  const alu = new THREE.MeshStandardMaterial({ color: '#2b2c2e', roughness: 0.45, metalness: 0.7 })
  const rubber = new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.95 })
  // base e disco giratório
  g.add(rbox(0.235, 0.008, 0.185, 0.008, alu, 0, 0.004, 0.0))
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.037, 0.008, 40), new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.35, metalness: 0.8 }))
  disc.position.set(-0.05, 0.012, 0.025)
  g.add(disc)
  g.add(rbox(0.022, 0.06, 0.022, 0.006, alu, -0.05, 0.046, 0.025))
  // braços traseiros
  for (const s of [-1, 1]) g.add(rbox(0.012, 0.115, 0.012, 0.004, alu, s * 0.095, 0.06, -0.088))

  const tray = new THREE.Group()
  tray.position.set(0, 0.0875, 0)
  tray.rotation.x = TILT
  g.add(tray)
  const aTex = trayTexture()
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(TRAY_W, TRAY_D),
    new THREE.MeshStandardMaterial({ color: '#2b2c2e', roughness: 0.42, metalness: 0.7, alphaMap: aTex, alphaTest: 0.5, side: THREE.DoubleSide }),
  )
  plate.rotation.x = -Math.PI / 2
  plate.castShadow = plate.receiveShadow = true
  tray.add(plate)
  // borda fina da bandeja
  const rim = new THREE.MeshStandardMaterial({ color: '#2b2c2e', roughness: 0.42, metalness: 0.7 })
  for (const s of [-1, 1]) {
    tray.add(rbox(0.006, 0.006, TRAY_D, 0.002, rim, s * (TRAY_W / 2 - 0.003), 0, 0))
    tray.add(rbox(0.012, 0.003, 0.15, 0.0015, rubber, s * 0.108, 0.0045, -0.01))
  }
  tray.add(rbox(TRAY_W, 0.006, 0.006, 0.002, rim, 0, 0, -TRAY_D / 2 + 0.003))
  tray.add(rbox(TRAY_W, 0.006, 0.006, 0.002, rim, 0, 0, TRAY_D / 2 - 0.003))
  // batentes frontais que seguram o notebook
  for (const s of [-1, 1]) tray.add(rbox(0.045, 0.012, 0.008, 0.003, rim, s * 0.07, 0.006, TRAY_D / 2 - 0.004))
  // ventoinhas por baixo
  for (const [x, z] of [[0.04, -0.05], [-0.04, 0.05]] as const) {
    const fan = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshBasicMaterial({ map: fanFace(), transparent: true }))
    fan.rotation.x = -Math.PI / 2
    fan.position.set(x, -0.006, z)
    tray.add(fan)
  }
  // notebook apoiado na bandeja, com a frente rente aos batentes
  const nb = notebook()
  nb.position.set(0, 0.006, TRAY_D / 2 + 0.002 - NB_D / 2)
  tray.add(nb)
  markShadows(g)
  return g
}

export const notebookStand: Omit<FurnitureDef, 'defaultPlacement'> = {
  id: 'notebookStand',
  label: 'Notebook VAIO no suporte',
  kind: 'small',
  attachedTo: 'desk',
  footprint: { w: NB_W, d: 0.3 },
  defaultOn: true,
  solid: false,
  baseY: 0.75,
  materialSlots: [],
  build: stand,
}
