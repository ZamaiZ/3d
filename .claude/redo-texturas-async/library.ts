import * as THREE from 'three'
import { clamp01, lerp, makeRng, makeTileFbm, smoothstep } from './noise'
import { bakePbr, type PbrSpec } from './pbr'

export type MaterialId =
  | 'porcelain'
  | 'plaster'
  | 'ceiling'
  | 'baseboard'
  | 'pine'
  | 'honeyWood'
  | 'whiteLacquer'
  | 'patchwork'
  | 'aluminum'
  | 'blackPlastic'
  | 'fur'
  | 'screen'
  | 'azulejoX'
  | 'wallSand'
  | 'wallGreige'
  | 'wallSage'
  | 'wallOffwhite'
  | 'ceilingSoft'
  | 'baseboardSoft'
  | 'floorOak'
  | 'floorConcrete'
  | 'tileSubway'
  | 'tileSlat'
  | 'blackMelamine'
  | 'blackMetal'
  | 'leatherBrown'
  | 'leatherBlack'
  | 'leatherTan'
  | 'chrome'
  | 'cinnamonWood'
  | 'offWhiteMatte'
  | 'suedeBlack'

export const MATERIAL_LABELS: Record<MaterialId, string> = {
  porcelain: 'Porcelanato',
  plaster: 'Reboco',
  ceiling: 'Teto',
  baseboard: 'Rodapé',
  pine: 'Pinho avermelhado',
  honeyWood: 'Madeira mel',
  whiteLacquer: 'Laca branca',
  patchwork: 'Colcha patchwork',
  aluminum: 'Alumínio',
  blackPlastic: 'Plástico preto',
  fur: 'Felpudo bege',
  screen: 'Tela',
  azulejoX: 'Azulejo em X',
  wallSand: 'Areia (linho)',
  wallGreige: 'Greige',
  wallSage: 'Verde-sálvia',
  wallOffwhite: 'Off-white',
  ceilingSoft: 'Teto branco-gelo',
  baseboardSoft: 'Rodapé branco-gelo',
  floorOak: 'Carvalho claro',
  floorConcrete: 'Cimento claro',
  tileSubway: 'Azulejo tijolinho',
  tileSlat: 'Ripado de carvalho',
  blackMelamine: 'Preto fosco (MDP)',
  blackMetal: 'Metal preto',
  leatherBrown: 'Couro marrom',
  leatherBlack: 'Couro preto',
  leatherTan: 'Couro caramelo',
  chrome: 'Cromado',
  cinnamonWood: 'Madeira cinamomo',
  offWhiteMatte: 'Off-white fosco',
  suedeBlack: 'Suede preto',
}

type RGB = [number, number, number]
const hex = (s: string): RGB => {
  const n = parseInt(s.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k]

/** Variação de tom por peça de porcelanato, determinística: 0.97..1.03. */
export function tintVariation(col: number, row: number): number {
  const r = makeRng(col * 73856093 + row * 19349663 + 7)
  return 0.97 + r() * 0.06
}

function applyPbr(m: THREE.MeshStandardMaterial, spec: PbrSpec, normalScale = 1) {
  const set = bakePbr(spec)
  m.map = set.map
  m.normalMap = set.normalMap
  m.normalScale.set(normalScale, normalScale)
  m.roughnessMap = set.roughnessMap
  m.aoMap = set.aoMap
  m.roughness = 1
  m.metalness = 0
}

function porcelain(): THREE.MeshStandardMaterial {
  // a textura cobre 3×3 peças de 60 cm (1,8 m); o piso repete essa área
  const size = 1024
  const cells = 3
  const grout = 0.011
  const fbm = makeTileFbm(31, 3, 4)
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size,
      repeat: [3.5 / 1.8, 3.6 / 1.8],
      normalStrength: 2.2,
      sample: (u, v) => {
        const cu = u * cells
        const cv = v * cells
        const col = Math.floor(cu)
        const row = Math.floor(cv)
        const fu = cu - col
        const fv = cv - row
        const edge = Math.min(fu, 1 - fu, fv, 1 - fv)
        const inGrout = edge < grout
        const soft = smoothstep(grout * 0.4, grout * 1.4, edge)
        const tint = tintVariation(col, row)
        const cloud = fbm(u, v)
        const tile = mul(mix(hex('#ecebe7'), hex('#f6f5f1'), cloud), tint)
        const groutCol = hex('#9d9a93')
        return {
          albedo: inGrout ? mix(groutCol, tile, soft) : tile,
          height: 0.5 + 0.5 * soft - (inGrout ? 0.35 : 0),
          roughness: lerp(0.9, 0.18 + 0.1 * cloud, soft),
          ao: lerp(0.45, 1, soft),
        }
      },
    },
    1,
  )
  m.roughness = 1
  return m
}

