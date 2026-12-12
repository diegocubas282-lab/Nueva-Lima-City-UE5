import * as THREE from 'three';

/**
 * Bajada Armendáriz: la calzada nace en el cruce de la Av. x=-265 con la calle z=65, gira hacia el borde
 * del acantilado y baja en curva hasta la vía costera (x=-335, z=225).
 */
const CONTROL: Array<[number, number]> = [
  [-265, 65], [-280, 66], [-296, 74], [-308, 92], [-314, 118], [-318, 148], [-326, 180], [-335, 205], [-335, 225],
];
const curve = new THREE.CatmullRomCurve3(CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
const N = 220;
const pts = curve.getSpacedPoints(N);

export const ARM = { halfRoad: 13, yTop: 0.12, yBottom: -23.68, length: curve.getLength() };

export interface ArmSample { x: number; z: number; y: number; tx: number; tz: number; nx: number; nz: number; s: number }

export const armendarizSamples: ArmSample[] = pts.map((p, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N, i + 1)];
  let tx = b.x - a.x, tz = b.z - a.z;
  const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
  const s = i / N;
  return { x: p.x, z: p.z, y: ARM.yTop + (ARM.yBottom - ARM.yTop) * s, tx, tz, nx: -tz, nz: tx, s };
});

/** Punto más cercano al eje: distancia lateral y cota de la calzada (null si está lejos). */
export function armendarizNearest(x: number, z: number, maxDist = 40): { d: number; y: number } | null {
  if (x < -360 || x > -245 || z < 50 || z > 240) return null;
  let best = 1e9, bestY = 0;
  for (let i = 0; i < N; i++) {
    const a = armendarizSamples[i], b = armendarizSamples[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
    if (d < best) { best = d; bestY = a.y + (b.y - a.y) * t; }
  }
  return best <= maxDist ? { d: best, y: bestY } : null;
}

/** Puntos del eje para rutas de tráfico, GPS y mapas. */
export function armendarizPath(steps = 8): Array<[number, number]> {
  return Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const p = armendarizSamples[Math.round((i / steps) * N)];
    return [p.x, p.z];
  });
}
