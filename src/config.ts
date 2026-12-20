/** Medidas do quarto em metros. Origem no canto frontal esquerdo do piso; X ao longo da frente, Z ao longo da lateral. */
export const ROOM = { width: 3.5, depth: 3.6, height: 2.8 } as const

export type QualityName = 'media' | 'alta'

export const QUALITY: Record<QualityName, { shadowMapSize: number; ssao: boolean; bloom: boolean; pixelRatio: number }> = {
  media: { shadowMapSize: 1024, ssao: false, bloom: false, pixelRatio: 1 },
  alta: { shadowMapSize: 2048, ssao: true, bloom: true, pixelRatio: 1.5 },
}