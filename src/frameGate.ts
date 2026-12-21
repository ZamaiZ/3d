import * as THREE from 'three'

/** Degraus de resolução (fração do pixel ratio da qualidade) usados enquanto a imagem está em movimento. */
const STEPS = [1, 0.88, 0.78, 0.7]
/** Tempo de quadro-alvo (ms) em movimento e com a cena parada mas animada (efeitos de LED). */
const BUDGET_MOVING = 18
const BUDGET_ANIMATED = 100
/** Depois de parar, espera isto antes de refazer o quadro em resolução cheia. */
const SETTLE_MS = 50
/** Quadro de segurança: se nada avisou mudança, redesenha a esta cadência. */
const HEARTBEAT_MS = 250
/** Efeitos de LED (arco-íris, respirar) são lentos: 15 quadros/s bastam e a cena parada segue em resolução cheia. */
const ANIM_MS = 66

export type FrameGate = {
  /** Algo na cena pode ter mudado (entrada, painel, edição): desenha no próximo quadro. */
  invalidate(): void
  /** Chamar uma vez por quadro de animação; devolve se deve desenhar. */
  shouldRender(now: number): boolean
  /** Chamar logo depois de desenhar, com o tempo (ms) desde o desenho anterior. */
  rendered(now: number): void
}

/**
 * Controla QUANDO e COM QUE resolução desenhar:
 *  - cena parada e sem efeito animado: não desenha (só um quadro de segurança a cada 250 ms);
 *  - em movimento: resolução cai por degraus se o quadro passar do orçamento, e volta quando sobra folga;
 *  - ao parar: um quadro final em resolução cheia (nitidez total em repouso).
 */
export function createFrameGate(opts: {
  camera: THREE.PerspectiveCamera
  isAnimating(): boolean
  setScale(s: number): void
}): FrameGate {
  const { camera } = opts
  const pos = new THREE.Vector3().copy(camera.position)
  const quat = new THREE.Quaternion().copy(camera.quaternion)
  let fov = camera.fov
  let dirty = true
  let lastInput = 0
  let lastMove = 0
  let lastRender = 0
  // dois controladores de resolução independentes: em movimento (orçamento apertado) e parado com LEDs animados
  const ctl = {
    move: { step: 0, ema: 16, last: 0, up: 1500, budget: BUDGET_MOVING },
    anim: { step: 0, ema: 30, last: 0, up: 1500, budget: BUDGET_ANIMATED },
  }
  let applied = 1

  const apply = (s: number) => {
    if (s === applied) return
    applied = s
    opts.setScale(s)
  }

  return {
    invalidate() {
      dirty = true
      lastInput = performance.now()
    },
    shouldRender(now) {
      if (!pos.equals(camera.position) || !quat.equals(camera.quaternion) || fov !== camera.fov) {
        pos.copy(camera.position)
        quat.copy(camera.quaternion)
        fov = camera.fov
        lastMove = now
        dirty = true
      }
      const active = now - lastMove < SETTLE_MS || now - lastInput < SETTLE_MS
      const animated = opts.isAnimating()
      // resolução: reduzida enquanto há movimento/entrada ou efeito animado; cheia só quando tudo está quieto
      const wantStep = active ? ctl.move.step : animated ? ctl.anim.step : 0
      const scale = STEPS[wantStep]
      if (scale !== applied) {
        apply(scale)
        dirty = true
      }
      if (dirty) return true
      if (animated && now - lastRender >= ANIM_MS) return true
      return now - lastRender >= HEARTBEAT_MS
    },
    rendered(now) {
      const delta = now - lastRender
      lastRender = now
      dirty = false
      const animated = opts.isAnimating()
      const active = now - lastMove < SETTLE_MS || now - lastInput < SETTLE_MS
      if (!active && !animated) return // quadro de repouso: não serve de medida
      if (delta > 400) return // pausa longa (aba escondida, compilação de shader): ignora
      const c = active ? ctl.move : ctl.anim
      c.ema += (delta - c.ema) * 0.25
      c.up = Math.max(1500, c.up * 0.995)
      if (now - c.last < 350) return
      if (c.ema > c.budget * 1.15 && c.step < STEPS.length - 1) {
        c.step++
        c.last = now
        c.up = Math.min(c.up * 1.5, 8000) // subir de novo falhou antes: espera mais
      } else if (c.ema < c.budget * 0.6 && c.step > 0 && now - c.last > c.up) {
        c.step--
        c.last = now
        c.ema = c.budget
      }
    },
  }
}
