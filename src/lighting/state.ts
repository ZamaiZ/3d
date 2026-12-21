import * as THREE from 'three'

/** Tudo o que se pode ligar, apagar e ajustar na iluminação do quarto. `level` vai de 0 a 1. */
export type LightingState = {
  /** Luz do dia entrando pela janela. */
  day: boolean
  /** Exposição geral da imagem (0,6 a 1,6). */
  exposure: number
  ceiling: { on: boolean; level: number; kelvin: number }
  /** Abajur sobre o criado-mudo da cabeceira. */
  lamp: { on: boolean; level: number }
  /** Faixa de LED atrás da cabeceira, lavando a parede. */
  strip: { on: boolean; level: number; kelvin: number }
  /** Barra de luz do monitor: luz frontal (para a mesa) e luz traseira (para a parede). */
  barFront: { on: boolean; level: number; kelvin: number }
  barBack: { on: boolean; level: number; hue: number; effect: 'fixa' | 'respirar' | 'arco-iris' }
  mirror: { on: boolean; level: number; mode: 'quente' | 'neutro' | 'frio' }
  monitor: { mode: 'ligado' | 'standby' | 'desligado'; level: number }
  notebook: { on: boolean; level: number }
  keyboard: { on: boolean; level: number; effect: 'fixa' | 'respirar'; under: boolean }
  mic: { on: boolean; level: number; effect: 'arco-iris' | 'respirar' | 'fixa' }
  webcam: { on: boolean }
}

export type PresetId = 'noite' | 'trabalho' | 'cinema' | 'dia' | 'apagado'
export const PRESET_LABELS: [PresetId, string][] = [
  ['noite', 'Noite ambiente'],
  ['trabalho', 'Trabalho'],
  ['cinema', 'Cinema'],
  ['dia', 'Dia'],
  ['apagado', 'Apagado'],
]

/** Temperaturas dos três modos do espelho (K). */
export const MIRROR_KELVIN = { quente: 2700, neutro: 4000, frio: 6500 } as const

/** Modos prontos da barra de luz: ajustam luz frontal e traseira de uma vez. */
export const BAR_MODES: Record<string, { label: string; front: { level: number; kelvin: number }; back: { on: boolean; level: number; hue: number } }> = {
  leitura: { label: 'Leitura', front: { level: 0.8, kelvin: 4000 }, back: { on: true, level: 0.25, hue: 30 } },
  foco: { label: 'Foco', front: { level: 1, kelvin: 6000 }, back: { on: false, level: 0.2, hue: 210 } },
  aconchego: { label: 'Aconchego', front: { level: 0.35, kelvin: 2700 }, back: { on: true, level: 0.4, hue: 25 } },
  cinema: { label: 'Cinema', front: { level: 0.12, kelvin: 3000 }, back: { on: true, level: 0.6, hue: 270 } },
}

const base = (): LightingState => ({
  day: false,
  exposure: 1,
  ceiling: { on: true, level: 0.24, kelvin: 3200 },
  lamp: { on: true, level: 0.6 },
  strip: { on: true, level: 0.35, kelvin: 2700 },
  barFront: { on: true, level: 0.35, kelvin: 3000 },
  barBack: { on: true, level: 0.3, hue: 25, effect: 'fixa' },
  mirror: { on: true, level: 0.35, mode: 'quente' },
  monitor: { mode: 'ligado', level: 0.8 },
  notebook: { on: true, level: 0.6 },
  keyboard: { on: true, level: 0.7, effect: 'fixa', under: true },
  mic: { on: true, level: 0.6, effect: 'arco-iris' },
  webcam: { on: true },
})

export function presetState(id: PresetId): LightingState {
  const s = base()
  switch (id) {
    case 'noite':
      return s
    case 'trabalho':
      s.ceiling = { on: true, level: 0.5, kelvin: 4000 }
      s.lamp.on = false
      s.strip.on = false
      s.barFront = { on: true, level: 0.8, kelvin: 4500 }
      s.barBack = { on: true, level: 0.25, hue: 210, effect: 'fixa' }
      s.mirror.on = false
      s.monitor.level = 1
      s.notebook.level = 1
      s.keyboard.level = 0.6
      s.mic.level = 0.4
      return s
    case 'cinema':
      s.ceiling.on = false
      s.lamp.level = 0.3
      s.strip.level = 0.2
      s.barFront = { on: false, level: 0.12, kelvin: 3000 }
      s.barBack = { on: true, level: 0.55, hue: 270, effect: 'fixa' }
      s.mirror.on = false
      s.monitor.level = 0.9
      s.notebook.on = false
      s.keyboard.level = 0.3
      s.mic.level = 0.3
      return s
    case 'dia':
      s.day = true
      s.ceiling.on = false
      s.lamp.on = false
      s.strip.on = false
      s.barFront.on = false
      s.barBack.on = false
      s.mirror.on = false
      s.keyboard.level = 0.4
      s.mic.level = 0.3
      return s
    case 'apagado':
      s.ceiling.on = false
      s.lamp.on = false
      s.strip.on = false
      s.barFront.on = false
      s.barBack.on = false
      s.mirror.on = false
      s.monitor.mode = 'standby'
      s.notebook.on = false
      s.keyboard.on = false
      s.mic.on = false
      s.webcam.on = false
      return s
  }
}

