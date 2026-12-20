import type * as THREE from 'three'
import type { Footprint, Placement } from '../editor/placement'
import type { MaterialId } from '../materials/library'

export type MaterialSlot = { slot: string; label: string; allowed: MaterialId[]; current: MaterialId }

export type FurnitureDef = {
  id: string
  label: string
  /** 'main' = móvel grande e pesado; 'small' = objeto leve em cima ou perto dos móveis. */
  kind: 'main' | 'small'
  footprint: Footprint
  defaultPlacement: Placement
  defaultOn: boolean
  /** Móvel que ocupa o piso e bloqueia outros; tapete, cabos e objetos sobre móveis não bloqueiam. */
  solid: boolean
  /** Objeto que acompanha outro móvel (monitor, teclado etc. seguem a escrivaninha ao mover e girar). */
  attachedTo?: string
  /** Altura da base: objetos sobre a escrivaninha ficam acima do piso. */
  baseY: number
  materialSlots: MaterialSlot[]
  /** Constrói o objeto com a origem no centro da pegada, no nível da base (y = 0). Frente em +z local. */
  build(slots: Record<string, MaterialId>): THREE.Group
}
