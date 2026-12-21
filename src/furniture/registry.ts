import type { Placement } from '../editor/placement'
import { bed } from './bed'
import { bedBox } from './bedBox'
import { desk } from './desk'
import { abajur } from './abajur'
import { headboard, HEADBOARD_D, HEADBOARD_NS } from './headboard'
import { presidentChair } from './executiveChair'
import { deskIndustrial, deskPedestal } from './industrialDesk'
import { lightBar } from './lightBar'
import { mirrorLed } from './mirrorLed'
import { monitorAsus } from './monitorAsus'
import { notebookStand } from './notebookStand'
import { peripherals } from './peripherals'
import { props } from './props'
import type { FurnitureDef } from './types'
import { SETUP_SLOTS } from './setupSlots'
import { wardrobe } from './wardrobe'
import { wardrobeMaximus } from './wardrobeMaximus'

const PI = Math.PI

/** Ponto local (x, z) de um móvel em coordenadas do mundo. */
const local = (p: Placement, lx: number, lz: number) => ({
  x: p.x + lx * Math.cos(p.rotY) + lz * Math.sin(p.rotY),
  z: p.z - lx * Math.sin(p.rotY) + lz * Math.cos(p.rotY),
})
const INDUSTRIAL: Placement = { x: 3.15, z: 2.55, rotY: (3 * PI) / 2 } // estimativa: 1,7 × 0,7 m contra a parede da direita

const BED: Placement = { x: 1.85, z: 0.94 + HEADBOARD_D, rotY: 0 }
const DESK_DEFAULT: Placement = { x: 3.15, z: 2.55, rotY: (3 * PI) / 2 } // a escrivaninha de madeira vem ligada

/**
 * Posições iniciais (x, z do centro no piso; rotY em radianos). TODAS são estimativas feitas pelas fotos:
 * é aqui que o Eduardo ajusta se algo estiver fora do lugar. Frente do móvel = +z local;
 * rotY = π/2 vira a frente para +x (parede da esquerda), −π/2 para −x (parede da direita).
 */
export const DEFAULTS: Record<string, Placement> = {
  wardrobe: { x: 0.275, z: 1.9, rotY: PI / 2 }, // estimativa
  wardrobeMaximus: { x: 0.2315, z: 1.9, rotY: PI / 2 }, // 2,30 × 0,46 m, costas na parede da esquerda, mesmo centro do atual
  desk: { x: 3.15, z: 2.55, rotY: (3 * PI) / 2 }, // estimativa: 1,9 × 0,7 m contra a parede da direita, lado da porta
  deskIndustrial: INDUSTRIAL,
  pedestal: { ...local(INDUSTRIAL, 0.59, 0.05), rotY: INDUSTRIAL.rotY },
  bed: BED, // colchão de casal 1,38 × 1,88; a cabeceira de 14,2 cm fica entre ele e a parede da frente
  mirrorLed: { x: 0.62, z: 0.05, rotY: 0 }, // parede da frente, à esquerda da cama (0,8 m livres entre o canto e a cama)
  bedBox: BED, // mesmo lugar da cama atual
  headboard: { ...local(BED, 0, -(1.88 / 2 + HEADBOARD_D / 2)), rotY: 0 },
  abajur: { ...local(BED, HEADBOARD_NS.x, -(1.88 / 2 + HEADBOARD_D / 2) + HEADBOARD_NS.z), rotY: 0 }, // sobre o criado da direita
  // computador sobre a escrivaninha (seguem a mesa ao mover e girar); posições locais convertidas para o mundo
  ...Object.fromEntries(
    Object.entries(SETUP_SLOTS).map(([id, [lx, lz]]) => [id, { ...local(DESK_DEFAULT, lx, lz), rotY: DESK_DEFAULT.rotY }]),
  ),
  fan: { x: 3.2, z: 1.3, rotY: (3 * PI) / 2 }, // de chão, junto da tomada abaixo da janela
  // à frente da escrivaninha, virada para ela (frente +z local = +x do mundo)
  presidentChair: { x: 2.4, z: 2.55, rotY: PI / 2 },
  chair: { x: 0.95, z: 3.0, rotY: PI / 6 },
  rug: { x: 2.2, z: 2.55, rotY: 0 }, // 1,2 × 1,9 m entre a cama e a escrivaninha, alinhado com o comprimento da mesa
}
export const FURNITURE: FurnitureDef[] = [wardrobe, wardrobeMaximus, desk, deskIndustrial, deskPedestal, bed, bedBox, headboard, abajur, mirrorLed, monitorAsus, lightBar, notebookStand, ...peripherals, ...props, presidentChair].map((d) => ({
  ...d,
  defaultPlacement: DEFAULTS[d.id],
}))
