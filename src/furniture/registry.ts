import type { Placement } from '../editor/placement'
import { bed } from './bed'
import { desk } from './desk'
import { props } from './props'
import type { FurnitureDef } from './types'
import { wardrobe } from './wardrobe'

const PI = Math.PI

/**
 * Posições iniciais (x, z do centro no piso; rotY em radianos). TODAS são estimativas feitas pelas fotos:
 * é aqui que o Eduardo ajusta se algo estiver fora do lugar. Frente do móvel = +z local;
 * rotY = π/2 vira a frente para +x (parede da esquerda), −π/2 para −x (parede da direita).
 */
export const DEFAULTS: Record<string, Placement> = {
  wardrobe: { x: 0.275, z: 1.9, rotY: PI / 2 }, // estimativa
  desk: { x: 3.15, z: 2.55, rotY: (3 * PI) / 2 }, // estimativa: 1,9 × 0,7 m contra a parede da direita, lado da porta
  bed: { x: 1.85, z: 0.94, rotY: 0 }, // colchão de casal 1,38 × 1,88, cabeceira na parede da frente
  // computador sobre a escrivaninha (seguem a mesa ao mover e girar); posições locais convertidas para o mundo
  monitor: { x: 3.37, z: 2.67, rotY: (3 * PI) / 2 },
  keyboard: { x: 3.03, z: 2.65, rotY: (3 * PI) / 2 },
  fan: { x: 3.2, z: 1.3, rotY: (3 * PI) / 2 }, // de chão, junto da tomada abaixo da janela
  chair: { x: 0.95, z: 3.0, rotY: PI / 6 },
  rug: { x: 2.2, z: 2.55, rotY: 0 }, // 1,2 × 1,9 m entre a cama e a escrivaninha, alinhado com o comprimento da mesa
}
export const FURNITURE: FurnitureDef[] = [wardrobe, desk, bed, ...props].map((d) => ({
  ...d,
  defaultPlacement: DEFAULTS[d.id],
}))