export const defaultLighting = (): LightingState => presetState('noite')

const KEY = 'quarto3d.lighting.v1'
const clamp = (v: unknown, lo: number, hi: number, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb)
const bool = (v: unknown, fb: boolean) => (typeof v === 'boolean' ? v : fb)
const pick = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fb)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

/** Nunca lança: JSON ruim ou campos fora do intervalo voltam ao padrão. */
export function parseLighting(json: string | null): LightingState {
  const d = defaultLighting()
  if (!json) return d
  let raw: Record<string, unknown>
  try {
    raw = obj(JSON.parse(json))
  } catch {
    return d
  }
  const c = obj(raw.ceiling)
  const l = obj(raw.lamp)
  const st = obj(raw.strip)
  const bf = obj(raw.barFront)
  const bb = obj(raw.barBack)
  const m = obj(raw.mirror)
  const mo = obj(raw.monitor)
  const nb = obj(raw.notebook)
  const kb = obj(raw.keyboard)
  const mic = obj(raw.mic)
  const wc = obj(raw.webcam)
  return {
    day: bool(raw.day, d.day),
    exposure: clamp(raw.exposure, 0.6, 1.6, d.exposure),
    ceiling: { on: bool(c.on, d.ceiling.on), level: clamp(c.level, 0, 1, d.ceiling.level), kelvin: clamp(c.kelvin, 2200, 6500, d.ceiling.kelvin) },
    lamp: { on: bool(l.on, d.lamp.on), level: clamp(l.level, 0, 1, d.lamp.level) },
    strip: { on: bool(st.on, d.strip.on), level: clamp(st.level, 0, 1, d.strip.level), kelvin: clamp(st.kelvin, 2200, 6500, d.strip.kelvin) },
    barFront: { on: bool(bf.on, d.barFront.on), level: clamp(bf.level, 0, 1, d.barFront.level), kelvin: clamp(bf.kelvin, 2700, 6500, d.barFront.kelvin) },
    barBack: {
      on: bool(bb.on, d.barBack.on),
      level: clamp(bb.level, 0, 1, d.barBack.level),
      hue: clamp(bb.hue, 0, 360, d.barBack.hue),
      effect: pick(bb.effect, ['fixa', 'respirar', 'arco-iris'], d.barBack.effect),
    },
    mirror: { on: bool(m.on, d.mirror.on), level: clamp(m.level, 0, 1, d.mirror.level), mode: pick(m.mode, ['quente', 'neutro', 'frio'], d.mirror.mode) },
    monitor: { mode: pick(mo.mode, ['ligado', 'standby', 'desligado'], d.monitor.mode), level: clamp(mo.level, 0, 1, d.monitor.level) },
    notebook: { on: bool(nb.on, d.notebook.on), level: clamp(nb.level, 0, 1, d.notebook.level) },
    keyboard: { on: bool(kb.on, d.keyboard.on), level: clamp(kb.level, 0, 1, d.keyboard.level), effect: pick(kb.effect, ['fixa', 'respirar'], d.keyboard.effect), under: bool(kb.under, d.keyboard.under) },
    mic: { on: bool(mic.on, d.mic.on), level: clamp(mic.level, 0, 1, d.mic.level), effect: pick(mic.effect, ['arco-iris', 'respirar', 'fixa'], d.mic.effect) },
    webcam: { on: bool(wc.on, d.webcam.on) },
  }
}

export const loadLighting = (store: Pick<Storage, 'getItem'>): LightingState => {
  try {
    return parseLighting(store.getItem(KEY))
  } catch {
    return defaultLighting()
  }
}
export const saveLighting = (s: LightingState, store: Pick<Storage, 'setItem'>): void => {
  try {
    store.setItem(KEY, JSON.stringify(s))
  } catch {
    /* sem espaço: só não persiste */
  }
}

/** Cor de uma lâmpada pela temperatura (K), aproximação de Tanner Helland, em sRGB → cor linear do three. */
export function kelvinColor(kelvin: number, out = new THREE.Color()): THREE.Color {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592)
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492)
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307
  const c = (v: number) => Math.min(255, Math.max(0, v)) / 255
  return out.setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace)
}
