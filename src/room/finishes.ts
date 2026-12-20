import * as THREE from 'three'
import { getMaterial, type MaterialId } from '../materials/library'

export type WallId = 'original' | 'sand' | 'greige' | 'sage'
export type FloorId = 'original' | 'oak' | 'concrete'
export type TileId = 'x' | 'none' | 'subway' | 'slat'
export type Finishes = { wall: WallId; floor: FloorId; tile: TileId }

type Option<T extends string> = { id: T; label: string; swatch: string }

export const WALL_OPTIONS: Option<WallId>[] = [
  { id: 'original', label: 'Reboco original', swatch: '#dedddb' },
  { id: 'sand', label: 'Areia', swatch: '#e8e2d6' },
  { id: 'greige', label: 'Greige', swatch: '#cfc8bc' },
  { id: 'sage', label: 'Sálvia', swatch: 'linear-gradient(90deg,#b7bfae 50%,#ece8df 50%)' },
]

export const FLOOR_OPTIONS: Option<FloorId>[] = [
  { id: 'original', label: 'Porcelanato', swatch: 'linear-gradient(#ecebe7,#f6f5f1)' },
  {
    id: 'oak',
    label: 'Carvalho claro',
    swatch: 'repeating-linear-gradient(90deg,#dcc6a2 0 9px,#c9ad87 9px 10px,#d3b995 10px 19px,#b99c74 19px 20px)',
  },
  {
    id: 'concrete',
    label: 'Cimento claro',
    swatch: 'linear-gradient(135deg,#d0cdc6,#bdbab3)',
  },
]

export const TILE_OPTIONS: Option<TileId>[] = [
  {
    id: 'x',
    label: 'Em X (atual)',
    swatch: 'linear-gradient(45deg,transparent 42%,#1b1b1d 42% 58%,transparent 58%),linear-gradient(-45deg,transparent 42%,#1b1b1d 42% 58%,transparent 58%),#efece4',
  },
  { id: 'none', label: 'Parede lisa', swatch: 'linear-gradient(#e6e1d6,#d9d3c6)' },
  {
    id: 'subway',
    label: 'Tijolinho',
    swatch: 'repeating-linear-gradient(0deg,#b9b3a6 0 1px,#ece8df 1px 11px)',
  },
  {
    id: 'slat',
    label: 'Ripado',
    swatch: 'repeating-linear-gradient(90deg,#d6bd97 0 6px,#2e251c 6px 8px)',
  },
]

export const COMBOS: { id: string; label: string; note: string; finishes: Finishes; colors: [string, string] }[] = [
  { id: 'original', label: 'Original', note: 'Como é hoje', finishes: { wall: 'original', floor: 'original', tile: 'x' }, colors: ['#dedddb', '#ecebe7'] },
  { id: 'areia', label: 'Areia + carvalho', note: 'Ampla e acolhedora', finishes: { wall: 'sand', floor: 'oak', tile: 'none' }, colors: ['#e8e2d6', '#d3b995'] },
  { id: 'greige', label: 'Greige + cimento', note: 'Sóbria e moderna', finishes: { wall: 'greige', floor: 'concrete', tile: 'subway' }, colors: ['#cfc8bc', '#c4c1ba'] },
  { id: 'salvia', label: 'Sálvia + cimento', note: 'Com personalidade', finishes: { wall: 'sage', floor: 'concrete', tile: 'none' }, colors: ['#b7bfae', '#c4c1ba'] },
]

const WALL_MATERIAL: Record<Exclude<WallId, 'original'>, MaterialId> = {
  sand: 'wallSand',
  greige: 'wallGreige',
  sage: 'wallSage',
}
const FLOOR_MATERIAL: Record<Exclude<FloorId, 'original'>, MaterialId> = { oak: 'floorOak', concrete: 'floorConcrete' }

const KEY = 'quarto3d.ambiente.v1'

export function defaultFinishes(): Finishes {
  return { wall: 'original', floor: 'original', tile: 'x' }
}

export function loadFinishes(store: Pick<Storage, 'getItem'>): Finishes {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? 'null') as Partial<Finishes> | null
    const d = defaultFinishes()
    if (raw && WALL_OPTIONS.some((o) => o.id === raw.wall)) d.wall = raw.wall as WallId
    if (raw && FLOOR_OPTIONS.some((o) => o.id === raw.floor)) d.floor = raw.floor as FloorId
    if (raw && TILE_OPTIONS.some((o) => o.id === raw.tile)) d.tile = raw.tile as TileId
    return d
  } catch {
    return defaultFinishes()
  }
}

export function saveFinishes(f: Finishes, store: Pick<Storage, 'setItem'>): void {
  try {
    store.setItem(KEY, JSON.stringify(f))
  } catch {
    /* sem armazenamento: só não persiste */
  }
}

/** Troca o material das paredes, do piso, do azulejo atrás do guarda-roupa, do teto e do rodapé. A "sálvia" pinta só a parede da cama (frente). */
export function applyFinishes(room: THREE.Object3D, f: Finishes): void {
  const original = f.wall === 'original'
  const wallMat = (name: string): THREE.Material => {
    if (original) return getMaterial('plaster')
    if (f.wall === 'sage') return getMaterial(name === 'wall-front' ? 'wallSage' : 'wallOffwhite')
    return getMaterial(WALL_MATERIAL[f.wall as Exclude<WallId, 'original'>])
  }
  for (const name of ['wall-front', 'wall-back', 'wall-left', 'wall-right']) {
    const mesh = room.getObjectByName(name) as THREE.Mesh | undefined
    if (mesh) mesh.material = wallMat(name)
  }
  const floor = room.getObjectByName('floor') as THREE.Mesh | undefined
  if (floor) floor.material = getMaterial(f.floor === 'original' ? 'porcelain' : FLOOR_MATERIAL[f.floor as Exclude<FloorId, 'original'>])
  const ceiling = room.getObjectByName('ceiling') as THREE.Mesh | undefined
  if (ceiling) ceiling.material = getMaterial(original ? 'ceiling' : 'ceilingSoft')
  const az = room.getObjectByName('azulejo')
  if (az) {
    az.visible = f.tile !== 'none'
    const mesh = az.children[0] as THREE.Mesh | undefined
    if (mesh && f.tile !== 'none') mesh.material = getMaterial(f.tile === 'x' ? 'azulejoX' : f.tile === 'subway' ? 'tileSubway' : 'tileSlat')
  }
  const base = room.getObjectByName('baseboard')
  base?.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = getMaterial(original ? 'baseboard' : 'baseboardSoft')
  })
}
