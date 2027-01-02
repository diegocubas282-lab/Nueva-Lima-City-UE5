import * as THREE from 'three';

export interface Aabb2 {
  x: number; z: number; width: number; depth: number;
}

export function aabb2Intersects(a: Aabb2, b: Aabb2, padding = 0): boolean {
  return Math.abs(a.x - b.x) * 2 < a.width + b.width + padding * 2 &&
    Math.abs(a.z - b.z) * 2 < a.depth + b.depth + padding * 2;
}

/** Spatial hash para consultar lotes cercanos sin comparar contra todo el mapa. */
export class SpatialHash2D<T extends Aabb2> {
  private readonly cells = new Map<string, Set<T>>();
  constructor(private readonly cellSize = 64) {}

  private keys(box: Aabb2): string[] {
    const minX = Math.floor((box.x - box.width / 2) / this.cellSize);
    const maxX = Math.floor((box.x + box.width / 2) / this.cellSize);
    const minZ = Math.floor((box.z - box.depth / 2) / this.cellSize);
    const maxZ = Math.floor((box.z + box.depth / 2) / this.cellSize);
    const result: string[] = [];
    for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) result.push(`${x}:${z}`);
    return result;
  }

  insert(value: T): void {
    for (const key of this.keys(value)) {
      let bucket = this.cells.get(key);
      if (!bucket) this.cells.set(key, bucket = new Set<T>());
      bucket.add(value);
    }
  }

  intersects(box: Aabb2, padding = 0): boolean {
    const candidates = new Set<T>();
    const expanded = { ...box, width: box.width + padding * 2, depth: box.depth + padding * 2 };
    for (const key of this.keys(expanded)) for (const value of this.cells.get(key) ?? []) candidates.add(value);
    for (const candidate of candidates) if (aabb2Intersects(expanded, candidate)) return true;
    return false;
  }
}

export interface RoadSegment2D { ax: number; az: number; bx: number; bz: number; }
export interface RoadFacing { yaw: number; targetX: number; targetZ: number; distance: number; }

/** Calcula el punto más cercano de una línea de calzada y orienta el frente local +Z hacia ella. */
export function nearestRoadFacing(x: number, z: number, roads: readonly RoadSegment2D[]): RoadFacing | null {
  let best: RoadFacing | null = null;
  for (const road of roads) {
    const dx = road.bx - road.ax, dz = road.bz - road.az;
    const lengthSq = dx * dx + dz * dz;
    if (lengthSq < 1e-6) continue;
    const t = THREE.MathUtils.clamp(((x - road.ax) * dx + (z - road.az) * dz) / lengthSq, 0, 1);
    const targetX = road.ax + dx * t, targetZ = road.az + dz * t;
    const vx = targetX - x, vz = targetZ - z;
    const distance = Math.hypot(vx, vz);
    if (!best || distance < best.distance) {
      best = { yaw: Math.atan2(vx, vz), targetX, targetZ, distance };
    }
  }
  return best;
}

/** Zona libre frente a una fachada; el rectángulo se centra entre la puerta y la vereda. */
export function frontageClearanceBox(
  x: number, z: number, yaw: number, width: number, depth = 4
): Aabb2 {
  const forwardX = Math.sin(yaw), forwardZ = Math.cos(yaw);
  const centerDistance = depth / 2 + 1.5;
  return {
    x: x + forwardX * centerDistance,
    z: z + forwardZ * centerDistance,
    width,
    depth,
  };
}
