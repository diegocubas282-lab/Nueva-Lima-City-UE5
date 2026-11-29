export type RoadPoint = readonly [number, number];

export const DIAGONAL_AVENUES: RoadPoint[][] = [
  // Bypass por manzanas: evita los edificios de Av. Arequipa y el eje comercial.
  [[-285, 270], [-205, 190], [-115, 95], [-20, 5], [75, -95], [25, -95], [25, -170], [130, -210], [150, -220], [150, -300], [240, -300], [270, -315], [380, -420]],
  [[-300, -790], [-205, -715], [-105, -645], [-5, -575], [95, -505], [195, -435], [300, -365], [390, -315]],
  // Desvío al sur de la manzana para mantener libre el paso por la avenida.
  [[-265, -260], [-175, -205], [-75, -145], [25, -85], [125, -25], [145, -50], [245, -50], [225, 35], [360, 115]],
];
