import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { QUALITY, type QualityName } from './config'

const GrainVignette = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, time: { value: 0 }, grain: { value: 0.035 }, vignette: { value: 0.32 } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float time; uniform float grain; uniform float vignette; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + time) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d) * 1.15);
      c.rgb *= mix(1.0 - vignette, 1.0, v);
      c.rgb += (hash(vUv * 1000.0) - 0.5) * grain;
      gl_FragColor = c;
    }`,
}

export type Post = {
  render(dt: number): void
  setSize(w: number, h: number): void
  setQuality(q: QualityName): void
  /** Fração (0,5 a 1) do pixel ratio da qualidade: resolução dinâmica em movimento. */
  setScale(s: number): void
}

/** Cadeia: render → GTAO (oclusão ambiente) → bloom leve → tone mapping → grão e vinheta. */
export function createComposer(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  quality: QualityName = 'media',
): Post {
  const size = renderer.getSize(new THREE.Vector2())
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  const gtao = new GTAOPass(scene, camera, size.x, size.y)
  gtao.output = GTAOPass.OUTPUT.Default
  gtao.updateGtaoMaterial({ radius: 0.5, distanceExponent: 1.5, thickness: 1.2, scale: 1.1, samples: 16 })
  composer.addPass(gtao)
  // halos e feixes de luz (grupo `lighting-fx`) não entram na oclusão ambiente: viram retângulos escuros
  const gtaoRender = gtao.render.bind(gtao) as (...a: unknown[]) => void
  ;(gtao as unknown as { render: (...a: unknown[]) => void }).render = (...a) => {
    const fx = scene.getObjectByName('lighting-fx')
    const was = fx?.visible ?? true
    if (fx) fx.visible = false
    gtaoRender(...a)
    if (fx) fx.visible = was
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.35, 0.6, 0.95)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const fx = new ShaderPass(GrainVignette)
  composer.addPass(fx)

  let q = quality
  let scale = 1
  /** Sem SSAO nem bloom: renderiza direto na tela (MSAA nativo, sem passes), bem mais leve em GPU integrada. */
  let direct = !QUALITY[q].ssao && !QUALITY[q].bloom
  const apply = () => {
    gtao.enabled = QUALITY[q].ssao
    bloom.enabled = QUALITY[q].bloom
    direct = !QUALITY[q].ssao && !QUALITY[q].bloom
    const pr = Math.min(window.devicePixelRatio, QUALITY[q].pixelRatio) * scale
    renderer.setPixelRatio(pr)
    composer.setPixelRatio(pr)
  }
  apply()
  return {
    render(dt) {
      if (direct) {
        renderer.render(scene, camera)
        return
      }
      fx.uniforms.time.value = (fx.uniforms.time.value + dt) % 100
      composer.render(dt)
    },
    setSize(w, h) {
      renderer.setSize(w, h, false)
      composer.setSize(w, h)
    },
    setQuality(next) {
      q = next
      apply()
    },
    setScale(s) {
      scale = s
      apply()
    },
  }
}