function plaster(base: string, stains: number, seed: number, repeat: [number, number], soft = false): THREE.MeshStandardMaterial {
  const cloud = makeTileFbm(seed, 2, 5)
  const trowel = makeTileFbm(seed + 1, 4, 4)
  const grain = makeTileFbm(seed + 2, 64, 2)
  const stain = makeTileFbm(seed + 3, 3, 5)
  const lit = hex(base)
  const dark = mul(lit, soft ? 0.9 : 0.72)
  const mold = soft ? mul(lit, 0.8) : hex('#5a5852')
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 512, // reboco é de baixa frequência: 512 dá ~5 mm/texel na parede e assa 4× mais rápido,
      repeat,
      normalStrength: soft ? 0.9 : 1.6,
      sample: (u, v) => {
        const c = cloud(u, v)
        const t = trowel(u * 1.0, v * 6.0 % 1)
        const g = grain(u, v)
        let col = mix(dark, lit, clamp01(0.35 + c * 0.9))
        col = mul(col, 0.94 + t * 0.12)
        const s = smoothstep(0.62, 0.82, stain(u, v)) * stains * 0.7
        col = mix(col, mold, s * 0.55)
        return {
          albedo: mul(col, 0.97 + g * 0.06),
          height: 0.45 * c + 0.3 * t + 0.25 * g,
          roughness: 0.9 + 0.08 * g,
          ao: 0.8 + 0.2 * c,
        }
      },
    },
    1,
  )
  return m
}

function wood(light: string, dark: string, seed: number, gloss: number, knots: boolean): THREE.MeshPhysicalMaterial {
  const rings = makeTileFbm(seed, 2, 4)
  const fine = makeTileFbm(seed + 1, 8, 3)
  const knotField = makeTileFbm(seed + 2, 3, 2)
  const a = hex(light)
  const b = hex(dark)
  const m = new THREE.MeshPhysicalMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [1, 1],
      normalStrength: 1.4,
      sample: (u, v) => {
        // veio ao longo de v: ruído esticado em um eixo e um padrão de anéis ondulados
        const warp = rings(u * 0.5, v * 0.5)
        const ring = 0.5 + 0.5 * Math.sin((u + warp * 0.5) * Math.PI * 2 * 4)
        const streak = 0.85 * fine(u, 0.37) + 0.15 * fine(u, v)
        let t = clamp01(0.3 * ring + 0.7 * streak)
        let k = 0
        if (knots) {
          k = smoothstep(0.78, 0.9, knotField(u, v))
          t = lerp(t, 0.95, k)
        }
        const col = mix(a, b, t)
        return {
          albedo: mul(col, 0.95 + 0.1 * streak),
          height: 0.6 * ring + 0.4 * streak,
          roughness: lerp(0.55, 0.3, gloss) + 0.12 * streak,
          ao: 0.85 + 0.15 * ring,
        }
      },
    },
    0.8,
  )
  m.clearcoat = gloss * 0.7
  m.clearcoatRoughness = 0.25
  return m
}

function patchwork(): THREE.MeshStandardMaterial {
  const cells = 5
  const weave = makeTileFbm(61, 96, 1)
  const r = makeRng(5)
  const palette = ['#f7e7b4', '#b5d3f0', '#f4a9c4', '#f6dd5a', '#c4a8ea', '#fbf1e3', '#f7b36a', '#a9dcc6']
  const cellCol: RGB[] = []
  const cellPat: number[] = []
  for (let i = 0; i < cells * cells; i++) {
    cellCol.push(hex(palette[Math.floor(r() * palette.length)]))
    cellPat.push(Math.floor(r() * 3))
  }
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [1, 1],
      normalStrength: 1.2,
      sample: (u, v) => {
        const cu = u * cells
        const cv = v * cells
        const ci = Math.floor(cu) + Math.floor(cv) * cells
        const fu = cu - Math.floor(cu)
        const fv = cv - Math.floor(cv)
        const w = weave(u, v)
        let col = cellCol[ci]
        const pat = cellPat[ci]
        if (pat === 0 && Math.abs(fu - fv) < 0.07) col = mul(col, 0.8)
        if (pat === 1 && Math.sin(fv * Math.PI * 8) > 0.55) col = mul(col, 0.72)
        if (pat === 2 && Math.hypot(fu - 0.5, fv - 0.5) < 0.18) col = mix(col, [1, 1, 1], 0.5)
        const seam = Math.min(fu, 1 - fu, fv, 1 - fv) < 0.02
        if (seam) col = mul(col, 0.75)
        return { albedo: mul(col, 0.94 + w * 0.1), height: 0.4 + 0.6 * w, roughness: 0.95, ao: seam ? 0.7 : 1 }
      },
    },
    0.9,
  )
  return m
}

