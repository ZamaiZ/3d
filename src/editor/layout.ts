import { FURNITURE } from '../furniture/registry'
import type { MaterialId } from '../materials/library'

/** `y`: altura em metros acima da base do móvel (0 = apoiado no piso ou sobre a mesa). */
export type ItemState = { x: number; z: number; y: number; rotY: number; on: boolean; materials: Record<string, MaterialId> }
/** `setup`: versão da disposição do computador sobre a mesa; layouts salvos antes dela são reposicionados uma vez. */
export const SETUP_VERSION = 4
export type LayoutState = { version: 1; setup?: number; items: Record<string, ItemState> }

const KEY = 'quarto3d.layout.v2'

function defaultItem(id: string): ItemState {
  const d = FURNITURE.find((f) => f.id === id)!
  return {
    x: d.defaultPlacement.x,
    z: d.defaultPlacement.z,
    y: 0,
    rotY: d.defaultPlacement.rotY,
    on: d.defaultOn,
    materials: Object.fromEntries(d.materialSlots.map((s) => [s.slot, s.current])),
  }
}

export function defaultLayout(): LayoutState {
  return { version: 1, setup: SETUP_VERSION, items: Object.fromEntries(FURNITURE.map((f) => [f.id, defaultItem(f.id)])) }
}

export function serializeLayout(s: LayoutState): string {
  return JSON.stringify(s)
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** Nunca lança: JSON ruim, versão diferente ou ids desconhecidos voltam ao padrão (item a item quando dá). */
export function parseLayout(json: string): LayoutState {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return defaultLayout()
  }
  if (!raw || typeof raw !== 'object' || (raw as { version?: unknown }).version !== 1) return defaultLayout()
  const items = (raw as { items?: unknown }).items
  const out = defaultLayout()
  out.setup = num((raw as { setup?: unknown }).setup, 0)
  if (!items || typeof items !== 'object') return out
  for (const def of FURNITURE) {
    const it = (items as Record<string, unknown>)[def.id]
    if (!it || typeof it !== 'object') continue
    const base = out.items[def.id]
    const o = it as Record<string, unknown>
    const mats: Record<string, MaterialId> = { ...base.materials }
    if (o.materials && typeof o.materials === 'object') {
      for (const slot of def.materialSlots) {
        const m = (o.materials as Record<string, unknown>)[slot.slot]
        if (typeof m === 'string' && (slot.allowed as string[]).includes(m)) mats[slot.slot] = m as MaterialId
      }
    }
    out.items[def.id] = {
      x: num(o.x, base.x),
      z: num(o.z, base.z),
      y: Math.max(0, num(o.y, 0)),
      rotY: num(o.rotY, base.rotY),
      on: typeof o.on === 'boolean' ? o.on : base.on,
      materials: mats,
    }
  }
  return out
}

export function saveToStorage(s: LayoutState, store: Pick<Storage, 'setItem'>): void {
  try {
    store.setItem(KEY, serializeLayout(s))
  } catch {
    /* sem espaço ou modo privado: o layout só não persiste */
  }
}

export function loadFromStorage(store: Pick<Storage, 'getItem'>): LayoutState {
  try {
    const v = store.getItem(KEY)
    return v ? parseLayout(v) : defaultLayout()
  } catch {
    return defaultLayout()
  }
}
