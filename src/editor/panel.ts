import type { QualityName } from '../config'
import { FURNITURE } from '../furniture/registry'
import { MATERIAL_LABELS, type MaterialId } from '../materials/library'
import { COMBOS, FLOOR_OPTIONS, TILE_OPTIONS, WALL_OPTIONS, type Finishes } from '../room/finishes'
import type { LayoutState } from './layout'

export type PanelApi = {
  layout(): LayoutState
  finishes(): Finishes
  setFinishes(f: Finishes): void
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

const svg = (paths: string) => {
  const t = document.createElement('template')
  t.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`
  return t.content.firstElementChild as SVGElement
}
const ICON = {
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  palette: '<path d="M12 3a9 9 0 100 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.5-1-2.6 0-.9.7-1.5 1.6-1.5H17a4 4 0 004-4c0-4.4-4-8.2-9-8.2z"/><circle cx="7.5" cy="11" r=".8"/><circle cx="10" cy="7.5" r=".8"/><circle cx="14.5" cy="7.5" r=".8"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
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

const dot = (bg: string) => {
  const i = document.createElement('i')
  i.style.background = bg
  return i
}

const group = (title: string, ...kids: Node[]) => h('div', { class: 'group' }, h('h3', { textContent: title }), ...kids)

export function mountPanel(root: HTMLElement, api: PanelApi): { highlight(id: string | null): void; refresh(): void } {
  root.innerHTML = ''

  // ---------- widget: botão + cartão que expande ----------
  const fab = h('button', { class: 'fab', type: 'button', title: 'Personalizar' })
  fab.setAttribute('aria-expanded', 'false')
  const fabIcon = h('span', { class: 'fab-icon' })
  fabIcon.append(svg(ICON.sliders))
  fab.append(fabIcon, h('span', { class: 'fab-label', textContent: 'Personalizar' }))
  const card = h('div', { class: 'card' })
  card.setAttribute('role', 'dialog')
  const setOpen = (open: boolean) => {
    root.classList.toggle('open', open)
    fab.setAttribute('aria-expanded', String(open))
    fabIcon.replaceChildren(svg(open ? ICON.close : ICON.sliders))
  }
  fab.onclick = () => setOpen(!root.classList.contains('open'))
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setOpen(false)
  })
  root.append(fab, card)

  card.append(
    h('header', {}, h('div', { class: 'title', textContent: 'Meu quarto' }), h('div', { class: 'sub', textContent: 'Monte do seu jeito' })),
  )
  const tabs = h('nav', { class: 'tabs' })
  const body = h('div', { class: 'body' })
  card.append(tabs, body)

  const pages = new Map<string, HTMLElement>()
  const tabBtns = new Map<string, HTMLButtonElement>()
  const addTab = (id: string, label: string, icon: string, ...content: Node[]) => {
    const b = h('button', { type: 'button', class: 'tab' })
    b.append(svg(icon), h('span', { textContent: label }))
    b.onclick = () => showTab(id)
    tabBtns.set(id, b)
    tabs.append(b)
    const page = h('div', { class: 'page' }, ...content)
    pages.set(id, page)
    body.append(page)
  }
  const showTab = (id: string) => {
    for (const [k, b] of tabBtns) b.classList.toggle('on', k === id)
    for (const [k, p] of pages) p.classList.toggle('on', k === id)
  }

  // ---------- aba Ambiente ----------
  const comboBtns: HTMLButtonElement[] = []
  const comboGrid = h('div', { class: 'combos' })
  for (const c of COMBOS) {
    const b = h('button', { type: 'button', class: 'combo' })
    const chip = h('span', { class: 'chip' })
    chip.append(dot(c.colors[0]), dot(c.colors[1]))
    b.append(chip, h('strong', { textContent: c.label }), h('small', { textContent: c.note }))
    b.onclick = () => {
      api.setFinishes({ ...c.finishes })
      refresh()
    }
    b.dataset.wall = c.finishes.wall
    b.dataset.floor = c.finishes.floor
    b.dataset.tile = c.finishes.tile
    comboBtns.push(b)
    comboGrid.append(b)
  }

  const wallBtns: HTMLButtonElement[] = []
  const wallRow = h('div', { class: 'swatches' })
  for (const o of WALL_OPTIONS) {
    const b = h('button', { type: 'button', class: 'swatch', title: o.label })
    b.append(dot(o.swatch), h('span', { textContent: o.label }))
    b.dataset.id = o.id
    b.onclick = () => {
      api.setFinishes({ ...api.finishes(), wall: o.id })
      refresh()
    }
    wallBtns.push(b)
    wallRow.append(b)
  }
  const floorBtns: HTMLButtonElement[] = []
  const floorRow = h('div', { class: 'swatches' })
  for (const o of FLOOR_OPTIONS) {
    const b = h('button', { type: 'button', class: 'swatch', title: o.label })
    b.append(dot(o.swatch), h('span', { textContent: o.label }))
    b.dataset.id = o.id
    b.onclick = () => {
      api.setFinishes({ ...api.finishes(), floor: o.id })
      refresh()
    }
    floorBtns.push(b)
    floorRow.append(b)
  }
  const tileBtns: HTMLButtonElement[] = []
  const tileRow = h('div', { class: 'swatches' })
  for (const o of TILE_OPTIONS) {
    const b = h('button', { type: 'button', class: 'swatch', title: o.label })
    b.append(dot(o.swatch), h('span', { textContent: o.label }))
    b.dataset.id = o.id
    b.onclick = () => {
      api.setFinishes({ ...api.finishes(), tile: o.id })
      refresh()
    }
    tileBtns.push(b)
    tileRow.append(b)
  }
  addTab('ambiente', 'Ambiente', ICON.palette, group('Combinações', comboGrid), group('Paredes', wallRow), group('Piso', floorRow), group('Azulejo (guarda-roupa)', tileRow))

  // ---------- aba Móveis ----------
  const list = h('div', { class: 'items' })
  const rows = new Map<string, HTMLElement>()
  const checks = new Map<string, HTMLInputElement>()
  for (const f of FURNITURE) {
    const cb = h('input', { type: 'checkbox' })
    cb.onchange = () => api.setOn(f.id, cb.checked)
    checks.set(f.id, cb)
    const toggle = h('label', { class: 'switch' }, cb, h('span', { class: 'knob' }))
    const name = h('span', { class: 'name', textContent: f.label })
    name.onclick = () => api.select(f.id)
    const row = h('div', { class: 'row' }, toggle, name)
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
  const reset = h('button', { textContent: 'Reiniciar', type: 'button' })
  reset.onclick = () => api.reset()
  const exp = h('button', { textContent: 'Exportar', type: 'button' })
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
  const imp = h('button', { textContent: 'Importar', type: 'button' })
  imp.onclick = () => file.click()
  addTab(
    'moveis',
    'Móveis',
    ICON.cube,
    group('Objetos', list),
    group('Disposição', h('div', { class: 'btns' }, reset, exp, imp, file)),
    h('p', { class: 'hint', textContent: 'Arraste para mover · Q/E giram 15° · Shift solta o encaixe · Delete remove (volta pela lista).' }),
  )

  // ---------- aba Vista ----------
  addTab(
    'vista',
    'Vista',
    ICON.eye,
    group('Câmera', segmented([['porta', 'Da porta'], ['canto-mesa', 'Da mesa'], ['cima', 'De cima']], '', (v) => api.setPreset(v as 'porta' | 'canto-mesa' | 'cima'))),
    group('Navegação', segmented([['orbita', 'Órbita'], ['primeira-pessoa', 'Andar (WASD)']], 'orbita', (v) => api.setCameraMode(v as 'orbita' | 'primeira-pessoa'))),
    group('Luz', segmented([['noite', 'Noite'], ['dia', 'Dia']], 'noite', (v) => api.setLight(v as 'noite' | 'dia'))),
    group('Qualidade', segmented([['media', 'Média'], ['alta', 'Alta']], 'media', (v) => api.setQuality(v as QualityName))),
  )

  showTab('ambiente')

  const refresh = () => {
    const l = api.layout()
    for (const [id, cb] of checks) cb.checked = l.items[id].on
    for (const sel of card.querySelectorAll<HTMLSelectElement>('select[data-item]')) {
      const def = FURNITURE.find((f) => f.id === sel.dataset.item)!
      sel.value = l.items[def.id].materials[def.materialSlots[0].slot]
    }
    const f = api.finishes()
    for (const b of wallBtns) b.classList.toggle('on', b.dataset.id === f.wall)
    for (const b of floorBtns) b.classList.toggle('on', b.dataset.id === f.floor)
    for (const b of tileBtns) b.classList.toggle('on', b.dataset.id === f.tile)
    for (const b of comboBtns) b.classList.toggle('on', b.dataset.wall === f.wall && b.dataset.floor === f.floor && b.dataset.tile === f.tile)
  }
  refresh()
  return {
    refresh,
    highlight(id) {
      for (const [k, row] of rows) row.classList.toggle('sel', k === id)
      if (id) rows.get(id)?.scrollIntoView({ block: 'nearest' })
    },
  }
}
