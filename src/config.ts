/** Medidas do quarto em metros. Origem no canto frontal esquerdo do piso; X ao longo da frente, Z ao longo da lateral. */
export const ROOM = { width: 3.5, depth: 3.6, height: 2.8 } as const

export type QualityName = 'media' | 'alta'

/**
 * `shadowType`: o filtro suave (PCFSoft) custa ~11 ms/quadro numa GPU integrada; na média as sombras usam
 * mapa básico (borda nítida, sem ruído). Medido na Intel HD 4000.
 */
export const QUALITY: Record<QualityName, { shadowMapSize: number; shadowType: 'basic' | 'soft'; ssao: boolean; bloom: boolean; pixelRatio: number }> = {
  media: { shadowMapSize: 1024, shadowType: 'basic', ssao: false, bloom: false, pixelRatio: 1 },
  alta: { shadowMapSize: 2048, shadowType: 'soft', ssao: true, bloom: true, pixelRatio: 1.5 },
}