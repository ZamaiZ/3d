import * as THREE from 'three'

function showMessage(text: string) {
  const el = document.getElementById('msg')
  if (!el) return
  el.textContent = text
  el.style.display = 'grid'
}

/** Cria o renderer; sem WebGL mostra uma mensagem clara e devolve null. */
export function createRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer | null {
  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch {
    showMessage('Seu navegador não conseguiu iniciar o WebGL. Atualize o navegador ou ative a aceleração de hardware.')
    return null
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // a cena é quase estática: o mapa de sombras só é refeito quando algo muda (markShadowsDirty)
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  // o redimensionamento fica com o composer (main.ts), que respeita o pixelRatio da qualidade escolhida
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    showMessage('O contexto gráfico foi perdido. Recarregue a página.')
  })
  return renderer
}
