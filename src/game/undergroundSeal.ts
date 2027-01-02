/**
 * Sellado automático del subterráneo: recorre el suelo caminable de metro (L2, Central, L3) y, donde el borde
 * del suelo no tiene muro, coloca una barrera invisible. Así nunca se pisa un punto sin suelo (que antes
 * "teleportaba" a la superficie) y los andenes/bocas de túnel quedan cerrados.
 */
type Floor = (x: number, z: number, y: number) => number | null;
type Collider = { x: number; y: number; z: number; w: number; h: number; d: number };
type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

const LEVELS = [-12.15, -10.2, -8.2, -6.2, -4.2, -2.2];

export function sealUndergroundEdges(
  floor: Floor,
  existing: Collider[],
  addCollider: AddCollider,
  areas: Array<[number, number, number, number]>
): number {
  const under = existing.filter((c) => c.y < -6 && c.y + c.h > -11.5 && c.y > -40);
  const blocked = (x: number, z: number) => {
    for (const c of under) if (Math.abs(x - c.x) <= c.w / 2 + 0.35 && Math.abs(z - c.z) <= c.d / 2 + 0.35) return true;
    return false;
  };
  const cells = new Map<string, [number, number]>();
  for (const [x0, x1, z0, z1] of areas) {
    for (let x = x0; x < x1; x += 1) for (let z = z0; z < z1; z += 1) {
      for (const y of LEVELS) {
        const f = floor(x, z, y);
        if (f == null) continue;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, nz = z + dz;
          if (floor(nx, nz, y) != null || floor(nx, nz, f) != null) continue;
          if (blocked(nx, nz)) continue;
          cells.set(nx + ',' + nz, [nx, nz]);
        }
        break;
      }
    }
  }
  // Une celdas contiguas en tramos para no generar miles de colisiones
  const keys = new Set(cells.keys());
  const used = new Set<string>();
  let count = 0;
  for (const [k, [x, z]] of cells) {
    if (used.has(k)) continue;
    let n = 1;
    while (keys.has((x + n) + ',' + z) && !used.has((x + n) + ',' + z)) n++;
    let m = 1;
    if (n === 1) while (keys.has(x + ',' + (z + m)) && !used.has(x + ',' + (z + m))) m++;
    for (let i = 0; i < n; i++) used.add((x + i) + ',' + z);
    if (n === 1) for (let j = 1; j < m; j++) used.add(x + ',' + (z + j));
    addCollider(x + (n - 1) / 2, -6.9, z + (m - 1) / 2, n + 0.2, 13.2, m + 0.2, 'metro_underground_seal');
    count++;
  }
  return count;
}
