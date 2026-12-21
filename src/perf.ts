import type * as THREE from 'three'

/** Overlay de desempenho (abrir com ?perf=1): ms médio/p95/pior e contadores do renderer. */
export function createPerfOverlay(renderer: THREE.WebGLRenderer) {
  const el = document.createElement('pre')
  el.style.cssText =
    'position:fixed;left:8px;bottom:8px;margin:0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;color:#9f9;background:#000a;border-radius:6px;z-index:99;pointer-events:none;white-space:pre'
  document.body.appendChild(el)
  const buf: number[] = []
  let last = performance.now()
  let shown = 0
  return {
    tick() {
      const now = performance.now()
      if (now - last < 200) buf.push(now - last) // ignora os quadros de segurança da cena parada
      last = now
      if (buf.length > 120) buf.shift()
      if (now - shown < 500) return
      shown = now
      if (!buf.length) return
      const s = [...buf].sort((a, b) => a - b)
      const avg = buf.reduce((a, b) => a + b, 0) / buf.length
      const i = renderer.info
      el.textContent =
        `${avg.toFixed(1)} ms (${(1000 / avg).toFixed(0)} fps)  p95 ${s[Math.floor(s.length * 0.95)].toFixed(1)}  max ${s[s.length - 1].toFixed(1)}\n` +
        `draws ${i.render.calls}  tris ${i.render.triangles}  prog ${i.programs?.length ?? 0}  tex ${i.memory.textures}  geo ${i.memory.geometries}\n` +
        `pr ${renderer.getPixelRatio().toFixed(2)}`
    },
  }
}
