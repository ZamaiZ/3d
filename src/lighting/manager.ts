import * as THREE from 'three'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import type { QualityName } from '../config'
import type { Lights } from '../lights'
import { makeCone, makeHalo } from './fx'
import { kelvinColor, MIRROR_KELVIN, presetState, saveLighting, type LightingState, type PresetId } from './state'

/**
 * Gerenciador de iluminação. Cada fonte (abajur, barra de luz, espelho, teclado…) tem até quatro saídas:
 * o brilho do material do objeto (canais `emit` marcados nos modelos), uma luz real, um halo e um feixe visível.
 * As luzes seguem os pontos `anchor:*` dos móveis, então acompanham quando o móvel anda, gira ou é refeito.
 */

type Out = { c: THREE.Color; p: number }
type SourceCfg = {
  furn?: string
  anchor?: string
  /** Fonte fora dos móveis (lâmpada do teto): posição fixa, apontando para baixo. */
  fixed?: THREE.Vector3
  point?: { max: number; dist: number }
  rect?: { w: number; h: number; max: number; /** só na qualidade alta */ alta?: boolean }
  halo?: { w: number; h: number; max: number }
  cone?: { len: number; rad: number; max: number }
  eval(s: LightingState, t: number): Out
}
type Source = SourceCfg & {
  light?: THREE.PointLight | THREE.RectAreaLight
  /** Substituta barata da RectAreaLight nas qualidades que não a usam (spot largo e suave, sem LTC). */
  spot?: THREE.SpotLight
  sprite?: THREE.Sprite
  beam?: THREE.Mesh
  obj?: THREE.Object3D | null
  a?: THREE.Object3D | null
}
type Emitter = { mat: THREE.Material; ch: string; ei: number; em: THREE.Color; col: THREE.Color }

const WHITE = new THREE.Color('#ffffff')
/** Abertura do spot que substitui a luz de área e ganho (candela por nit·m²) calibrado contra a RectAreaLight. */
const SPOT_ANGLE = Math.PI / 2.1
const SPOT_GAIN = 2.2
const breathe = (t: number, speed = 1.7) => 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * speed))
const hueColor = (h: number, out = new THREE.Color()) => out.setHSL((((h % 360) + 360) % 360) / 360, 1, 0.5, THREE.SRGBColorSpace)

/** Brilho da barra traseira: fixa, respirando ou ciclando o arco-íris. */
function barBackOut(s: LightingState, t: number, c = new THREE.Color()): Out {
  const b = s.barBack
  hueColor(b.effect === 'arco-iris' ? t * 40 : b.hue, c)
  return { c, p: b.on ? b.level * (b.effect === 'respirar' ? breathe(t, 1.2) : 1) : 0 }
}

export type LightingApi = {
  getState(): LightingState
  /** Altera o estado (o painel passa uma função que mexe nos campos) e aplica, salva e avisa. */
  update(fn: (s: LightingState) => void): void
  setState(s: LightingState): void
  applyPreset(id: PresetId): void
  onChange(cb: (s: LightingState) => void): void
  setQuality(q: QualityName): void
  /** A cada quadro: segue os móveis, anima efeitos (respirar, arco-íris) e escreve o brilho nos materiais. */
  frame(dt: number): void
  /** Há efeito de LED mudando sozinho (arco-íris, respirar)? Se não, a cena parada não precisa ser redesenhada. */
  isAnimating(): boolean
}