function fur(): THREE.MeshStandardMaterial {
  const a = makeTileFbm(71, 128, 2)
  const b = makeTileFbm(72, 24, 3)
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [1, 1],
      normalStrength: 3,
      sample: (u, v) => {
        const hair = a(u, v)
        const clump = b(u, v)
        const col = mul(mix(hex('#a89480'), hex('#c9b8a3'), clump), 0.85 + hair * 0.3)
        return { albedo: col, height: hair * 0.7 + clump * 0.3, roughness: 1, ao: 0.55 + 0.45 * hair }
      },
    },
    1.2,
  )
  return m
}

function azulejoX(): THREE.MeshStandardMaterial {
  // célula de 40 cm = 2×2 azulejos de 20 cm; faixas pretas nas duas diagonais formam o losango
  const tile = makeTileFbm(81, 4, 3)
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [2.5, 2.5],
      normalStrength: 1.8,
      sample: (u, v) => {
        const fu = u * 2 - Math.floor(u * 2)
        const fv = v * 2 - Math.floor(v * 2)
        const edge = Math.min(fu, 1 - fu, fv, 1 - fv)
        const grout = edge < 0.012
        const d1 = Math.abs(u - v)
        const d2 = Math.abs(u + v - 1)
        const band = Math.min(d1, d2, Math.abs(u + v), Math.abs(u + v - 2), Math.abs(u - v + 1), Math.abs(u - v - 1)) < 0.075
        const t = tile(u, v)
        let col: RGB = mul(mix(hex('#dedbd2'), hex('#efece4'), t), 1)
        if (band) col = mix(hex('#1b1b1d'), hex('#2c2c30'), t)
        if (grout) col = hex('#8f8c85')
        return { albedo: col, height: grout ? 0.1 : 0.7 + 0.1 * t, roughness: band ? 0.28 : 0.4 + 0.15 * t, ao: grout ? 0.5 : 1 }
      },
    },
    1,
  )
  return m
}

function oakFloor(): THREE.MeshStandardMaterial {
  // a textura cobre 1,8 m: 9 tábuas de 20 cm de largura, comprimento de 90 cm com emendas defasadas
  const cols = 9
  const fine = makeTileFbm(101, 12, 3)
  const broad = makeTileFbm(102, 3, 3)
  const r = makeRng(9)
  const tint: number[] = []
  const offs: number[] = []
  for (let i = 0; i < cols; i++) {
    tint.push(r())
    offs.push(r())
  }
  const light = hex('#dcc6a2')
  const dark = hex('#b99c74')
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [3.5 / 1.8, 3.6 / 1.8],
      normalStrength: 1.1,
      sample: (u, v) => {
        const cu = u * cols
        const col = Math.floor(cu)
        const fu = cu - col
        const vv = v * 2 + offs[col] * 2
        const fv = vv - Math.floor(vv)
        const edge = Math.min(Math.min(fu, 1 - fu) * 0.2, Math.min(fv, 1 - fv) * 0.9) // metros até a emenda
        const gap = edge < 0.0025
        const soft = smoothstep(0.001, 0.007, edge)
        const grain = fine(u, 0.37) * 0.7 + fine(u * 1.0, v) * 0.3
        const t = clamp01(0.25 + 0.4 * tint[col] + 0.3 * grain + 0.15 * broad(u, v))
        const col3 = mul(mix(light, dark, t), 0.96 + 0.08 * grain)
        return {
          albedo: gap ? mul(col3, 0.72) : col3,
          height: 0.5 + 0.35 * grain * soft - (gap ? 0.3 : 0),
          roughness: 0.42 + 0.14 * grain,
          ao: lerp(0.55, 1, soft),
        }
      },
    },
    0.9,
  )
  return m
}

