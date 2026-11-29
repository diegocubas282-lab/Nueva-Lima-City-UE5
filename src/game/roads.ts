export type RoadPoint = readonly [number, number];

export const DIAGONAL_AVENUES: RoadPoint[][] = [
  [[-285, 270], [-205, 190], [-115, 95], [-20, 5], [75, -95], [170, -205], [270, -315], [380, -420]],
  [[-300, -790], [-205, -715], [-105, -645], [-5, -575], [95, -505], [195, -435], [300, -365], [390, -315]],
  [[-265, -260], [-175, -205], [-75, -145], [25, -85], [125, -25], [225, 35], [360, 115]],
];

/** Curva suave (Catmull-Rom) que pasa por los puntos de control. */
function smooth(points: RoadPoint[]): RoadPoint[] {
  const out: RoadPoint[] = [];
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i + 1 < points.length; i++) {
    for (let s = 0; s < 6; s++) {
      const t = s / 6;
      const axis = (k: 0 | 1) => {
        const [a, b, c, d] = [at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k]];
        return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      };
      out.push([axis(0), axis(1)]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

// Malecón que sigue la costa y avenidas en arco
DIAGONAL_AVENUES.push(
  smooth([[-292, 320], [-262, 230], [-285, 130], [-250, 30], [-282, -80], [-248, -180], [-280, -300]]),
  smooth([[-250, 310], [-150, 245], [-20, 228], [110, 250], [230, 225], [330, 150], [385, 40]]),
  smooth([[-250, -690], [-140, -770], [10, -800], [160, -775], [290, -700], [385, -590]])
);
