import * as THREE from 'three'

let haloTex: THREE.CanvasTexture | null = null
/** Gradiente radial branco: vira halo ao ser tingido pela cor da fonte. */
export function haloTexture(): THREE.CanvasTexture {
  if (haloTex) return haloTex
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  // queda suave (aprox. gaussiana): centro forte, borda zerada
  for (let i = 0; i <= 8; i++) {
    const t = i / 8
    gr.addColorStop(t, `rgba(255,255,255,${Math.pow(1 - t, 2.4).toFixed(4)})`)
  }
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  haloTex = new THREE.CanvasTexture(c)
  haloTex.colorSpace = THREE.SRGBColorSpace
  return haloTex
}

export function makeHalo(w: number, h: number): THREE.Sprite {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: true }))
  s.scale.set(w, h, 1)
  s.renderOrder = 5
  return s
}

const coneVert = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying float vT;
  uniform float uLen;
  void main() {
    vT = clamp(position.z / uLen, 0.0, 1.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = -mv.xyz;
    vN = normalMatrix * normal;
    gl_Position = projectionMatrix * mv;
  }
`
const coneFrag = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vN;
  varying vec3 vV;
  varying float vT;
  void main() {
    float rim = abs(dot(normalize(vN), normalize(vV)));
    float a = pow(1.0 - vT, 1.7) * pow(rim, 2.4) * smoothstep(0.0, 0.06, vT);
    gl_FragColor = vec4(uColor, a * uOpacity);
  }
`

/** Cone de luz visível (feixe): vértice na fonte, eixo em +z local, apaga para a base e nas bordas. Aditivo e sem escrita de profundidade. */
export function makeCone(len: number, radius: number): THREE.Mesh {
  const geo = new THREE.ConeGeometry(radius, len, 40, 1, true)
  geo.translate(0, -len / 2, 0) // vértice na origem, base em -y
  geo.rotateX(-Math.PI / 2) // eixo para +z
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color('#ffffff') }, uOpacity: { value: 0 }, uLen: { value: len } },
    vertexShader: coneVert,
    fragmentShader: coneFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })
  const m = new THREE.Mesh(geo, mat)
  m.renderOrder = 4
  m.frustumCulled = false
  return m
}