function concreteFloor(): THREE.MeshStandardMaterial {
  // porcelanato cimento queimado, peças de 60 cm, rejunte quase do mesmo tom
  const cells = 3
  const grout = 0.006
  const cloud = makeTileFbm(111, 3, 5)
  const speck = makeTileFbm(112, 48, 2)
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [3.5 / 1.8, 3.6 / 1.8],
      normalStrength: 1.2,
      sample: (u, v) => {
        const cu = u * cells
        const cv = v * cells
        const col = Math.floor(cu)
        const row = Math.floor(cv)
        const edge = Math.min(cu - col, 1 - (cu - col), cv - row, 1 - (cv - row))
        const soft = smoothstep(grout * 0.4, grout * 1.5, edge)
        const c = cloud(u, v)
        const sp = speck(u, v)
        const tile = mul(mix(hex('#bdbab3'), hex('#d0cdc6'), c), tintVariation(col, row) * (0.97 + 0.06 * sp))
        return {
          albedo: mix(hex('#a8a59e'), tile, soft),
          height: 0.5 + 0.5 * soft + 0.1 * sp,
          roughness: lerp(0.9, 0.5 + 0.15 * c, soft),
          ao: lerp(0.55, 1, soft),
        }
      },
    },
    1,
  )
  return m
}

function subwayTile(): THREE.MeshStandardMaterial {
  // a textura cobre 40 × 40 cm: 2 colunas de 20 cm × 4 fiadas de 10 cm, assentadas com meia-junta
  const cloud = makeTileFbm(121, 4, 3)
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [2.5, 2.5],
      normalStrength: 1.4,
      sample: (u, v) => {
        const row = Math.floor(v * 4)
        const uu = u * 2 + (row % 2) * 0.5
        const fu = uu - Math.floor(uu)
        const fv = v * 4 - row
        const edge = Math.min(Math.min(fu, 1 - fu) * 0.2, Math.min(fv, 1 - fv) * 0.1)
        const soft = smoothstep(0.0006, 0.0028, edge)
        const c = cloud(u, v)
        const tile = mul(mix(hex('#e9e4d9'), hex('#f2eee5'), c), tintVariation(Math.floor(uu), row))
        return {
          albedo: mix(hex('#b9b3a6'), tile, soft),
          height: 0.35 + 0.65 * soft,
          roughness: lerp(0.9, 0.3 + 0.1 * c, soft),
          ao: lerp(0.55, 1, soft),
        }
      },
    },
    1,
  )
  return m
}

function slatPanel(): THREE.MeshStandardMaterial {
  // ripas verticais de carvalho (3,4 cm) sobre fundo escuro, 8 por 40 cm
  const fine = makeTileFbm(131, 14, 3)
  const r = makeRng(17)
  const tint: number[] = []
  for (let i = 0; i < 8; i++) tint.push(r())
  const light = hex('#dcc6a2')
  const dark = hex('#b99c74')
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 1024,
      repeat: [2.5, 2.5],
      normalStrength: 1.6,
      sample: (u, v) => {
        const cu = u * 8
        const i = Math.floor(cu)
        const f = cu - i
        const on = smoothstep(0.05, 0.12, f) * (1 - smoothstep(0.88, 0.95, f))
        const g = fine(u, 0.31) * 0.7 + fine(u, v) * 0.3
        const wood = mul(mix(light, dark, clamp01(0.2 + 0.4 * tint[i] + 0.4 * g)), 0.95 + 0.08 * g)
        return {
          albedo: mix(hex('#5a4733'), wood, on),
          height: on,
          roughness: lerp(0.95, 0.5 + 0.1 * g, on),
          ao: lerp(0.35, 1, on),
        }
      },
    },
    1.2,
  )
  return m
}

/** MDP preto fosco: grão finíssimo e brilho setinado, como o tampo e o gaveteiro da referência. */
function blackMelamine(): THREE.MeshStandardMaterial {
  const grain = makeTileFbm(141, 96, 2)
  const cloud = makeTileFbm(142, 3, 3)
  const m = new THREE.MeshStandardMaterial()
  applyPbr(
    m,
    {
      size: 512,
      repeat: [1, 1],
      normalStrength: 0.5,
      sample: (u, v) => {
        const g = grain(u, v)
        const c = cloud(u, v)
        return { albedo: mul(hex('#17181a'), 0.9 + 0.2 * g + 0.06 * c), height: g, roughness: 0.5 + 0.1 * g, ao: 1 }
      },
    },
    0.4,
  )
  return m
}


