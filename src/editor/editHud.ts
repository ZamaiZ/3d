export type HudField = 'x' | 'z' | 'y' | 'rot'
export type HudAction = 'rot90' | 'wall' | 'reset' | 'undo' | 'redo' | 'exit' | 'delete'
export type HudInfo = { name: string; x: number; z: number; y: number; rotDeg: number }
export type WallLabel = { sx: number; sy: number; text: string; show: boolean }

const FIELDS: { id: HudField; label: string; unit: string; step: number; fine: number }[] = [
  { id: 'x', label: 'X', unit: 'cm', step: 5, fine: 1 },
  { id: 'z', label: 'Z', unit: 'cm', step: 5, fine: 1 },
  { id: 'y', label: 'Altura', unit: 'cm', step: 5, fine: 1 },
  { id: 'rot', label: 'Giro', unit: '°', step: 15, fine: 1 },
]

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}

const fmt = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',')

/** Barra de edição de posicionamento (dock inferior), rótulos de distância e avisos curtos. */
export function createEditHud(opts: { onField(f: HudField, value: number): void; onAction(a: HudAction): void }) {
  const root = el('div')
  root.id = 'edit-hud'
  root.hidden = true
  root.setAttribute('role', 'toolbar')
  root.setAttribute('aria-label', 'Edição de posicionamento')

  // cabeçalho
  const head = el('div', 'eh-head')
  const badge = el('span', 'eh-badge', 'Posicionar')
  const name = el('strong', 'eh-name')
  const warn = el('span', 'eh-warn', 'Bloqueado: parede ou outro móvel')
  warn.hidden = true
  const exit = el('button', 'eh-exit', 'Sair · Esc')
  exit.type = 'button'
  exit.onclick = () => opts.onAction('exit')
  head.append(badge, name, warn, el('span', 'eh-spacer'), exit)

  // campos
  const inputs = new Map<HudField, HTMLInputElement>()
  const current: Record<HudField, number> = { x: 0, z: 0, y: 0, rot: 0 }
  const row = el('div', 'eh-fields')
  for (const f of FIELDS) {
    const wrap = el('label', 'eh-field')
    wrap.append(el('span', 'eh-label', f.label))
    const box = el('div', 'eh-num')
    const minus = el('button', 'eh-step', '−')
    const plus = el('button', 'eh-step', '+')
    minus.type = plus.type = 'button'
    minus.tabIndex = plus.tabIndex = -1
    const input = el('input')
    input.type = 'text'
    input.inputMode = 'decimal'
    input.autocomplete = 'off'
    input.spellcheck = false
    input.setAttribute('aria-label', `${f.label} (${f.unit})`)
    const apply = (v: number) => opts.onField(f.id, v)
    minus.onclick = (e) => apply(current[f.id] - (e.shiftKey ? f.fine : f.step))
    plus.onclick = (e) => apply(current[f.id] + (e.shiftKey ? f.fine : f.step))
    const commit = () => {
      const v = parseFloat(input.value.replace(',', '.'))
      if (Number.isFinite(v)) apply(v)
      else input.value = fmt(current[f.id])
    }
    input.onkeydown = (e) => {
      e.stopPropagation() // as teclas do campo não mexem no móvel
      if (e.key === 'Enter') {
        commit()
        input.blur()
      } else if (e.key === 'Escape') {
        input.value = fmt(current[f.id])
        input.blur()
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        const s = e.shiftKey ? f.fine : f.step
        apply(current[f.id] + (e.key === 'ArrowUp' ? s : -s))
      }
    }
    input.onblur = commit
    input.onfocus = () => input.select()
    box.append(minus, input, el('em', 'eh-unit', f.unit), plus)
    wrap.append(box)
    row.append(wrap)
    inputs.set(f.id, input)
  }

  // ações
  const actions = el('div', 'eh-actions')
  const mk = (label: string, title: string, a: HudAction) => {
    const b = el('button', 'eh-btn', label)
    b.type = 'button'
    b.title = title
    b.onclick = () => opts.onAction(a)
    actions.append(b)
    return b
  }
  mk('Girar 90°', 'Gira 90° (Q / E giram 15°)', 'rot90')
  mk('Encostar na parede', 'Encosta na parede mais próxima, de frente para o quarto', 'wall')
  mk('Posição original', 'Volta à posição inicial do móvel', 'reset')
  actions.append(el('span', 'eh-spacer'))
  const undo = mk('↶ Desfazer', 'Ctrl + Z', 'undo')
  const redo = mk('↷ Refazer', 'Ctrl + Y', 'redo')
  mk('Remover', 'Delete', 'delete').classList.add('danger')

  const hint = el('div', 'eh-hint')
  hint.innerHTML =
    '<b>Arraste</b> setas, quadrado ou anel · <b>Setas</b> movem 5 cm · <b>PgUp / PgDn</b> altura · <b>Q / E</b> giram 15° · <b>Shift</b> = fino (0,5 cm) · <b>Ctrl</b> = grade 5 cm · <b>Ctrl+Z / Y</b>'

  root.append(head, row, actions, hint)
  document.body.append(root)

  // distâncias até as paredes
  const labels = el('div')
  labels.id = 'edit-labels'
  labels.hidden = true
  const labelEls = [0, 1, 2, 3].map(() => {
    const e = el('span', 'eh-dist')
    labels.append(e)
    return e
  })
  document.body.append(labels)

  const toastEl = el('div')
  toastEl.id = 'edit-toast'
  toastEl.setAttribute('role', 'status')
  toastEl.setAttribute('aria-live', 'polite')
  document.body.append(toastEl)
  let toastTimer = 0

  const sync = (info: HudInfo) => {
    name.textContent = info.name
    current.x = info.x
    current.z = info.z
    current.y = info.y
    current.rot = info.rotDeg
    for (const f of FIELDS) {
      const input = inputs.get(f.id)!
      if (document.activeElement !== input) input.value = fmt(current[f.id])
    }
  }

  return {
    show(info: HudInfo) {
      sync(info)
      root.hidden = false
      labels.hidden = false
      requestAnimationFrame(() => root.classList.add('on'))
    },
    hide() {
      root.classList.remove('on')
      root.hidden = true
      labels.hidden = true
      warn.hidden = true
    },
    update: sync,
    setBlocked(b: boolean) {
      warn.hidden = !b
    },
    setHistory(canUndo: boolean, canRedo: boolean) {
      undo.disabled = !canUndo
      redo.disabled = !canRedo
    },
    setWalls(list: WallLabel[]) {
      list.forEach((l, i) => {
        const e = labelEls[i]
        e.style.display = l.show ? '' : 'none'
        if (l.show) {
          e.textContent = l.text
          e.style.transform = `translate(-50%, -50%) translate(${l.sx}px, ${l.sy}px)`
        }
      })
    },
    toast(text: string) {
      toastEl.textContent = text
      toastEl.classList.add('on')
      window.clearTimeout(toastTimer)
      toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 1600)
    },
    get visible() {
      return !root.hidden
    },
    dispose() {
      root.remove()
      labels.remove()
      toastEl.remove()
    },
  }
}

export type EditHud = ReturnType<typeof createEditHud>