export function createLighting(opts: {
  scene: THREE.Scene
  root: THREE.Group
  renderer: THREE.WebGLRenderer
  lights: Lights
  store: Storage
  initial: LightingState
  onDirty?(): void
}): LightingApi {
  const { scene, root, renderer, lights } = opts
  RectAreaLightUniformsLib.init()
  let state = opts.initial
  let quality: QualityName = 'media'
  let t = 0
  const cbs: ((s: LightingState) => void)[] = []

  const group = new THREE.Group()
  group.name = 'lighting'
  scene.add(group)
  // halos e feixes ficam num grupo à parte: a oclusão ambiente (GTAO) os leria como geometria sólida e escureceria o que está atrás
  const fxGroup = new THREE.Group()
  fxGroup.name = 'lighting-fx'
  scene.add(fxGroup)

  const kel = (k: number) => kelvinColor(k)
  const cA = new THREE.Color()
  const specs: SourceCfg[] = [
    // lâmpada do teto: a luz real mora em lights.ts; aqui só o halo em volta do bulbo
    { fixed: lights.ceilingPos, halo: { w: 1.0, h: 1.0, max: 0.35 }, eval: (s) => ({ c: kel(s.ceiling.kelvin), p: s.ceiling.on ? s.ceiling.level : 0 }) },
    // abajur: luz quente pontual, halo e dois feixes (para cima e para baixo da cúpula)
    {
      furn: 'abajur',
      anchor: 'lamp',
      point: { max: 1.8, dist: 3.0 },
      halo: { w: 0.7, h: 0.7, max: 0.45 },
      cone: { len: 1.0, rad: 0.55, max: 0.07 },
      eval: (s) => ({ c: kel(2400), p: s.lamp.on ? s.lamp.level : 0 }),
    },
    { furn: 'abajur', anchor: 'lampDown', cone: { len: 0.55, rad: 0.4, max: 0.07 }, eval: (s) => ({ c: kel(2400), p: s.lamp.on ? s.lamp.level : 0 }) },
    // faixa atrás da cabeceira: lava a parede para cima
    {
      furn: 'headboard',
      anchor: 'strip',
      rect: { w: 1.9, h: 0.05, max: 7 },
      halo: { w: 2.5, h: 0.55, max: 0.3 },
      eval: (s) => ({ c: kel(s.strip.kelvin), p: s.strip.on ? s.strip.level : 0 }),
    },
    // barra de luz: frontal (mesa) e traseira (parede)
    {
      furn: 'lightBar',
      anchor: 'barFront',
      rect: { w: 0.42, h: 0.02, max: 22 },
      halo: { w: 0.55, h: 0.2, max: 0.28 },
      cone: { len: 0.9, rad: 0.42, max: 0.035 },
      eval: (s) => ({ c: kel(s.barFront.kelvin), p: s.barFront.on ? s.barFront.level : 0 }),
    },
    { furn: 'lightBar', anchor: 'barBack', rect: { w: 0.42, h: 0.02, max: 9, alta: true }, halo: { w: 1.0, h: 0.45, max: 0.3 }, eval: (s, tt) => barBackOut(s, tt, cA) },
    // espelho de LED
    {
      furn: 'mirrorLed',
      anchor: 'mirror',
      rect: { w: 0.72, h: 1.7, max: 3.2 },
      halo: { w: 0.95, h: 2.0, max: 0.2 },
      cone: { len: 1.6, rad: 0.55, max: 0.025 },
      eval: (s) => ({ c: kel(MIRROR_KELVIN[s.mirror.mode]), p: s.mirror.on ? s.mirror.level : 0 }),
    },
    // telas: luz fria e fraca sobre a mesa
    {
      furn: 'monitor',
      anchor: 'screen',
      rect: { w: 0.78, h: 0.3, max: 1.3, alta: true },
      halo: { w: 1.1, h: 0.5, max: 0.1 },
      eval: (s) => ({ c: new THREE.Color('#b8cdff'), p: s.monitor.mode === 'ligado' ? s.monitor.level : s.monitor.mode === 'standby' ? 0.02 : 0 }),
    },
    {
      furn: 'notebookStand',
      anchor: 'screen',
      rect: { w: 0.3, h: 0.2, max: 0.7, alta: true },
      halo: { w: 0.5, h: 0.35, max: 0.09 },
      eval: (s) => ({ c: new THREE.Color('#c8d4ff'), p: s.notebook.on ? s.notebook.level : 0 }),
    },
    // teclado: brilho ciano das teclas e faixa azul de baixo
    { furn: 'keyboard', anchor: 'keys', halo: { w: 0.55, h: 0.2, max: 0.16 }, eval: (s, tt) => ({ c: new THREE.Color('#35e6ff'), p: s.keyboard.on ? s.keyboard.level * (s.keyboard.effect === 'respirar' ? breathe(tt) : 1) : 0 }) },
    { furn: 'keyboard', anchor: 'under', halo: { w: 0.46, h: 0.1, max: 0.2 }, eval: (s) => ({ c: new THREE.Color('#2a6bff'), p: s.keyboard.on && s.keyboard.under ? s.keyboard.level : 0 }) },
    // microfone e webcam
    {
      furn: 'microphone',
      anchor: 'ring',
      halo: { w: 0.22, h: 0.1, max: 0.22 },
      eval: (s, tt) => ({ c: s.mic.effect === 'arco-iris' ? hueColor(tt * 60) : new THREE.Color('#ff7a9a'), p: s.mic.on ? s.mic.level * (s.mic.effect === 'respirar' ? breathe(tt, 1.4) : 1) : 0 }),
    },
    { furn: 'webcam', anchor: 'led', halo: { w: 0.07, h: 0.07, max: 0.5 }, eval: (s) => ({ c: new THREE.Color('#ff3322'), p: s.webcam.on ? 1 : 0 }) },
  ]

  const sources: Source[] = specs.map((cfg) => {
    const src: Source = { ...cfg }
    if (cfg.point) {
      const l = new THREE.PointLight('#ffffff', 0, cfg.point.dist, 2)
      group.add(l)
      src.light = l
    } else if (cfg.rect) {
      const l = new THREE.RectAreaLight('#ffffff', 0, cfg.rect.w, cfg.rect.h)
      group.add(l)
      src.light = l
      const sp = new THREE.SpotLight('#ffffff', 0, 4, SPOT_ANGLE, 1, 2)
      group.add(sp, sp.target)
      src.spot = sp
    }
    if (cfg.halo) {
      src.sprite = makeHalo(cfg.halo.w, cfg.halo.h)
      fxGroup.add(src.sprite)
    }
    if (cfg.cone) {
      src.beam = makeCone(cfg.cone.len, cfg.cone.rad)
      fxGroup.add(src.beam)
    }
    return src
  })

  /**
   * RectAreaLight (LTC) custa ~7 ms/quadro cada numa GPU integrada. Na qualidade alta vale a luz de área de verdade;
   * nas outras, um spot largo e suave dá a mesma lavagem de parede/mesa por uma fração do custo.
   * Só as luzes de uma família ficam visíveis, então o número de luzes no shader nunca soma as duas.
   */
  const applyQuality = () => {
    const alta = quality === 'alta'
    for (const s of sources) {
      if (!s.rect) continue
      if (s.light) s.light.visible = alta
      if (s.spot) s.spot.visible = !alta && !s.rect.alta
    }
  }

  /** Aplica ao mundo o que não depende de quadro: janela, teto e exposição. */
  function applyGlobal() {
    lights.setMode(state.day ? 'dia' : 'noite')
    lights.setCeiling(state.ceiling)
    renderer.toneMappingExposure = state.exposure
    opts.onDirty?.()
  }

  // ---- brilho dos materiais ----
  const emitters = new WeakMap<THREE.Object3D, Emitter[]>()
  function scan(obj: THREE.Object3D): Emitter[] {
    const out: Emitter[] = []
    const seen = new Set<THREE.Material>()
    obj.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) {
        const ch = mat.userData.emit as string | undefined
        if (!ch || seen.has(mat)) continue
        seen.add(mat)
        const std = mat as THREE.MeshStandardMaterial
        const basic = mat as THREE.MeshBasicMaterial
        out.push({ mat, ch, ei: std.emissiveIntensity ?? 1, em: std.emissive ? std.emissive.clone() : new THREE.Color(), col: basic.color.clone() })
      }
    })
    return out
  }
  const tmp = new THREE.Color()
  /** Escreve no material o brilho do canal: `k` multiplica a intensidade/cor base; `tint` troca a cor emitida. */
  function drive(e: Emitter, s: LightingState) {
    const std = e.mat as THREE.MeshStandardMaterial
    const basic = e.mat as THREE.MeshBasicMaterial
    const isStd = 'emissiveIntensity' in e.mat
    const glow = (k: number, tint?: THREE.Color) => {
      if (isStd) {
        std.emissiveIntensity = e.ei * k
        if (tint) std.emissive.copy(tint)
      } else {
        basic.color.copy(tint ?? e.col).multiplyScalar(k)
      }
    }
    const screen = (on: boolean, k: number) => {
      glow(on ? k : 0)
      std.color.copy(on ? WHITE : tmp.set('#000000')) // tela apagada: preta, sem o papel de parede
    }
    switch (e.ch) {
      case 'kb-keys':
        glow(s.keyboard.on ? s.keyboard.level * 1.4 * (s.keyboard.effect === 'respirar' ? breathe(t) : 1) : 0)
        break
      case 'kb-under':
        glow(s.keyboard.on && s.keyboard.under ? 0.25 + s.keyboard.level * 1.1 : 0.02)
        break
      case 'kb-led':
        glow(s.keyboard.on ? 1 : 0.02)
        break
      case 'mic-ring': {
        const m = basic.map
        if (m) {
          m.wrapS = THREE.RepeatWrapping
          m.offset.x = s.mic.effect === 'arco-iris' ? (t * 0.12) % 1 : 0
        }
        basic.color.copy(WHITE).multiplyScalar(s.mic.on ? 0.15 + s.mic.level * 1.5 * (s.mic.effect === 'respirar' ? breathe(t, 1.4) : 1) : 0.02)
        break
      }
      case 'mic-power':
        glow(s.mic.on ? 1 : 0.02)
        break
      case 'cam-led':
        glow(s.webcam.on ? 1 : 0.03)
        break
      case 'bar-front':
        basic.color.copy(kel(s.barFront.kelvin)).multiplyScalar(s.barFront.on ? 0.5 + s.barFront.level * 3 : 0.03)
        break
      case 'bar-back': {
        const o = barBackOut(s, t, tmp)
        basic.color.copy(o.c).multiplyScalar(s.barBack.on ? 0.4 + o.p * 2.6 : 0.03)
        break
      }
      case 'bar-puck':
        glow(s.barFront.on || s.barBack.on ? 1 : 0.12)
        break
      case 'mirror-led':
        glow(s.mirror.on ? 0.2 + s.mirror.level * 1.3 : 0, kel(MIRROR_KELVIN[s.mirror.mode]))
        break
      case 'monitor-screen':
        if (s.monitor.mode === 'ligado') screen(true, s.monitor.level * 1.2 + 0.1)
        else screen(s.monitor.mode === 'standby', 0.04)
        break
      case 'nb-screen':
        screen(s.notebook.on, s.notebook.level * 1.2 + 0.1)
        break
      case 'lamp-shade':
        glow(s.lamp.on ? 0.15 + s.lamp.level * 1.7 : 0, kel(2400))
        break
      case 'lamp-bulb':
        basic.color.copy(kel(2200)).multiplyScalar(s.lamp.on ? 0.5 + s.lamp.level * 3 : 0.05)
        break
      case 'strip':
        basic.color.copy(kel(s.strip.kelvin)).multiplyScalar(s.strip.on ? 0.5 + s.strip.level * 3 : 0.03)
        break
    }
  }

  const pos = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const look = new THREE.Vector3()
  const up = new THREE.Vector3(0, 0, 1)
  const q = new THREE.Quaternion()

  function frame(dt: number) {
    t += dt
    const byId = new Map<string, THREE.Object3D>()
    for (const ch of root.children) byId.set(ch.userData.furnitureId as string, ch)

    for (const [, obj] of byId) {
      let list = emitters.get(obj)
      if (!list) emitters.set(obj, (list = scan(obj)))
      if (list.length && obj.visible) for (const e of list) drive(e, state)
    }

    for (const s of sources) {
      let shown = true
      if (s.fixed) {
        pos.copy(s.fixed)
        dir.set(0, -1, 0)
      } else {
        const obj = byId.get(s.furn!) ?? null
        if (s.obj !== obj) {
          s.obj = obj
          s.a = obj ? obj.getObjectByName(`anchor:${s.anchor}`) ?? null : null
        }
        if (!obj || !obj.visible || !s.a) shown = false
        else {
          s.a.updateWorldMatrix(true, false)
          s.a.getWorldPosition(pos)
          s.a.getWorldDirection(dir)
        }
      }
      const out = s.eval(state, t)
      const p = shown ? out.p : 0
      if (s.light) {
        const l = s.light
        l.color.copy(out.c)
        if (s.point) {
          l.intensity = s.point.max * p
          l.position.copy(pos)
        } else if (s.rect) {
          l.intensity = s.rect.max * p
          l.position.copy(pos)
          look.copy(pos).add(dir)
          l.lookAt(look)
          if (s.spot?.visible) {
            const sp = s.spot
            sp.color.copy(out.c)
            sp.intensity = s.rect.max * p * s.rect.w * s.rect.h * SPOT_GAIN
            sp.position.copy(pos)
            sp.target.position.copy(look)
            sp.target.updateMatrixWorld()
          }
        }
      }
      if (s.sprite && s.halo) {
        s.sprite.visible = p > 0.004
        s.sprite.position.copy(pos)
        const m = s.sprite.material as THREE.SpriteMaterial
        m.color.copy(out.c)
        m.opacity = s.halo.max * p
      }
      if (s.beam && s.cone) {
        s.beam.visible = p > 0.004
        s.beam.position.copy(pos)
        q.setFromUnitVectors(up, dir)
        s.beam.quaternion.copy(q)
        const u = (s.beam.material as THREE.ShaderMaterial).uniforms
        u.uColor.value.copy(out.c)
        u.uOpacity.value = s.cone.max * p
      }
    }
  }

  let saveTimer = 0
  const commit = () => {
    applyGlobal()
    window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => saveLighting(state, opts.store), 300)
    cbs.forEach((cb) => cb(state))
  }

  applyQuality()
  applyGlobal()
  return {
    getState: () => state,
    update(fn) {
      fn(state)
      commit()
    },
    setState(s) {
      state = s
      commit()
    },
    applyPreset(id) {
      state = presetState(id)
      commit()
    },
    onChange: (cb) => void cbs.push(cb),
    setQuality(qq) {
      quality = qq
      applyQuality()
    },
    frame,
    isAnimating: () =>
      (state.mic.on && state.mic.effect !== 'fixa') ||
      (state.keyboard.on && state.keyboard.effect === 'respirar') ||
      (state.barBack.on && state.barBack.effect !== 'fixa'),
  }
}