/** Couro sintético com poro fino e brilho suave. */
function leather(base: string, seed: number): THREE.MeshPhysicalMaterial {
  const pore = makeTileFbm(seed, 56, 2)
  const cloud = makeTileFbm(seed + 1, 4, 3)
  const lit = hex(base)
  const m = new THREE.MeshPhysicalMaterial()
  applyPbr(
    m,
    {
      size: 512,
      repeat: [1, 1],
      normalStrength: 1.1,
      sample: (u, v) => {
        const p = pore(u, v)
        const c = cloud(u, v)
        return { albedo: mul(lit, 0.9 + 0.12 * c + 0.06 * p), height: p, roughness: 0.38 + 0.18 * p, ao: 0.9 + 0.1 * c }
      },
    },
    0.7,
  )
  m.clearcoat = 0.25
  m.clearcoatRoughness = 0.4
  return m
}


function plain(color: string, rough: number, metal = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: rough, metalness: metal })
}

function aluminum(): THREE.MeshStandardMaterial {
  const brush = makeTileFbm(91, 6, 3)
  const m = new THREE.MeshStandardMaterial({ metalness: 0.85 })
  applyPbr(
    m,
    {
      size: 512,
      repeat: [1, 1],
      normalStrength: 0.6,
      sample: (u, v) => {
        const s = brush(u * 0.05, v)
        return { albedo: mul(hex('#b9bbbf'), 0.92 + s * 0.12), height: s, roughness: 0.33 + 0.1 * s, ao: 1 }
      },
    },
    0.5,
  )
  m.metalness = 0.85
  m.roughness = 1
  return m
}

const cache = new Map<MaterialId, THREE.MeshStandardMaterial>()

const makers: Record<MaterialId, () => THREE.MeshStandardMaterial> = {
  porcelain,
  plaster: () => plaster('#dedddb', 1, 11, [0.42, 0.42]),
  ceiling: () => plaster('#8e8f95', 0.6, 21, [0.42, 0.42]),
  baseboard: () => plain('#8a8b8d', 0.85),
  pine: () => wood('#9b4521', '#5a2310', 41, 0.9, true),
  honeyWood: () => wood('#c8843a', '#8a5322', 51, 0.8, false),
  whiteLacquer: () => plain('#e9e8e4', 0.3),
  patchwork,
  aluminum,
  blackPlastic: () => plain('#17171a', 0.42),
  fur,
  screen: () => new THREE.MeshStandardMaterial({ color: '#05070c', emissive: new THREE.Color('#2a47a8'), emissiveIntensity: 0.9, roughness: 0.25 }),
  azulejoX,
  wallSand: () => plaster('#e8e2d6', 0.12, 12, [0.42, 0.42], true),
  wallGreige: () => plaster('#cfc8bc', 0.12, 13, [0.42, 0.42], true),
  wallSage: () => plaster('#b7bfae', 0.12, 14, [0.42, 0.42], true),
  wallOffwhite: () => plaster('#ece8df', 0.1, 15, [0.42, 0.42], true),
  ceilingSoft: () => plaster('#f0eee9', 0.05, 22, [0.42, 0.42], true),
  baseboardSoft: () => plain('#ece9e2', 0.7),
  floorOak: oakFloor,
  floorConcrete: concreteFloor,
  tileSubway: subwayTile,
  tileSlat: slatPanel,
  blackMelamine,
  leatherBrown: () => leather('#5b3322', 151),
  leatherBlack: () => leather('#1b1b1e', 152),
  leatherTan: () => leather('#a56d42', 153),
  chrome: () => new THREE.MeshStandardMaterial({ color: '#dfe2e6', metalness: 1, roughness: 0.16 }),
  cinnamonWood: () => wood('#b5672f', '#7d4020', 61, 0.85, false),
  offWhiteMatte: () => plain('#d3cfc3', 0.78),
  suedeBlack: () => new THREE.MeshPhysicalMaterial({ color: '#1a191b', roughness: 0.95, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color('#4a4650') }),
  blackMetal: () => new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.42, metalness: 0.55 }),
}

/** Material pronto do catálogo; as texturas procedurais são assadas uma vez e guardadas. */
export function getMaterial(id: MaterialId): THREE.MeshStandardMaterial {
  let m = cache.get(id)
  if (!m) {
    m = makers[id]()
    m.name = id
    cache.set(id, m)
  }
  return m
}
