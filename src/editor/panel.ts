import type { QualityName } from '../config'
import { FURNITURE } from '../furniture/registry'
import { MATERIAL_LABELS, type MaterialId } from '../materials/library'
import type { LayoutState } from './layout'

export type PanelApi = {
  layout(): LayoutState
  setOn(id: string, on: boolean): void
  setMaterial(id: string, slot: string, m: MaterialId): void
  select(id: string | null): void
  reset(): void
  setQuality(q: QualityName): void
  setLight(m: 'noite' | 'dia'): void
  setPreset(id: 'porta' | 'canto-mesa' | 'cima'): void
  setCameraMode(m: 'orbita' | 'primeira-pessoa'): void
  exportJson(): string
  importJson(json: string): void
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...kids: (Node | string)[]) => {
  const el = document.createElement(tag)
  const { class: cls, ...rest } = props as { class?: string }
  if (cls) el.className = cls
  Object.assign(el, rest)
  el.append(...kids)
  return el
}

function segmented(options: [string, string][], initial: string, onPick: (v: string) => void): HTMLElement {
  const wrap = h('div', { class: 'seg' })
  const buttons = options.map(([v, label]) => {
    const b = h('button', { textContent: label, type: 'button' })
    b.onclick = () => {
      buttons.forEach((x) => x.classList.remove('on'))
      b.classList.add('on')
      onPick(v)
    }
    if (v === initial) b.classList.add('on')
    wrap.append(b)
    return b
  })
  return wrap
}

export function mountPanel(root: HTMLElement, api: PanelApi): { highlight(id: string | null): void; refresh(): void } {
  root.innerHTML = ''
  root.append(h('h1', { textContent: 'Meu quarto' }))

  const section = (title: string, ...kids: Node[]) => root.append(h('section', {}, h('h2', { textContent: title }), ...kids))

  section(
    'Câmera',
    segmented([['porta', 'Da porta'], ['canto-mesa', 'Da mesa'], ['cima', 'De cima']], '', (v) => api.setPreset(v as 'porta' | 'canto-mesa' | 'cima')),
    segmented([['orbita', 'Órbita'], ['primeira-pessoa', 'Andar (WASD)']], 'orbita', (v) => api.setCameraMode(v as 'orbita' | 'primeira-pessoa')),
  )
  section(
    'Cena',
    segmented([['noite', 'Noite'], ['dia', 'Dia']], 'noite', (v) => api.setLight(v as 'noite' | 'dia')),
    segmented([['media', 'Qualidade média'], ['alta', 'Alta']], 'media', (v) => api.setQuality(v as QualityName)),
  )

  const list = h('div', { class: 'items' })
  const rows = new Map<string, HTMLElement>()
  const checks = new Map<string, HTMLInputElement>()
  for (const f of FURNITURE) {
    const cb = h('input', { type: 'checkbox' })
    cb.onchange = () => api.setOn(f.id, cb.checked)
    checks.set(f.id, cb)
    const name = h('span', { textContent: f.label })
    name.onclick = () => api.select(f.id)
    const row = h('div', { class: 'row' }, cb, name)
    for (const slot of f.materialSlots) {
      const sel = h('select')
      for (const m of slot.allowed) sel.append(h('option', { value: m, textContent: MATERIAL_LABELS[m] }))
      sel.value = api.layout().items[f.id].materials[slot.slot]
      sel.onchange = () => api.setMaterial(f.id, slot.slot, sel.value as MaterialId)
      sel.dataset.item = f.id
      row.append(sel)
    }
    rows.set(f.id, row)
    list.append(row)
  }
  section('Objetos', list)

  const reset = h('button', { textContent: 'Reiniciar disposição', type: 'button' })
  reset.onclick = () => api.reset()
  const exp = h('button', { textContent: 'Exportar JSON', type: 'button' })
  exp.onclick = () => {
    const a = h('a', { href: URL.createObjectURL(new Blob([api.exportJson()], { type: 'application/json' })), download: 'quarto-layout.json' })
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const file = h('input', { type: 'file', accept: 'application/json' })
  file.style.display = 'none'
  file.onchange = async () => {
    const f = file.files?.[0]
    if (f) api.importJson(await f.text())
    file.value = ''
  }
  const imp = h('button', { textContent: 'Importar JSON', type: 'button' })
  imp.onclick = () => file.click()
  section('Disposição', h('div', { class: 'btns' }, reset, exp, imp, file))
  root.append(
    h('p', { class: 'hint', textContent: 'Clique e arraste para mover · Q/E giram 15° · Shift solta o encaixe · Delete remove (volta pela lista).' }),
  )

  const refresh = () => {
    const l = api.layout()
    for (const [id, cb] of checks) cb.checked = l.items[id].on
    for (const sel of root.querySelectorAll<HTMLSelectElement>('select[data-item]')) {
      const def = FURNITURE.find((f) => f.id === sel.dataset.item)!
      sel.value = l.items[def.id].materials[def.materialSlots[0].slot]
    }
  }
  refresh()
  return {
    refresh,
    highlight(id) {
      for (const [k, row] of rows) row.classList.toggle('sel', k === id)
    },
  }
}
