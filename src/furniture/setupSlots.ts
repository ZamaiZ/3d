/**
 * Onde cada peça do setup fica sobre a escrivaninha, em coordenadas locais da mesa: [x, z] a partir do centro,
 * frente em +z. Vale para as duas escrivaninhas (1,9 m e 1,7 m): mousepad 120×60 no meio, monitor atrás dele,
 * teclado e mouse sobre o pad, notebook no suporte à esquerda e microfone à direita, fora do pad.
 */
export const SETUP_SLOTS: Record<string, [number, number]> = {
  mousepad: [0.1, 0.03],
  monitor: [0.1, -0.17],
  webcam: [0.1, -0.17],
  keyboard: [0.04, 0.12],
  mouse: [0.4, 0.12],
  notebookStand: [-0.62, 0.0]
  ,lightBar: [0.1, -0.17],
  microphone: [0.78, -0.12],
}
