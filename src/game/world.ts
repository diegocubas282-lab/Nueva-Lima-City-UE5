import * as THREE from 'three';
import { buildSierra, SIERRA_VILLAGES } from './sierra';
import { buildRiverSource } from './river';
import { buildHills, hillHeightAt, HILL_VILLAGE_LINKS } from './terrain';
import type { ProceduralTextures } from './textures';
import type {
  BuildingDef,
  DestructibleProp,
  InteractiveDoorDef,
  InteractiveDoorState,
  InteriorLootSpot,
  InteriorWallDef,
  InteriorZoneDef,
  PickupEntity,
  PickupKind,
} from './types';
import { createBarrelModel, createPickupModel } from './models';
import { DIAGONAL_AVENUES } from './roads';

export interface WorldColliderDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  tag: string;
}

/**
 * Colliders populated on buildLimaWorld for all physical world structures
 * (Metropolitano stations/barriers, Línea 1 piers, Línea 2 entrance, roadworks,
 * rejas vecinales, monuments, port cranes, ATC tower, streetlights, interior counters).
 */
export const WORLD_COLLIDERS: WorldColliderDef[] = [];

/**
 * Scales BoxGeometry UVs proportionally to world meters per face so facade,
 * brick, and concrete textures maintain crisp, unstretched texel density
 * regardless of building width, height, or depth.
 */
function applyWorldBoxUVs(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tileU = 14,
  tileV = 14
) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // BoxGeometry face order: +X (0..3), -X (4..7), +Y (8..11), -Y (12..15), +Z (16..19), -Z (20..23)
  const faceDims: Array<[number, number]> = [
    [d / tileU, h / tileV],
    [d / tileU, h / tileV],
    [w / tileU, d / tileU],
    [w / tileU, d / tileU],
    [w / tileU, h / tileV],
    [w / tileU, h / tileV],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = faceDims[f];
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uv.setXY(idx, uv.getX(idx) * Math.max(0.5, su), uv.getY(idx) * Math.max(0.5, sv));
    }
  }
  uv.needsUpdate = true;
}

export const LIMA_BUILDINGS: BuildingDef[] = [
  // Zona 2: Centro Histórico + Gamarra / La Victoria (Casonas Republicanas & Galerías Comerciales)
  { x: 195, z: -260, w: 58, d: 52, h: 16, color: 0xd8bd91, neon: 0xf59e0b, style: 'colonial' },
  { x: 195, z: -130, w: 62, d: 48, h: 16, color: 0xd8bd91, neon: 0xfef3c7, style: 'colonial' },
  { x: 325, z: -260, w: 54, d: 54, h: 16, color: 0xd8bd91, neon: 0xfacc15, style: 'colonial' },
  { x: 325, z: -130, w: 56, d: 56, h: 18, color: 0xb58a5a, neon: 0xf59e0b, style: 'gamarra' },
  { x: 325, z: 0, w: 54, d: 58, h: 18, color: 0xb58a5a, neon: 0x0284c7, style: 'gamarra' },

  // Zona 1: Miraflores / Malecón Cisneros (Edificios residenciales y corporativos)
  { x: -195, z: -130, w: 52, d: 52, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },
  { x: -195, z: 0, w: 54, d: 54, h: 31, color: 0xc5c0b5, neon: 0xe2e8f0, style: 'modern' },
  { x: -195, z: 130, w: 50, d: 52, h: 31, color: 0xc5c0b5, neon: 0x94a3b8, style: 'modern' },
  { x: -195, z: 260, w: 54, d: 50, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },

  // San Isidro Financiero / Eje Vía Expresa - Javier Prado
  { x: -65, z: -260, w: 56, d: 56, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },
  { x: -65, z: -130, w: 58, d: 58, h: 31, color: 0xc5c0b5, neon: 0xe2e8f0, style: 'modern' },
  { x: -65, z: 0, w: 54, d: 54, h: 31, color: 0xc5c0b5, neon: 0xfacc15, style: 'modern' },
  { x: -65, z: 130, w: 56, d: 56, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },
  { x: -65, z: 260, w: 58, d: 54, h: 31, color: 0xc5c0b5, neon: 0xe2e8f0, style: 'modern' },

  // Zona Parque Kennedy / Barranco / La Victoria Galerías
  { x: 65, z: -260, w: 56, d: 52, h: 31, color: 0xc5c0b5, neon: 0xe2e8f0, style: 'modern' },
  { x: 65, z: -130, w: 56, d: 56, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },
  { x: 65, z: 130, w: 54, d: 54, h: 31, color: 0xc5c0b5, neon: 0xf59e0b, style: 'modern' },
  { x: 65, z: 260, w: 58, d: 52, h: 31, color: 0xc5c0b5, neon: 0xe2e8f0, style: 'modern' },
  { x: 195, z: 0, w: 56, d: 54, h: 18, color: 0xb58a5a, neon: 0xf59e0b, style: 'gamarra' },
  { x: 195, z: 130, w: 54, d: 52, h: 16, color: 0xd8bd91, neon: 0xfacc15, style: 'colonial' },
  { x: 195, z: 260, w: 58, d: 54, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },
  { x: 325, z: 130, w: 52, d: 56, h: 18, color: 0xb58a5a, neon: 0xf97316, style: 'gamarra' },
  { x: -195, z: -260, w: 60, d: 60, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },

  // Zona 3b: Cerros y Laderas (Autoconstrucción progresiva de ladrillo y concreto)
  { x: 432, z: -228, w: 22, d: 24, h: 14, color: 0xa84e32, neon: 0xf59e0b, style: 'cerro', baseY: 5 },
  { x: 432, z: -120, w: 24, d: 26, h: 14, color: 0xa84e32, neon: 0x38bdf8, style: 'cerro', baseY: 5 },
  { x: 432, z: 20, w: 24, d: 24, h: 14, color: 0xa84e32, neon: 0xf59e0b, style: 'cerro', baseY: 5 },
  { x: 432, z: 150, w: 22, d: 26, h: 14, color: 0xa84e32, neon: 0xfacc15, style: 'cerro', baseY: 5 },
  { x: 472, z: -160, w: 26, d: 28, h: 14, color: 0xa84e32, neon: 0x38bdf8, style: 'cerro', baseY: 12 },
  { x: 472, z: -40, w: 26, d: 28, h: 14, color: 0xa84e32, neon: 0xf97316, style: 'cerro', baseY: 12 },
  { x: 472, z: 95, w: 26, d: 28, h: 14, color: 0xa84e32, neon: 0xfacc15, style: 'cerro', baseY: 12 },
  { x: 432, z: -540, w: 24, d: 24, h: 14, color: 0xa84e32, neon: 0xf59e0b, style: 'cerro', baseY: 5 },
  { x: 432, z: -690, w: 24, d: 26, h: 14, color: 0xa84e32, neon: 0x38bdf8, style: 'cerro', baseY: 5 },

  // Zona 4: Callao Puerto & Nuevo Terminal Jorge Chávez (Noroeste)
  { x: -195, z: -530, w: 54, d: 50, h: 14, color: 0x9ca7ad, neon: 0xf97316, style: 'port' },
  { x: -195, z: -660, w: 58, d: 52, h: 14, color: 0x9ca7ad, neon: 0x38bdf8, style: 'port' },
  { x: -195, z: -790, w: 68, d: 58, h: 12, color: 0xb8b8b0, neon: 0x38bdf8, style: 'airport' },

  // Zona 3: Lima Norte / S.M.P. / Independencia (Av. Perú, Habich, Tomás Valle y Plaza Norte)
  { x: -65, z: -530, w: 56, d: 52, h: 13, color: 0xc7b79b, neon: 0x38bdf8, style: 'smp' },
  { x: 195, z: -530, w: 54, d: 50, h: 13, color: 0xc7b79b, neon: 0xf59e0b, style: 'smp' },
  { x: 325, z: -530, w: 52, d: 52, h: 14, color: 0xa84e32, neon: 0xfacc15, style: 'cerro' },

  // Corredor Av. José Granda / Habich
  { x: -65, z: -660, w: 54, d: 52, h: 13, color: 0xc7b79b, neon: 0xf97316, style: 'smp' },
  { x: 65, z: -660, w: 54, d: 50, h: 13, color: 0xc7b79b, neon: 0xfacc15, style: 'smp' },
  { x: 195, z: -660, w: 56, d: 54, h: 13, color: 0xc7b79b, neon: 0x38bdf8, style: 'smp' },
  { x: 325, z: -660, w: 54, d: 52, h: 14, color: 0xa84e32, neon: 0xf59e0b, style: 'cerro' },

  // Hub Comercial Lima Norte (Plaza Norte / Panamericana Norte / Túpac Amaru)
  { x: -65, z: -790, w: 84, d: 68, h: 18, color: 0xc5c0b5, neon: 0xfacc15, style: 'modern' },
  { x: 65, z: -790, w: 56, d: 54, h: 13, color: 0xc7b79b, neon: 0x38bdf8, style: 'smp' },
  { x: 195, z: -790, w: 56, d: 54, h: 13, color: 0xc7b79b, neon: 0x38bdf8, style: 'smp' },
  { x: 325, z: -790, w: 54, d: 54, h: 14, color: 0xa84e32, neon: 0xf97316, style: 'cerro' },
];

export interface CoverWallDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
}

// Metric 1.32 m (132 cm) chest-height masonry cover walls (realistic for 1.80 m player crouch-peek)
export const COVER_WALLS: CoverWallDef[] = [
  { x: 35, y: 0, z: -38, w: 9.5, h: 1.32, d: 0.9 },
  { x: 95, y: 0, z: 38, w: 9.5, h: 1.32, d: 0.9 },
  { x: -130, y: 0, z: -90, w: 0.9, h: 1.32, d: 10.5 },
  { x: 130, y: 0, z: 95, w: 10.5, h: 1.32, d: 0.9 },
  { x: 416, y: 5, z: -40, w: 0.9, h: 1.32, d: 11.5 },
  { x: 454, y: 12, z: -95, w: 0.9, h: 1.32, d: 10.5 },
  { x: -20, y: 0, z: -505, w: 10.5, h: 1.32, d: 0.9 },
  { x: 110, y: 0, z: -690, w: 0.9, h: 1.32, d: 10.5 },
];

/**
 * Walk-in interior perimeter walls calibrated to architectural metric standards:
 * - Ceiling height: 3.8 m (380 cm) / Bank 4.2 m (420 cm)
 * - Double-door openings: 2.20 m wide x 2.55–2.65 m clear height with transom lintels
 */
export const INTERIOR_WALLS: InteriorWallDef[] = [
  // 1. Bodega & Pollería Don Lucho (h = 3.8 m, south door gap x: 22.9..25.1)
  { x: 24, y: 0, z: -106, w: 20, h: 3.8, d: 0.45 },
  { x: 14, y: 0, z: -96, w: 0.45, h: 3.8, d: 20 },
  { x: 34, y: 0, z: -96, w: 0.45, h: 3.8, d: 20 },
  { x: 18.45, y: 0, z: -86, w: 8.9, h: 3.8, d: 0.45 },
  { x: 29.55, y: 0, z: -86, w: 8.9, h: 3.8, d: 0.45 },
  { x: 24, y: 2.55, z: -86, w: 2.2, h: 1.25, d: 0.45 },

  // 2. JATO SMP dentro de la manzana, retirado de la calzada (puerta norte hacia la vereda).
  { x: 55, y: 0, z: -621, w: 0.45, h: 3.8, d: 20 },
  { x: 65, y: 0, z: -631, w: 20, h: 3.8, d: 0.45 },
  { x: 59.45, y: 0, z: -611, w: 8.9, h: 3.8, d: 0.45 },
  { x: 70.55, y: 0, z: -611, w: 8.9, h: 3.8, d: 0.45 },
  { x: 75, y: 0, z: -621, w: 0.45, h: 3.8, d: 20 },
  { x: 65, y: 2.55, z: -611, w: 2.2, h: 1.25, d: 0.45 },

  // 3. Banco Metropolitano (h = 4.2 m, west door gap z: -164.1..-161.9)
  { x: 294, y: 0, z: -163, w: 0.5, h: 4.2, d: 26 },
  { x: 284, y: 0, z: -176, w: 20, h: 4.2, d: 0.5 },
  { x: 284, y: 0, z: -150, w: 20, h: 4.2, d: 0.5 },
  { x: 274, y: 0, z: -170.05, w: 0.5, h: 4.2, d: 11.9 },
  { x: 274, y: 0, z: -155.95, w: 0.5, h: 4.2, d: 11.9 },
  { x: 274, y: 2.65, z: -163, w: 0.5, h: 1.55, d: 2.2 },

  // 4. Casa familiar Miraflores: puerta sur con vano de 2.2 m.
  { x: -115, y: 0, z: 197, w: 16, h: 3.8, d: 0.45 },
  { x: -123, y: 0, z: 205, w: 0.45, h: 16, d: 0.45 },
  { x: -107, y: 0, z: 205, w: 0.45, h: 16, d: 0.45 },
  { x: -120.5, y: 0, z: 213, w: 9, h: 3.8, d: 0.45 },
  { x: -109.5, y: 0, z: 213, w: 9, h: 3.8, d: 0.45 },
  { x: -115, y: 2.55, z: 213, w: 2.2, h: 1.25, d: 0.45 },

  // 5. Casa urbana Lima Centro: segundo interior residencial explorable.
  { x: 130, y: 0, z: 197, w: 16, h: 3.8, d: 0.45 },
  { x: 122, y: 0, z: 205, w: 0.45, h: 16, d: 0.45 },
  { x: 138, y: 0, z: 205, w: 0.45, h: 16, d: 0.45 },
  { x: 125.5, y: 0, z: 213, w: 7, h: 3.8, d: 0.45 },
  { x: 134.5, y: 0, z: 213, w: 7, h: 3.8, d: 0.45 },
  { x: 130, y: 2.55, z: 213, w: 2.2, h: 1.25, d: 0.45 },
];

export type WorldPoiType = 'market' | 'home' | 'workshop' | 'bank';

export const INTERIOR_MARKER_LOCATIONS: Array<{
  x: number;
  z: number;
  name: string;
  type: WorldPoiType;
  symbol: string;
  color: string;
}> = [
  { x: 24, z: -86, name: 'Mercado Don Lucho', type: 'market', symbol: 'M', color: '#f59e0b' },
  { x: 65, z: -609, name: 'JATO · San Martín de Porres', type: 'home', symbol: 'H', color: '#38bdf8' },
  { x: 130, z: -300, name: 'Taller Lima · Reparación', type: 'workshop', symbol: 'T', color: '#a78bfa' },
  { x: 274, z: -163, name: 'Banco Metropolitano', type: 'bank', symbol: '$', color: '#34d399' },
  { x: -115, z: 213, name: 'Casa Familiar · Miraflores', type: 'home', symbol: 'H', color: '#38bdf8' },
  { x: 130, z: 213, name: 'Casa Urbana · Lima Centro', type: 'home', symbol: 'H', color: '#38bdf8' },
];
export interface SpeedBumpDef {
  x: number;
  z: number;
  axis: 'x' | 'z';
}

export const SPEED_BUMPS: SpeedBumpDef[] = [
  { x: 130, z: -10, axis: 'z' },
  { x: -130, z: 25, axis: 'z' },
  { x: 260, z: -120, axis: 'z' },
  { x: -335, z: 100, axis: 'z' },
  { x: -130, z: -655, axis: 'z' },
  { x: 130, z: -780, axis: 'z' },
];

export const ROADWORK_ZONES: Array<{ x: number; z: number; radius: number; label: string }> = [
  { x: 130, z: 45, radius: 13, label: 'Desvío por Obras Línea 2' },
  { x: -130, z: -545, radius: 12, label: 'Obra Vial Av. Perú / Callao' },
];

export const RIMAC_BRIDGE_XS = [-130, 0, 130, 260];

export function isOnBridge(x: number, z: number): boolean {
  if (z < -416 || z > -344) return false;
  return RIMAC_BRIDGE_XS.some((bx) => Math.abs(x - bx) < 16);
}

export function waterSurfaceAt(x: number, z: number): number | null {
  if (x >= -432 && x <= -337) {
    const t = THREE.MathUtils.clamp((-x - 337) / 95, 0, 1);
    const halfWidth = THREE.MathUtils.lerp(29, 17, t);
    if (Math.abs(z + 380) <= halfWidth) return THREE.MathUtils.lerp(-0.1, -24.6, t);
  }
  if (x < -386) {
    return -24.6;
  }
  if (x >= -290 && x <= 405 && z >= -402 && z <= -358 && !isOnBridge(x, z)) {
    return -3.2;
  }
  return null;
}

/**
 * Continuous terrain + walkable transit infrastructure elevation:
 * - Metropolitano BRT Platforms (x in [-2.6, 2.6], z around -125 and 115):
 *   0.85 m boarding platform + 2.0 m stairs (0.17 m risers) at north/south ends.
 * - Metro Línea 2 Entrance Stairs (x in [141.5, 146.5], z in [-200, -190]):
 *   Walkable stepped descent down to -1.2 m concourse landing.
 * - Pacific Ocean seabed, Bajada Armendáriz ramp, Río Rímac channel, and Cerro stairs.
 */
export function groundHeightAt(x: number, z: number): number {
  // Muelles transitables e isla nueva: alturas coherentes con sus mallas visibles.
  if (x >= -428 && x <= -386 && z >= -225 && z <= -215) return -22.9;
  if (x >= -662 && x <= -638 && z >= -225 && z <= -215) return -22.9;
  const islandBeachR = Math.hypot((x + 760) / 100, (z + 220) / 66);
  if (islandBeachR <= 1) {
    const islandHillR = Math.hypot((x + 760) / 72, (z + 220) / 50);
    return islandHillR < 1 ? -22.9 + 4.2 * Math.sqrt(Math.max(0, 1 - islandHillR * islandHillR)) : -22.9;
  }
  if (x < -386) {
    const seaT = THREE.MathUtils.clamp((-386 - x) / 60, 0, 1);
    return -24 - seaT * 8;
  }
  if (x < -290) {
    if (x >= -338 && z >= 55 && z <= 225) {
      const t = THREE.MathUtils.clamp((z - 55) / (225 - 55), 0, 1);
      return -24 * t;
    }
    return -24;
  }
  if (x > 490) return hillHeightAt(x, z);
  if (x > 405) {
    const t = THREE.MathUtils.clamp((x - 405) / 85, 0, 1);
    return t * 14;
  }
  // La ciudad mantiene una cota peatonal continua; el cauce del Rímac es visual,
  // no un corte que haga caer al jugador o deje sectores sin piso.
  // Metropolitano Station Platforms (x in [-2.6, 2.6], z around -125 and 115)
  if (Math.abs(x) <= 2.6) {
    for (const sz of [-125, 115]) {
      const dz = Math.abs(z - sz);
      if (dz <= 15.0) return 0.85;
      if (dz <= 17.0) {
        const t = THREE.MathUtils.clamp((17.0 - dz) / 2.0, 0, 1);
        return t * 0.85;
      }
    }
  }



  return 0;
}

export function getDistrictName(x: number, z: number): string {
  if (Math.hypot((x + 760) / 100, (z + 220) / 66) <= 1) return 'Isla Costa Verde';
  if (x < -386) return 'Océano Pacífico · Costa Verde';
  const village = SIERRA_VILLAGES.find((v) => Math.hypot(v.x - x, v.z - z) < 60);
  if (village) return village.name;
  if (x > 520) return 'Sierra de Lima · Carretera de los Cerros';
  if (x > 405) return 'Cerro San Cristóbal / Laderas · Lima Norte-Este';
  if (x < -295) return 'Circuito de Playas · Costa Verde';
  if (z >= -404 && z <= -356) {
    return isOnBridge(x, z) ? 'Puente Evitamiento · Río Rímac' : 'Río Rímac · Ribera';
  }
  if (z < -404) {
    if (x < -140 && z < -695) return 'Nuevo Jorge Chávez · Callao';
    if (x < -140) return 'Puerto del Callao · Zona Logística';
    if (Math.abs(x - 65) < 55 && Math.abs(z + 530) < 55) {
      return 'Parque Mayta Cápac · S.M.P.';
    }
    if (z < -700 && x < 40) {
      return 'Plaza Norte / Panamericana Norte · Independencia';
    }
    if (z > -530) {
      return 'Av. Perú · San Martín de Porres';
    }
    return 'Av. Habich / José Granda · S.M.P.';
  }
  if (Math.abs(x) < 16 && z >= -240 && z <= 260) {
    return 'Vía Expresa · Corredor Metropolitano';
  }
  if (Math.abs(x - 65) < 55 && Math.abs(z) < 55) return 'Parque Kennedy · Miraflores';
  if (x < -130) return 'Malecón Cisneros · Miraflores';
  if (x > 215 && z >= -165 && z <= 170) return 'Gamarra / La Victoria · Metro L1';
  if (z < -110 && x > 100) return 'Cercado de Lima · Centro Histórico (Metro L2)';
  if (z < -75) return 'San Isidro Financiero · Javier Prado';
  if (z > 150) return 'Barranco Bohemio · Bajada de Baños';
  return 'Av. Larco · Miraflores';
}

export function getFactionControl(x: number, z: number): string {
  if (z < -404 && x < -140) return 'Mafias Portuarias y Carga · Callao';
  if (x > 215 && z >= -165 && z <= 170) return 'Redes de Cupos · Galerías Gamarra';
  if (x > 405 || z < -404) return 'Juntas Vecinales / Cobro de Rutas Norte';
  if (z < -75 && x <= 100) return 'Consorcio Financiero · Seguridad Privada';
  if (x < -130 || (Math.abs(x - 65) < 60 && z > -400)) return 'Serenazgo Miraflores · Vigilancia';
  return 'Control Mixto PNP / Transporte';
}

export interface WorldHandles {
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.MeshStandardMaterial;
  oceanUniforms: { uTime: { value: number } };
  skyMat: THREE.MeshBasicMaterial;
  sunMesh: THREE.Mesh;
  roadMaterials: THREE.MeshStandardMaterial[];
  lighthouseTop: THREE.Group;
  cats: THREE.Group[];
  props: DestructibleProp[];
  pickups: PickupEntity[];
  interiorZones: InteriorZoneDef[];
  interiorDoors: InteractiveDoorState[];
  interiorLootSpots: InteriorLootSpot[];
  metroTrain: THREE.Group;
  metroUndergroundTrain: THREE.Group;
  ferryBoat?: THREE.Group;
}

function createPalmTree(
  x: number,
  y: number,
  z: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const leanX = ((Math.abs(Math.sin(x * 0.13 + z * 0.07)) - 0.5) * 0.9);
  const leanZ = ((Math.abs(Math.cos(x * 0.09 - z * 0.11)) - 0.5) * 0.9);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, 3.2, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.85, 6.6, leanZ * 0.85),
    new THREE.Vector3(leanX, 9.5, leanZ),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.34, 10, false);
  // Subtle natural taper along height
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vy = tPos.getY(i);
    const taper = THREE.MathUtils.lerp(1.25, 0.68, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cx = THREE.MathUtils.lerp(0, leanX, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cz = THREE.MathUtils.lerp(0, leanZ, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    tPos.setX(i, cx + (tPos.getX(i) - cx) * taper);
    tPos.setZ(i, cz + (tPos.getZ(i) - cz) * taper);
  }
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  group.add(trunk);

  // Curved arched palm fronds
  const frondGeo = new THREE.CylinderGeometry(0.06, 0.55, 4.4, 8, 5);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = Math.max(0, fPos.getY(i) + 2.2); // 0..4.4
    const t = THREE.MathUtils.clamp(fy / 4.4, 0, 1);
    fPos.setZ(i, fPos.getZ(i) - Math.pow(t, 1.8) * 1.45);
    fPos.setX(i, fPos.getX(i) * (1.1 - t * 0.5));
  }
  fPos.needsUpdate = true;
  frondGeo.computeVertexNormals();
  frondGeo.computeBoundingSphere();

  for (let i = 0; i < 7; i++) {
    const frondPivot = new THREE.Group();
    frondPivot.position.set(leanX, 9.45, leanZ);
    frondPivot.rotation.y = (i * Math.PI * 2) / 7;
    const frond = new THREE.Mesh(frondGeo, leafMat);
    frond.position.y = 1.65;
    frond.rotation.x = 1.08;
    frond.castShadow = true;
    frondPivot.add(frond);
    group.add(frondPivot);
  }
  group.position.set(x, y, z);
  return group;
}

function createKennedyCat(x: number, z: number, colorHex: number): THREE.Group {
  const cat = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 5, 10), mat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.16;
  cat.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mat);
  head.position.set(0, 0.28, 0.23);
  cat.add(head);
  [-0.055, 0.055].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 6), mat);
    ear.position.set(ex, 0.39, 0.22);
    cat.add(ear);
  });
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.28, 4, 8), mat);
  tail.position.set(0, 0.28, -0.24);
  tail.rotation.x = -0.65;
  cat.add(tail);
  cat.position.set(x, 0.24, z);
  cat.rotation.y = Math.random() * Math.PI * 2;
  return cat;
}

function addCollider(x: number, y: number, z: number, w: number, h: number, d: number, tag: string) {
  WORLD_COLLIDERS.push({ x, y, z, w, h, d, tag });
}

export function buildLimaWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): WorldHandles {
  WORLD_COLLIDERS.length = 0;
  const roadMaterials: THREE.MeshStandardMaterial[] = [];

  // 1. Sky Dome & Sun
  const skyGeo = new THREE.SphereGeometry(1500, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.sky,
    color: 0xffffff,
    side: THREE.BackSide,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'sky';
  scene.add(sky);
  buildHills(scene, textures.grass, groundHeightAt);
  buildSierra(scene, addCollider);
  buildRiverSource(scene, textures.ocean, groundHeightAt);

  const sunGeo = new THREE.PlaneGeometry(340, 340);
  const sunMat = new THREE.MeshBasicMaterial({
    map: textures.sunDisc,
    transparent: true,
    fog: false,
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(-920, 175, -180);
  sunMesh.rotation.y = Math.PI / 2;
  scene.add(sunMesh);

  // Shared PBR Concrete & Cerro Materials with World-Aligned Box UVs + Normal/Roughness maps
  const concreteRoofMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
    metalness: 0.05,
  });

  const groundPlateauGeo1 = new THREE.BoxGeometry(720, 26, 825);
  applyWorldBoxUVs(groundPlateauGeo1, 720, 26, 825, 22, 22);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.9,
    metalness: 0.04,
  });
  const southPlateau = new THREE.Mesh(groundPlateauGeo1, groundMat);
  southPlateau.position.set(60, -13, 66.5);
  southPlateau.receiveShadow = true;
  scene.add(southPlateau);

  const groundPlateauGeo2 = new THREE.BoxGeometry(720, 26, 520);
  applyWorldBoxUVs(groundPlateauGeo2, 720, 26, 520, 22, 22);
  const smpPlateau = new THREE.Mesh(groundPlateauGeo2, groundMat);
  smpPlateau.position.set(60, -13, -674);
  smpPlateau.receiveShadow = true;
  scene.add(smpPlateau);

  // Río Rímac riverbed & sloped concrete banks
  const riverBedGeo = new THREE.BoxGeometry(715, 6, 76);
  applyWorldBoxUVs(riverBedGeo, 715, 6, 76, 16, 16);
  const riverBed = new THREE.Mesh(
    riverBedGeo,
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      map: textures.concrete,
      normalMap: textures.concreteNormal,
      roughness: 0.92,
    })
  );
  riverBed.position.set(58, -10.2, -380);
  riverBed.receiveShadow = true;
  scene.add(riverBed);

  const bankMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughnessMap: textures.concreteRoughness,
    roughness: 0.88,
  });
  // Orillas en rampa que bajan al cauce, interrumpidas en cada puente para no tapar la pista
  const bankEnds = [-297, ...RIMAC_BRIDGE_XS.flatMap((bx) => [bx - 15, bx + 15]), 413];
  for (let i = 0; i < bankEnds.length; i += 2) {
    const from = bankEnds[i];
    const width = bankEnds[i + 1] - from;
    [[-414, -400], [-346, -360]].forEach(([top, bottom]) => {
      const run = bottom - top;
      const len = Math.hypot(run, 7.2);
      const geo = new THREE.BoxGeometry(width, 0.4, len);
      applyWorldBoxUVs(geo, width, 0.4, len, 14, 14);
      const bank = new THREE.Mesh(geo, bankMat);
      bank.position.set(from + width / 2, -3.8, (top + bottom) / 2);
      bank.rotation.x = Math.sign(run) * Math.atan2(7.2, Math.abs(run));
      bank.receiveShadow = true;
      scene.add(bank);
    });
  }

  // 2b. Zona 4: Cerro Hillside Terraces & Climbable Concrete Stairs (x > 405, smoothed vertex normals)
  const cerroHillGeo = new THREE.PlaneGeometry(85, 1380, 14, 68);
  cerroHillGeo.rotateX(-Math.PI / 2);
  const cPos = cerroHillGeo.attributes.position;
  const cUv = cerroHillGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    const lx = cPos.getX(i); // -55..+55 -> world x = 405..515
    const lz = cPos.getZ(i);
    const wx = 447.5 + lx;
    const t = THREE.MathUtils.clamp((wx - 405) / 85, 0, 1);
    const ridge = (Math.sin(lz * 0.018) * 1.15 + Math.cos(lz * 0.043 + wx * 0.08) * 0.45) * Math.sin(t * Math.PI) * 0.15;
    cPos.setY(i, t * 14 + ridge);
    cUv.setXY(i, wx / 18, lz / 18);
  }
  cerroHillGeo.computeVertexNormals();
  const cerroHill = new THREE.Mesh(
    cerroHillGeo,
    new THREE.MeshStandardMaterial({
      map: textures.cerroSoil,
      normalMap: textures.cerroSoilNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  cerroHill.position.set(447.5, 0, -220);
  cerroHill.receiveShadow = true;
  scene.add(cerroHill);

  const stairMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.84,
  });
  [-590, -70, 55, 200].forEach((sz) => {
    for (let s = 0; s < 16; s++) {
      const sx = 407 + s * 5.2;
      const sy = groundHeightAt(sx, sz);
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.0, 11), stairMat);
      step.position.set(sx, sy - 0.35, sz);
      step.receiveShadow = true;
      scene.add(step);
    }
  });

  // 3. Costa Verde Cliffs (Subdivided organic coastal slope with smooth vertex normals)
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0xb8a38a,
    map: textures.cerroSoil,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.94,
  });
  const cliffGreenMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.9,
  });

  const cliffSegments: Array<[number, number]> = [
    [-440, 990],
    [360, 270],
  ];
  cliffSegments.forEach(([cz, len]) => {
    const cliffGeo = new THREE.PlaneGeometry(52, len, 10, Math.max(12, Math.round(len / 24)));
    cliffGeo.rotateX(-Math.PI / 2);
    const clPos = cliffGeo.attributes.position;
    const clUv = cliffGeo.attributes.uv;
    for (let i = 0; i < clPos.count; i++) {
      const lx = clPos.getX(i); // -26..+26 -> world x = -332..-280
      const lz = clPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 26) / 52, 0, 1);
      const smoothSlope = t * t * (3 - 2 * t);
      const strata = Math.sin(lz * 0.045 + t * 5.0) * 0.65 * Math.sin(t * Math.PI);
      // PlaneGeometry starts in XY. After rotateX(-PI/2), its local Y
      // becomes world Z and local Z becomes world Y. Set local Y to form
      // the cross-section slope in world height without distorting the cliff length.
      clPos.setY(i, 24 - smoothSlope * 24 - strata);
      clUv.setXY(i, (lx + 26) / 14, (lz + cz) / 14);
    }
    cliffGeo.computeVertexNormals();
    const cliff = new THREE.Mesh(cliffGeo, cliffMat);
    cliff.position.set(-306, 0, cz);
    cliff.receiveShadow = true;
    scene.add(cliff);

    const gGeo = new THREE.PlaneGeometry(24, len, 6, Math.max(10, Math.round(len / 28)));
    gGeo.rotateX(-Math.PI / 2);
    const gPos = gGeo.attributes.position;
    const gUv = gGeo.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      const lx = gPos.getX(i);
      const lz = gPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 12) / 24, 0, 1);
      // Match the cliff slope: local Y maps to world height after rotation.
      gPos.setY(i, 12 - t * 12.1 - Math.sin(lz * 0.05) * 0.35);
      gUv.setXY(i, (lx + 12) / 12, (lz + cz) / 12);
    }
    gGeo.computeVertexNormals();
    const green = new THREE.Mesh(gGeo, cliffGreenMat);
    green.position.set(-296, 0.15, cz);
    scene.add(green);
  });

  // 4. Drivable Bajada Armendáriz Ramp (y=0 at z=55 down to y=-24 at z=225)
  const rampLen = Math.hypot(170, 24);
  const rampAngle = Math.atan2(24, 170);
  const rampTex = textures.road.clone();
  rampTex.needsUpdate = true;
  rampTex.repeat.set(1, 6);
  const rampNorm = textures.roadNormal.clone();
  rampNorm.needsUpdate = true;
  rampNorm.repeat.set(1, 6);
  const rampMat = new THREE.MeshStandardMaterial({
    map: rampTex,
    normalMap: rampNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.48,
    metalness: 0.22,
  });
  roadMaterials.push(rampMat);
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(48, 2, rampLen), rampMat);
  rampMesh.position.set(-314, -13, 140);
  rampMesh.rotation.x = rampAngle;
  rampMesh.receiveShadow = true;
  scene.add(rampMesh);

  // Realistic amber highway delineator bollards (no retro neon pink)
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.2,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
  });
  for (let z = 65; z <= 215; z += 30) {
    const y = groundHeightAt(-314, z);
    [-335, -293].forEach((bx) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.05, 8), bollardMat);
      bollard.position.set(bx, y + 0.52, z);
      scene.add(bollard);
      addCollider(bx, y, z, 0.45, 1.1, 0.45, 'bollard');
    });
  }

  // 5. Costa Verde Beach, Seabed Slope & Pacific Ocean + Río Rímac Water
  const beachMat = new THREE.MeshStandardMaterial({
    color: 0xc2a878,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.92,
  });
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(86, 1520), beachMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-343, -24, -220);
  beach.receiveShadow = true;
  scene.add(beach);

  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(72, 1520), beachMat);
  seabed.rotation.x = -Math.PI / 2;
  seabed.rotation.y = 0.13;
  seabed.position.set(-420, -28.4, -220);
  scene.add(seabed);

  const oceanUniforms = { uTime: { value: 0 } };
  const oceanGeo = new THREE.PlaneGeometry(860, 1750, 32, 52);
  const oceanMat = new THREE.MeshStandardMaterial({
    map: textures.ocean,
    roughness: 0.18,
    metalness: 0.65,
    emissive: 0x075985,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  if (!isSoftwareGl) {
    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = oceanUniforms.uTime;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.z += sin(transformed.x * 0.04 + uTime * 1.8) * 0.45 + cos(transformed.y * 0.05 + uTime * 1.3) * 0.35;`
        );
    };
  }
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-816, -24.6, -220);
  scene.add(oceanMesh);

  const rimacWater = new THREE.Mesh(new THREE.PlaneGeometry(700, 52), oceanMat);
  rimacWater.rotation.x = -Math.PI / 2;
  rimacWater.position.set(58, -3.2, -380);
  scene.add(rimacWater);

  // 6. Circuito de Playas Highway (y = -23.85)
  const costaTex = textures.road.clone();
  costaTex.needsUpdate = true;
  costaTex.repeat.set(1, 42);
  const costaRough = textures.roadRoughness.clone();
  costaRough.needsUpdate = true;
  costaRough.repeat.set(1, 42);
  const costaNorm = textures.roadNormal.clone();
  costaNorm.needsUpdate = true;
  costaNorm.repeat.set(1, 42);
  const costaRoadMat = new THREE.MeshStandardMaterial({
    map: costaTex,
    normalMap: costaNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: costaRough,
    roughness: 0.55,
    metalness: 0.25,
  });
  roadMaterials.push(costaRoadMat);
  const costaRoad = new THREE.Mesh(new THREE.PlaneGeometry(30, 1380), costaRoadMat);
  costaRoad.rotation.x = -Math.PI / 2;
  costaRoad.position.set(-335, -23.85, -220);
  costaRoad.receiveShadow = true;
  scene.add(costaRoad);

  // Marcas viales y defensas continuas del Circuito de Playas para definir carriles.
  const costaMarkMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const costaCenterMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const costaBarrierMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.62, metalness: 0.58 });
  for (let z = -890; z <= 430; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 7.5), costaCenterMat);
    dash.position.set(-335, -23.76, z);
    scene.add(dash);
  }
  for (const x of [-348.5, -321.5]) {
    const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 1360), costaMarkMat);
    edgeLine.position.set(x, -23.76, -220);
    scene.add(edgeLine);
    for (let z = -890; z <= 430; z += 24) {
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.72, 18),
        costaBarrierMat
      );
      barrier.position.set(x, -23.32, z);
      barrier.castShadow = true;
      scene.add(barrier);
    }
  }

  // 7. Upper Lima & San Martín de Porres Avenue Grid
  const roadXCoords = [-265, -130, 0, 130, 260, 390];
  const roadZCoords = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];

  const vRoadTex = textures.road.clone();
  vRoadTex.needsUpdate = true;
  vRoadTex.repeat.set(1, 38);
  const vRoadRough = textures.roadRoughness.clone();
  vRoadRough.needsUpdate = true;
  vRoadRough.repeat.set(1, 38);
  const vRoadNorm = textures.roadNormal.clone();
  vRoadNorm.needsUpdate = true;
  vRoadNorm.repeat.set(1, 38);
  const vRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  roadMaterials.push(vRoadMat);

  roadXCoords.forEach((rx) => {
    const isBridgeAxis = RIMAC_BRIDGE_XS.includes(rx);
    if (isBridgeAxis) {
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 1320), vRoadMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(rx, 0.05, -240);
      rMesh.receiveShadow = true;
      scene.add(rMesh);

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(30, 1.4, 72),
        concreteRoofMat
      );
      deck.position.set(rx, -0.7, -380);
      deck.castShadow = true;
      deck.receiveShadow = true;
      scene.add(deck);

      [-14, 14].forEach((side) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 1.15, 62),
          new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.4 })
        );
        rail.position.set(rx + side, 0.58, -380);
        scene.add(rail);
        addCollider(rx + side, 0, -380, 0.7, 1.2, 62, 'bridge_rail');
      });
    } else {
      const southPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), vRoadMat);
      southPart.rotation.x = -Math.PI / 2;
      southPart.position.set(rx, 0.05, 34);
      southPart.receiveShadow = true;
      scene.add(southPart);

      const northPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 480), vRoadMat);
      northPart.rotation.x = -Math.PI / 2;
      northPart.position.set(rx, 0.05, -654);
      northPart.receiveShadow = true;
      scene.add(northPart);
    }
  });

  const hRoadTex = textures.road.clone();
  hRoadTex.needsUpdate = true;
  hRoadTex.repeat.set(1, 24);
  const hRoadMat = new THREE.MeshStandardMaterial({
    map: hRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  roadMaterials.push(hRoadMat);

  roadZCoords.forEach((rz) => {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), hRoadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.rotation.z = Math.PI / 2;
    rMesh.position.set(80, 0.08, rz);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  });

  // 7a. Diagonal avenues are real road surfaces, built segment-by-segment
  // from the same centerlines rendered on the pause map.
  const diagonalRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: vRoadRough,
    roughness: 0.78,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const diagonalSidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.92,
  });
  roadMaterials.push(diagonalRoadMat);
  DIAGONAL_AVENUES.forEach((avenue) => {
    for (let i = 0; i < avenue.length - 1; i++) {
      const [ax, az] = avenue[i];
      const [bx, bz] = avenue[i + 1];
      // Keep the new connectors on the flat urban basin; the coastal cliff,
      // river channel and Sierra retain their own terrain/road systems.
      if (ax < -285 || bx < -285 || ax > 405 || bx > 405) continue;
      if (az < -855 || bz < -855 || az > 325 || bz > 325) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      if (length < 18) continue;
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      if (mz >= -414 && mz <= -346) continue;
      const elevation = groundHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(30, 0.12, length + 3), diagonalSidewalkMat);
      shoulder.position.set(mx, elevation + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(22, 0.13, length), diagonalRoadMat);
      road.position.set(mx, elevation + 0.105, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
    }
  });

  // 7b. Carreteras de conexión a los tres pueblos serranos.
  const villageRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex, normalMap: vRoadNorm, normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: vRoadRough, roughness: 0.78, metalness: 0.03,
  });
  const villageEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  roadMaterials.push(villageRoadMat);
  HILL_VILLAGE_LINKS.forEach((villageLink) => {
    const points = villageLink.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
      const y = hillHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, length + 0.5), diagonalSidewalkMat);
      shoulder.position.set(mx, y + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, length), villageRoadMat);
      road.position.set(mx, y + 0.12, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, length), villageEdgeMat);
        edge.position.set(mx + Math.cos(angle) * side * 6.5, y + 0.22, mz - Math.sin(angle) * side * 6.5);
        edge.rotation.y = angle;
        scene.add(edge);
      }
    }
  });

  // 7c. Rompe-muelles (Speed bumps) across Lima & SMP streets
  const bumpMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65 });
  SPEED_BUMPS.forEach((sb) => {
    const by = groundHeightAt(sb.x, sb.z);
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 24, 8), bumpMat);
    bump.rotation.z = Math.PI / 2;
    bump.position.set(sb.x, by + 0.08, sb.z);
    scene.add(bump);
  });

  // 7c. Dynamic Cover Walls (1.32 m metric brick walls with world-aligned UVs & normal map)
  const coverBrickMat = new THREE.MeshStandardMaterial({
    map: textures.cerroBrick,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.86,
  });
  const coverCapMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.72,
  });
  COVER_WALLS.forEach((cw) => {
    const geo = new THREE.BoxGeometry(cw.w, cw.h, cw.d);
    applyWorldBoxUVs(geo, cw.w, cw.h, cw.d, 3.2, 2.2);
    const wall = new THREE.Mesh(geo, [
      coverBrickMat,
      coverBrickMat,
      coverCapMat,
      coverCapMat,
      coverBrickMat,
      coverBrickMat,
    ]);
    wall.position.set(cw.x, cw.y + cw.h / 2, cw.z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(cw.w + 0.12, 0.12, cw.d + 0.12), coverCapMat);
    cap.position.set(cw.x, cw.y + cw.h + 0.06, cw.z);
    scene.add(cap);
  });

  // 8. Streetlamps (metric 6.2 m poles with sidewalk colliders)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd });
  for (let z = -820; z <= 300; z += 130) {
    if (z > -415 && z < -345) continue;
    [-145, -15, 115, 245].forEach((x) => {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 6.2, 8), poleMat);
      pole.position.y = 3.1;
      pole.castShadow = true;
      lamp.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), poleMat);
      arm.position.set(0.95, 6.1, 0);
      lamp.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.34), bulbMat);
      bulb.position.set(1.65, 5.98, 0);
      lamp.add(bulb);

      lamp.position.set(x, 0, z);
      scene.add(lamp);
      addCollider(x, 0, z, 0.55, 6.2, 0.55, 'streetlamp');
    });
  }

  // 9. Parque Kennedy (Miraflores)
  const parkGeo = new THREE.BoxGeometry(74, 0.08, 74);
  applyWorldBoxUVs(parkGeo, 74, 0.08, 74, 8, 8);
  const park = new THREE.Mesh(
    parkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  park.position.set(65, 0.04, 0);
  park.receiveShadow = true;
  scene.add(park);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.78,
  });
  const pathCross1 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.08, 8), stoneMat);
  pathCross1.position.set(65, 0.05, 0);
  scene.add(pathCross1);
  const pathCross2 = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 74), stoneMat);
  pathCross2.position.set(65, 0.05, 0);
  scene.add(pathCross2);

  const fountainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 7.4, 1.1, 24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, normalMap: textures.concreteNormal, roughness: 0.48 })
  );
  fountainBase.position.set(65, 0.65, 0);
  fountainBase.castShadow = true;
  scene.add(fountainBase);
  addCollider(65, 0, 0, 14.2, 2.5, 14.2, 'fountain_kennedy');

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(6.1, 6.1, 1.18, 24),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    })
  );
  fountainWater.position.set(65, 0.7, 0);
  scene.add(fountainWater);

  const fountainTier = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.7, 2.6, 16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 })
  );
  fountainTier.position.set(65, 1.85, 0);
  scene.add(fountainTier);

  const catColors = [0xf97316, 0x334155, 0xf8fafc, 0x78350f, 0x94a3b8];
  const cats: THREE.Group[] = [];
  [
    [52, 14],
    [76, -15],
    [56, -18],
    [78, 12],
    [62, 22],
  ].forEach(([cx, cz], idx) => {
    const cat = createKennedyCat(cx, cz, catColors[idx % catColors.length]);
    scene.add(cat);
    cats.push(cat);
  });

  // 9b. San Martín de Porres Landmarks: Parque Zonal Mayta Cápac + Losa Deportiva + Óvalo Habich
  const smpParkGeo = new THREE.BoxGeometry(82, 0.08, 82);
  applyWorldBoxUVs(smpParkGeo, 82, 0.08, 82, 8, 8);
  const smpPark = new THREE.Mesh(
    smpParkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  smpPark.position.set(65, 0.04, -530);
  smpPark.receiveShadow = true;
  scene.add(smpPark);

  const losaCourt = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.08, 22),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, normalMap: textures.concreteNormal, roughness: 0.65 })
  );
  losaCourt.position.set(65, 0.05, -530);
  losaCourt.receiveShadow = true;
  scene.add(losaCourt);

  const losaLines = new THREE.Mesh(
    new THREE.BoxGeometry(31, 0.09, 0.45),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  losaLines.position.set(65, 0.055, -530);
  scene.add(losaLines);

  // Óvalo Habich Roundabout & Monument (x = 0, z = -595)
  const ovaloBase = new THREE.Mesh(
    new THREE.CylinderGeometry(10.5, 11.4, 0.85, 24),
    stoneMat
  );
  ovaloBase.position.set(0, 0.42, -595);
  scene.add(ovaloBase);
  addCollider(0, 0, -595, 21.0, 14.0, 21.0, 'ovalo_habich');

  const ovaloPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 2.0, 11.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.55 })
  );
  ovaloPillar.position.set(0, 6.2, -595);
  ovaloPillar.castShadow = true;
  scene.add(ovaloPillar);

  const ovaloRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.35, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.6 })
  );
  ovaloRing.position.set(0, 12.6, -595);
  scene.add(ovaloRing);

  // 10. Faro de Miraflores
  const lighthouseGroup = new THREE.Group();
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.4, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, normalMap: textures.concreteNormal, roughness: 0.45 })
  );
  lhBase.position.y = 12;
  lhBase.castShadow = true;
  lighthouseGroup.add(lhBase);

  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(3.55, 3.9, 7, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 })
  );
  lhStripe.position.y = 12;
  lighthouseGroup.add(lhStripe);

  const lighthouseTop = new THREE.Group();
  lighthouseTop.position.y = 25.8;
  const lhBulb = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 3.6, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lighthouseTop.add(lhBulb);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(new THREE.ConeGeometry(16, 95, 16, 1, true), beamMat);
  beamCone.rotation.z = Math.PI / 2;
  beamCone.position.x = -48;
  lighthouseTop.add(beamCone);

  lighthouseGroup.add(lighthouseTop);
  lighthouseGroup.position.set(-285, 0, -25);
  scene.add(lighthouseGroup);
  addCollider(-285, 0, -25, 8.6, 26, 8.6, 'faro_miraflores');

  // 11. Buildings (2026 Modern + Colonial + Gamarra + Callao Port/Airport + Cerro Brick + SMP)
  // Per-face world-metric UVs + dedicated roof concrete material (zero UV stretching on rooftops)
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.4 });
  const parapetMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    color: 0x475569,
    roughness: 0.84,
    metalness: 0.1,
  });
  LIMA_BUILDINGS.forEach((b) => {
    const baseY = b.baseY ?? 0;
    const facadeW = b.style === 'modern' ? b.w * 0.9 : b.w;
    const facadeD = b.style === 'modern' ? b.d * 0.9 : b.d;
    const geo = new THREE.BoxGeometry(facadeW, b.h, facadeD);
    let wallMat: THREE.MeshStandardMaterial;

    if (b.style === 'colonial') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.colonialBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.78,
        metalness: 0.04,
      });
    } else if (b.style === 'cerro') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 7.5, 7.5);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.cerroBrick,
        normalMap: textures.brickNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.88,
        metalness: 0.04,
      });
    } else if (b.style === 'smp') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 16);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.smpBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.74,
        metalness: 0.08,
      });
    } else if (b.style === 'gamarra') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.gamarraBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.68,
        metalness: 0.14,
      });
    } else if (b.style === 'port' || b.style === 'airport') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 14);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.portContainer,
        normalMap: textures.concreteNormal,
        color: b.style === 'airport' ? 0xdbeafe : 0xffffff,
        roughness: b.style === 'airport' ? 0.34 : 0.64,
        metalness: b.style === 'airport' ? 0.42 : 0.28,
      });
    } else {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 22, 32);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.modernBuilding,
        roughness: 0.24,
        metalness: 0.56,
      });
    }

    const mesh = new THREE.Mesh(geo, [
      wallMat,
      wallMat,
      concreteRoofMat,
      concreteRoofMat,
      wallMat,
      wallMat,
    ]);
    mesh.position.set(b.x, baseY + b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    if (b.style !== 'cerro') {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(facadeW + 0.12, 0.55, facadeD + 0.12), parapetMat);
      parapet.position.set(b.x, baseY + b.h - 0.28, b.z);
      scene.add(parapet);
    }

    if (b.style === 'cerro' || b.style === 'smp') {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 1.85, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
      );
      tank.position.set(b.x + 3, baseY + b.h + 0.92, b.z - 2);
      scene.add(tank);
    }

    if (b.style === 'colonial') {
      const balc = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 3.2, 3.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x3e1f0d, roughness: 0.72 })
      );
      balc.position.set(b.x, baseY + b.h * 0.56, b.z + b.d / 2 + 1.0);
      balc.castShadow = true;
      scene.add(balc);
    } else if (b.style === 'modern') {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.26, 2.8, b.d * 0.22), hvacMat);
      hvac.position.set(b.x - b.w * 0.18, baseY + b.h + 1.4, b.z + b.d * 0.14);
      scene.add(hvac);

      if (b.h >= 100) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 14, 6), hvacMat);
        spire.position.set(b.x + b.w * 0.2, baseY + b.h + 7, b.z - b.d * 0.18);
        scene.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.5, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        beacon.position.set(b.x + b.w * 0.2, baseY + b.h + 14.2, b.z - b.d * 0.18);
        scene.add(beacon);
      }
    }
  });

  // 11b. Lima 2026 Mass Transit & Urban Infrastructure (100% Metric & Collision-Audited)
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
  });
  const metro1GreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.35 });
  const metropolitanoBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.28 });

  // Segregated BRT Barriers split cleanly around cross avenues (Z = -195, -65, 65, 195)
  const brtBarrierSpans: Array<[number, number]> = [
    [-255, -212],
    [-178, -82],
    [-48, 48],
    [82, 178],
    [212, 265],
  ];
  brtBarrierSpans.forEach(([zStart, zEnd]) => {
    const len = zEnd - zStart;
    const cz = (zStart + zEnd) * 0.5;
    [-7.4, 7.4].forEach((offsetX) => {
      const bGeo = new THREE.BoxGeometry(0.45, 0.72, len);
      applyWorldBoxUVs(bGeo, 0.45, 0.72, len, 4, 1);
      const segBarrier = new THREE.Mesh(bGeo, concreteMat);
      segBarrier.position.set(offsetX, 0.36, cz);
      segBarrier.castShadow = true;
      segBarrier.receiveShadow = true;
      scene.add(segBarrier);
      addCollider(offsetX, 0, cz, 0.5, 0.75, len, 'brt_barrier');
    });
  });

  // Estaciones del Metropolitano (Andén 0.85 m, Techo libre a 4.25 m = 3.40 m libres sobre el andén, Escaleras 0.17 m x 0.40 m)
  [-125, 115].forEach((sz) => {
    const platGeo = new THREE.BoxGeometry(5.2, 0.85, 30);
    applyWorldBoxUVs(platGeo, 5.2, 0.85, 30, 5, 1.5);
    const plat = new THREE.Mesh(platGeo, concreteMat);
    plat.position.set(0, 0.425, sz);
    plat.receiveShadow = true;
    scene.add(plat);

    // 5-step walkable entry stairs at North & South ends (17 cm riser, 40 cm tread)
    [-1, 1].forEach((endDir) => {
      for (let s = 0; s < 5; s++) {
        const stepH = (5 - s) * 0.17;
        const stepZ = sz + endDir * (15.2 + s * 0.40);
        const step = new THREE.Mesh(new THREE.BoxGeometry(5.2, stepH, 0.42), concreteMat);
        step.position.set(0, stepH * 0.5, stepZ);
        step.receiveShadow = true;
        scene.add(step);
      }
    });

    // Clear canopy at y = 4.45 m (underside 4.25 m -> 3.40 m / 340 cm headroom above 0.85 m platform!)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.4, 34), metropolitanoBlueMat);
    canopy.position.set(0, 4.45, sz);
    canopy.castShadow = true;
    scene.add(canopy);

    const yellowStripe = new THREE.Mesh(
      new THREE.BoxGeometry(6.75, 0.22, 34.2),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    yellowStripe.position.set(0, 4.22, sz);
    scene.add(yellowStripe);

    // Central structural columns & turnstile pillars (with colliders)
    [-12, 0, 12].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 3.6, 10), poleMat);
      post.position.set(0, 0.85 + 1.8, sz + pz);
      post.castShadow = true;
      scene.add(post);
      addCollider(0, 0.85, sz + pz, 0.45, 3.6, 0.45, 'metropolitano_post');
    });

    // Boarding safety side rails at north/south halves (leaving center boarding bays open)
    [-2.45, 2.45].forEach((rx) => {
      [-9, 9].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 8.0), poleMat);
        rail.position.set(rx, 0.85 + 0.525, sz + rz);
        scene.add(rail);
        addCollider(rx, 0.85, sz + rz, 0.24, 1.1, 8.0, 'metropolitano_rail');
      });
    });
  });

  // B) Metro elevado Línea 1: viaducto longitudinal (x = 260, z: -480..280)
  const viaductGeo = new THREE.BoxGeometry(8.5, 1.8, 760);
  applyWorldBoxUVs(viaductGeo, 8.5, 1.8, 760, 12, 4);
  const viaductDeck = new THREE.Mesh(viaductGeo, concreteMat);
  viaductDeck.position.set(260, 14.2, -100);
  viaductDeck.castShadow = true;
  scene.add(viaductDeck);

  [-1, 1].forEach((side) => {
    const viaductRail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 760), metro1GreenMat);
    viaductRail.position.set(260 + side * 4.55, 15.2, -100);
    scene.add(viaductRail);
  });

  for (let vz = -460; vz <= 260; vz += 45) {
    if (vz > -410 && vz < -350) continue;
    const pGeo = new THREE.BoxGeometry(2.4, 14.2, 2.8);
    applyWorldBoxUVs(pGeo, 2.4, 14.2, 2.8, 3, 4);
    const pier = new THREE.Mesh(pGeo, concreteMat);
    pier.position.set(260, 7.1, vz);
    pier.castShadow = true;
    scene.add(pier);
    addCollider(260, 0, vz, 2.5, 14.2, 2.9, 'metro_l1_pier');
  }

  // C) Tren urbano elevado y visible: corredor despejado, sin túnel ni rampas subterráneas.
  const metroSignMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.38, metalness: 0.35 });
  const metroGlassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.48 });
  const metroYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.3 });
  const railDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.8, 760), concreteMat);
  railDeck.position.set(260, 15.5, -100);
  railDeck.receiveShadow = true;
  railDeck.castShadow = true;
  scene.add(railDeck);
  [-1.35, 1.35].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(260 + offset, 16.0, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(260, 15.93, z);
    scene.add(sleeper);
  }
  // Pórticos laterales: dejan libre el gálibo de la calzada y no añaden colisionadores.
  for (let x = 155; x <= 370; x += 43) {
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 0.9), concreteMat);
      pier.position.set(x, 3.15, -320 + side * 5.4);
      pier.castShadow = true;
      scene.add(pier);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.7, 0.9), concreteMat);
    crossBeam.position.set(x, 6.1, -320);
    scene.add(crossBeam);
  }
  // Estaciones de superficie compactas en los extremos del viaducto.
  [-430, 230].forEach((sz, idx) => {
    const platform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 8), concreteMat);
    platform.position.set(260, 0.14, sz);
    platform.receiveShadow = true;
    scene.add(platform);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(13, 0.32, 7), metroSignMat);
    canopy.position.set(260, 4.0, sz);
    scene.add(canopy);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 0.16), metroYellowMat);
    sign.position.set(260, 4.75, sz + 3.65);
    scene.add(sign);
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), metroSignMat);
    label.position.set(260 + (idx ? 6 : -6), 0.9, sz + 5.2);
    scene.add(label);
  });
  // Andén central de intercambio para facilitar el acceso a ambas líneas.
  const transferPlatform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 10), concreteMat);
  transferPlatform.position.set(260, 0.14, -320);
  scene.add(transferPlatform);
  // Acceso central abierto: dos pilares y dintel, sin una pared sólida delante del jugador.
  const undergroundPillarGeometry = new THREE.BoxGeometry(1.1, 6.2, 1.1);
  [-5.4, 5.4].forEach((offset) => {
    const pillar = new THREE.Mesh(undergroundPillarGeometry, metroSignMat);
    pillar.position.set(130 + offset, 3.1, -320);
    pillar.castShadow = true;
    scene.add(pillar);
  });
  const undergroundHeader = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
  undergroundHeader.position.set(130, 6.0, -320);
  undergroundHeader.castShadow = true;
  scene.add(undergroundHeader);
  const undergroundBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.32, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x5eead4 })
  );
  undergroundBeacon.position.set(130, 4.85, -319.35);
  scene.add(undergroundBeacon);
  // La interacción E activa el viaje; el marco permanece abierto y no bloquea el acceso.

  // Tren articulado: circula por encima del tráfico, sin atravesar edificios ni vehículos.
  const metroTrain = new THREE.Group();
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.42, roughness: 0.32 });
  const trainStripeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.35, roughness: 0.3 });
  const trainBody = new THREE.Mesh(new THREE.BoxGeometry(21, 3.0, 3.65), trainBodyMat);
  trainBody.position.y = 1.65;
  trainBody.castShadow = true;
  metroTrain.add(trainBody);
  const trainStripe = new THREE.Mesh(new THREE.BoxGeometry(21.1, 0.52, 3.72), trainStripeMat);
  trainStripe.position.y = 1.05;
  metroTrain.add(trainStripe);
  for (const side of [-1, 1]) {
    for (let wx = -8; wx <= 8; wx += 4) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.05, 0.08), metroGlassMat);
      window.position.set(wx, 2.12, side * 1.86);
      metroTrain.add(window);
    }
    for (const dx of [-3.5, 3.5]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.15, 0.1), trainBodyMat);
      door.position.set(dx, 1.55, side * 1.88);
      metroTrain.add(door);
    }
  }
  const trainFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 3.5), trainStripeMat);
  trainFront.position.set(10.55, 1.6, 0);
  metroTrain.add(trainFront);
  for (const z of [-1.05, 1.05]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    light.position.set(10.68, 1.15, z);
    metroTrain.add(light);
  }
  for (const x of [-7, 7]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 2.8), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.55 }));
    bogie.position.set(x, 0.22, 0);
    metroTrain.add(bogie);
  }
  metroTrain.position.set(260, 8.0, -320);
  metroTrain.rotation.y = Math.PI / 2;
  metroTrain.name = 'tren-urbano-elevado';
  scene.add(metroTrain);

  // E) Línea 2 subterránea: túnel, vía, estaciones y tren autónomo.
  const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x202a36, roughness: 0.96, side: THREE.BackSide });
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 760, 20, 1, true), tunnelMat);
  tunnel.rotation.x = Math.PI / 2;
  tunnel.position.set(130, -7.2, -100);
  scene.add(tunnel);
  const undergroundBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.8, 760), concreteMat);
  undergroundBed.position.set(130, -12.1, -100);
  scene.add(undergroundBed);
  [-1.25, 1.25].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(130 + offset, -11.6, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(130, -11.72, z);
    scene.add(sleeper);
  }
  // Bocas de estación y escaleras de acceso desde la superficie.
  [-460, 260].forEach((sz) => {
    // Portales abiertos para que las entradas de estación se lean como accesos y no como muros.
    [-5.4, 5.4].forEach((offset) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7, 1.1), metroSignMat);
      post.position.set(130 + offset, 3.5, sz);
      post.castShadow = true;
      scene.add(post);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
    lintel.position.set(130, 6.7, sz);
    scene.add(lintel);
    const stair = new THREE.Mesh(new THREE.BoxGeometry(5, 0.22, 18), concreteMat);
    stair.position.set(130, -2.0, sz + (sz < 0 ? 10 : -10));
    stair.rotation.x = sz < 0 ? -0.42 : 0.42;
    scene.add(stair);
  });
  const metroUndergroundTrain = metroTrain.clone(true);
  metroUndergroundTrain.position.set(130, -11.45, -320);
  metroUndergroundTrain.rotation.y = Math.PI / 2;
  metroUndergroundTrain.name = 'tren-urbano-subterraneo';
  scene.add(metroUndergroundTrain);

  // D) Puerto del Callao (Grúas pórtico y contenedores) + Torre de Control Nuevo Jorge Chávez
  const craneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.5 });
  [-560, -640].forEach((cz) => {
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg1.position.set(-245, 17, cz - 7);
    scene.add(leg1);
    addCollider(-245, 0, cz - 7, 2.0, 34, 2.0, 'callao_crane');

    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg2.position.set(-245, 17, cz + 7);
    scene.add(leg2);
    addCollider(-245, 0, cz + 7, 2.0, 34, 2.0, 'callao_crane');

    const boom = new THREE.Mesh(new THREE.BoxGeometry(44, 2.2, 4.5), craneOrangeMat);
    boom.position.set(-262, 33, cz);
    scene.add(boom);
  });

  const atcTower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.4, 48, 12), concreteMat);
  atcTower.position.set(-238, 24, -805);
  atcTower.castShadow = true;
  scene.add(atcTower);
  addCollider(-238, 0, -805, 6.8, 48, 6.8, 'atc_tower');

  const atcCab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 4.0, 5.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 })
  );
  atcCab.position.set(-238, 49, -805);
  scene.add(atcCab);

  // Aeropuerto Jorge Chávez: pista despejada en el corredor libre entre manzanas del Callao.
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.92, metalness: 0.02 });
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(34, 270), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-130, 0.12, -850);
  runway.receiveShadow = true;
  scene.add(runway);
  const runwayEdgeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.8 });
  for (const x of [-146, -114]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 264), runwayEdgeMat);
    edge.position.set(x, 0.16, -850);
    scene.add(edge);
  }
  const runwayDashMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  for (let z = -972; z <= -728; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 8), runwayDashMat);
    dash.position.set(-130, 0.17, z);
    scene.add(dash);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(74, 36), concreteMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-130, 0.1, -704);
  apron.receiveShadow = true;
  scene.add(apron);
  const terminalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72, metalness: 0.12 });
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(42, 10, 18), terminalMat);
  terminal.position.set(-130, 5, -675);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  scene.add(terminal);
  const terminalGlass = new THREE.Mesh(new THREE.BoxGeometry(42.2, 3.2, 0.22), metroGlassMat);
  terminalGlass.position.set(-130, 5.8, -665.85);
  scene.add(terminalGlass);
  const terminalRoof = new THREE.Mesh(new THREE.BoxGeometry(44, 0.65, 20), concreteMat);
  terminalRoof.position.set(-130, 10.3, -675);
  scene.add(terminalRoof);
  const terminalSign = new THREE.Mesh(new THREE.BoxGeometry(16, 1.7, 0.35), metroSignMat);
  terminalSign.position.set(-130, 8.5, -665.6);
  scene.add(terminalSign);
  // Luces de borde y aproximación de pista, fuera del área de rodaje.
  const runwayLightMat = new THREE.MeshBasicMaterial({ color: 0xbfdbfe });
  for (let z = -970; z <= -730; z += 24) {
    for (const x of [-149, -111]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), runwayLightMat);
      light.position.set(x, 0.42, z);
      scene.add(light);
    }
  }

  // Aeronave estacionada, plataforma de embarque y zona de servicio del terminal.
  const airportPlane = new THREE.Group();
  const aircraftBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.32 });
  const aircraftAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42, metalness: 0.28 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 28, 14), aircraftBodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 2.15;
  airportPlane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.14, 4.2, 14), aircraftBodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 2.15, 16.0);
  airportPlane.add(nose);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.42, 5.2), aircraftBodyMat);
  wings.position.set(0, 1.95, -1.5);
  airportPlane.add(wings);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(12, 0.34, 3.2), aircraftAccentMat);
  tailWing.position.set(0, 3.0, -11.8);
  airportPlane.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.0, 4.2), aircraftAccentMat);
  fin.position.set(0, 3.6, -11.5);
  airportPlane.add(fin);
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.32 });
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 3.2, 12), engineMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 8.5, 1.35, -1.5);
    airportPlane.add(engine);
  }
  airportPlane.position.set(-112, 0.2, -704);
  airportPlane.rotation.y = Math.PI;
  airportPlane.name = 'avion-estacionado-aeropuerto-jorge-chavez';
  airportPlane.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(airportPlane);

  const jetBridge = new THREE.Mesh(
    new THREE.BoxGeometry(24, 2.4, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.52 })
  );
  jetBridge.position.set(-121, 3.0, -680);
  jetBridge.rotation.y = -0.18;
  scene.add(jetBridge);

  // E) Se eliminan barreras transversales y rejas con colisión para mantener libres las calzadas.

  const wireMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (let z = -780; z <= 120; z += 130) {
    if (z > -415 && z < -345) continue;
    const wire1 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire1.position.set(180, 6.2, z);
    scene.add(wire1);
    const wire2 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire2.position.set(50, 5.9, z + 3);
    scene.add(wire2);
  }

  // 12. Palm Trees (Malecón, Parque Kennedy & Parque Mayta Cápac SMP)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 });
  for (let z = -820; z <= 340; z += 45) {
    if (z > -410 && z < -350) continue;
    scene.add(createPalmTree(-288, 0, z, trunkMat, leafMat));
    if (Math.abs(z) < 35) {
      scene.add(createPalmTree(42, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(88, 0, z, trunkMat, leafMat));
    }
    if (Math.abs(z + 530) < 35) {
      scene.add(createPalmTree(30, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(100, 0, z, trunkMat, leafMat));
    }
  }

  // 13. Destructible Barrels & Props (metric 0.96 m height)
  const barrelCoords: Array<[number, number, boolean]> = [
    [-112, -50, true],
    [-115, -46, false],
    [15, -48, true],
    [118, 48, true],
    [-250, -55, true],
    [-250, 75, true],
    [245, -180, true],
    [145, 185, true],
    [-145, 205, true],
    [-320, -40, true],
    [420, -65, true],
    [-15, -480, true],
    [145, -605, true],
    [-115, -735, true],
  ];
  const props: DestructibleProp[] = barrelCoords.map(([bx, bz, explosive], idx) => {
    const by = groundHeightAt(bx, bz);
    const mesh = createBarrelModel(explosive);
    mesh.position.set(bx, by, bz);
    scene.add(mesh);
    return {
      id: idx + 1,
      mesh,
      x: bx,
      y: by,
      z: bz,
      radius: 0.45,
      hp: 35,
      explosive,
      respawnTimer: 0,
    };
  });

  // 14. Pickups
  const pickupDefs: Array<[number, number, PickupKind, string]> = [
    [45, -24, 'ammo', 'Munición Completa'],
    [85, 24, 'health', 'Botiquín +50 Salud'],
    [-130, -82, 'armor', 'Chaleco Táctico +50'],
    [-265, -20, 'weapon_shotgun', 'SPAS-86 + Cartuchos'],
    [-65, -195, 'weapon_rpg', 'Cohetes RPG-86'],
    [195, -195, 'cash', 'Botín S/ 500'],
    [-335, 10, 'armor', 'Chaleco Costa Verde'],
    [130, 130, 'ammo', 'Caja de Munición'],
    [0, 195, 'health', 'Botiquín +50 Salud'],
    [450, -68, 'weapon_rpg', 'Alijo Cerro RPG-86'],
    [65, -500, 'health', 'Botiquín Parque Mayta Cápac'],
    [-20, -595, 'cash', 'Botín Óvalo Habich S/ 500'],
    [-130, -725, 'weapon_shotgun', 'Escopeta Plaza Norte'],
    [130, -465, 'armor', 'Chaleco Av. Perú'],
  ];
  const pickups: PickupEntity[] = pickupDefs.map(([px, pz, kind, label], idx) => {
    const py = groundHeightAt(px, pz);
    const mesh = createPickupModel(kind);
    mesh.position.set(px, py, pz);
    scene.add(mesh);
    return {
      id: idx + 1,
      kind,
      label,
      mesh,
      x: px,
      y: py,
      z: pz,
      active: true,
      respawnTimer: 0,
    };
  });

  // 15. Seamless Walk-In Interiors (Human Metric 3.8 m – 4.2 m Ceilings, World-Aligned Walls, Clean Lighting)
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.72,
    metalness: 0.06,
  });
  const interiorTileMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    normalMap: textures.concreteNormal,
    roughness: 0.48,
    metalness: 0.08,
  });
  const woodCounterMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65, metalness: 0.08 });
  const bankMarbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.16 });

  INTERIOR_WALLS.forEach((w) => {
    const geo = new THREE.BoxGeometry(w.w, w.h, w.d);
    applyWorldBoxUVs(geo, w.w, w.h, w.d, 4, 4);
    const mesh = new THREE.Mesh(geo, interiorWallMat);
    mesh.position.set(w.x, w.y + w.h / 2, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  const buildInteriorShell = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    accentHex: number,
    floorMat: THREE.Material
  ) => {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.12, d - 0.5), floorMat);
    floor.position.set(cx, 0.06, cz);
    floor.receiveShadow = true;
    scene.add(floor);

    const roofGeo = new THREE.BoxGeometry(w + 0.6, 0.36, d + 0.6);
    applyWorldBoxUVs(roofGeo, w + 0.6, 0.36, d + 0.6, 6, 6);
    const roof = new THREE.Mesh(roofGeo, concreteRoofMat);
    roof.position.set(cx, h + 0.18, cz);
    roof.castShadow = true;
    scene.add(roof);

    const light = new THREE.PointLight(accentHex, isSoftwareGl ? 1.8 : 2.6, 26, 1.4);
    light.position.set(cx, h - 0.45, cz);
    scene.add(light);
    return light;
  };

  // A) Pollería & Bodega "Don Lucho" (1.05 m metric counter, h = 3.8 m)
  const bodegaLight = buildInteriorShell(24, -96, 20, 20, 3.8, 0xfef3c7, interiorTileMat);
  const bodegaCounter = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.05, 1.1), woodCounterMat);
  bodegaCounter.position.set(24, 0.525, -100);
  scene.add(bodegaCounter);
  addCollider(24, 0, -100, 9.2, 1.1, 1.1, 'interior_counter');
  const bodegaSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.55, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 })
  );
  bodegaSign.position.set(24, 3.25, -85.6);
  scene.add(bodegaSign);


  // B) JATO de San Martín de Porres, zona Av. Habich / José Granda (h = 3.8 m)
  const refugioLight = buildInteriorShell(65, -621, 20, 20, 3.8, 0xe0f2fe, woodCounterMat);
  const refugioTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 3.6), bankMarbleMat);
  refugioTable.position.set(61, 0.425, -621);
  scene.add(refugioTable);
  addCollider(61, 0, -621, 2.2, 0.9, 3.6, 'interior_table');
  const refugioSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.55, 3.8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
  );
  refugioSign.position.set(75.4, 3.25, -621);
  scene.add(refugioSign);

  // C) Banco Metropolitano (Centro Histórico, h = 4.2 m)
  const bancoLight = buildInteriorShell(284, -163, 20, 26, 4.2, 0xf8fafc, bankMarbleMat);
  const bancoCounter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 12), woodCounterMat);
  bancoCounter.position.set(285, 0.55, -163);
  scene.add(bancoCounter);
  addCollider(285, 0, -163, 1.15, 1.15, 12, 'interior_counter');
  const bancoVault = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.6, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.25 })
  );
  bancoVault.position.set(291.5, 1.3, -163);
  scene.add(bancoVault);
  addCollider(291.5, 0, -163, 2.3, 2.7, 2.9, 'bank_vault');
  const bancoSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.6, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35 })
  );
  bancoSign.position.set(273.6, 3.55, -163);
  scene.add(bancoSign);

  // Dos viviendas con interiores completos y accesibles a pie.
  const casaMirafloresLight = buildInteriorShell(-115, 205, 16, 16, 3.8, 0xfef3c7, woodCounterMat);
  const casaMirafloresBed = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 2.3), bankMarbleMat);
  casaMirafloresBed.position.set(-119, 0.35, 201);
  scene.add(casaMirafloresBed);
  const casaMirafloresTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 1.4), woodCounterMat);
  casaMirafloresTable.position.set(-111, 0.39, 208);
  scene.add(casaMirafloresTable);

  const casaCentroLight = buildInteriorShell(130, 205, 16, 16, 3.8, 0xdbeafe, interiorTileMat);
  const casaCentroSofa = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.25), woodCounterMat);
  casaCentroSofa.position.set(134, 0.43, 201);
  scene.add(casaCentroSofa);
  const casaCentroTable = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.5), bankMarbleMat);
  casaCentroTable.position.set(126, 0.36, 208);
  scene.add(casaCentroTable);

  const interiorZones: InteriorZoneDef[] = [
    {
      id: 'bodega_lucho',
      name: 'Mercado Don Lucho · Bodega y Comidas',
      kind: 'bodega',
      minX: 14,
      maxX: 34,
      minZ: -106,
      maxZ: -86,
      roofY: 3.8,
      light: bodegaLight,
    },
    {
      id: 'refugio_smp',
      name: 'JATO · San Martín de Porres',
      kind: 'refugio',
      minX: 55,
      maxX: 75,
      minZ: -631,
      maxZ: -611,
      roofY: 3.8,
      light: refugioLight,
    },
    {
      id: 'banco_centro',
      name: 'Banco Metropolitano · Centro',
      kind: 'banco',
      minX: 274,
      maxX: 294,
      minZ: -176,
      maxZ: -150,
      roofY: 4.2,
      light: bancoLight,
    },
    {
      id: 'casa_miraflores',
      name: 'Casa Familiar · Miraflores',
      kind: 'bodega',
      minX: -123,
      maxX: -107,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaMirafloresLight,
    },
    {
      id: 'casa_centro',
      name: 'Casa Urbana · Lima Centro',
      kind: 'bodega',
      minX: 122,
      maxX: 138,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaCentroLight,
    },
  ];

  // Physical Hinged Swinging Doors (Metric 2.20 m x 2.55–2.65 m double doors)
  const doorDefs: InteractiveDoorDef[] = [
    {
      id: 'door_bodega',
      interiorId: 'bodega_lucho',
      hingeX: 22.9,
      hingeY: 0,
      hingeZ: -86,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0xd97706,
      glass: true,
    },
    {
      id: 'door_refugio',
      interiorId: 'refugio_smp',
      hingeX: 63.9,
      hingeY: 0,
      hingeZ: -611,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0284c7,
      glass: false,
    },
    {
      id: 'door_banco',
      interiorId: 'banco_centro',
      hingeX: 274,
      hingeY: 0,
      hingeZ: -164.1,
      baseAngle: -Math.PI / 2,
      width: 2.2,
      height: 2.65,
      thickness: 0.14,
      color: 0x16a34a,
      glass: true,
    },
    {
      id: 'door_casa_miraflores',
      interiorId: 'casa_miraflores',
      hingeX: -116.1,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x92400e,
      glass: false,
    },
    {
      id: 'door_casa_centro',
      interiorId: 'casa_centro',
      hingeX: 128.9,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0f766e,
      glass: false,
    },
  ];

  const interiorDoors: InteractiveDoorState[] = doorDefs.map((dd) => {
    const pivot = new THREE.Group();
    pivot.position.set(dd.hingeX, dd.hingeY, dd.hingeZ);
    pivot.rotation.y = dd.baseAngle;

    const leafMat = new THREE.MeshStandardMaterial({
      color: dd.color,
      roughness: dd.glass ? 0.18 : 0.6,
      metalness: dd.glass ? 0.35 : 0.15,
      transparent: !!dd.glass,
      opacity: dd.glass ? 0.68 : 1,
    });
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(dd.width, dd.height, dd.thickness),
      leafMat
    );
    leaf.position.set(dd.width / 2, dd.height / 2, 0);
    pivot.add(leaf);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, dd.thickness + 0.1),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    handle.position.set(dd.width - 0.26, 1.05, 0);
    pivot.add(handle);

    scene.add(pivot);
    return {
      ...dd,
      pivot,
      currentAngle: 0,
      targetAngle: 0,
      isOpen: false,
    };
  });

  const lootDefs: Array<Omit<InteriorLootSpot, 'cooldown' | 'markerMesh'>> = [
    {
      id: 'loot_bodega_register',
      interiorId: 'bodega_lucho',
      kind: 'register',
      label: '[E] Robar Caja Registradora (+S/ 420)',
      x: 24,
      y: 0,
      z: -98.5,
      rewardCash: 420,
      wantedIncrease: 1,
    },
    {
      id: 'loot_refugio_stash',
      interiorId: 'refugio_smp',
      kind: 'stash',
      label: '[E] JATO SMP: Guardar partida, depositar efectivo y curar',
      x: 65,
      y: 0,
      z: -621,
      rewardCash: 0,
      wantedIncrease: 0,
    },
    {
      id: 'loot_banco_vault',
      interiorId: 'banco_centro',
      kind: 'vault',
      label: '[E] Asaltar Bóveda del Banco (+S/ 1,600)',
      x: 288.5,
      y: 0,
      z: -163,
      rewardCash: 1600,
      wantedIncrease: 3,
    },
  ];

  const interiorLootSpots: InteriorLootSpot[] = lootDefs.map((ld) => {
    const markerColor = ld.kind === 'stash' ? 0x38bdf8 : 0xfacc15;
    const markerMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: markerColor, side: THREE.DoubleSide })
    );
    markerMesh.rotation.x = -Math.PI / 2;
    markerMesh.position.set(ld.x, ld.y + 0.18, ld.z);
    scene.add(markerMesh);
    return {
      ...ld,
      cooldown: 0,
      markerMesh,
    };
  });

  // Taller Lima: punto de servicio mecánico visible en el mapa y en el mundo.
  const garageX = 130;
  const garageZ = -300;
  const garageY = groundHeightAt(garageX, garageZ);
  const garageFloor = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.18, 13),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 })
  );
  garageFloor.position.set(garageX, garageY + 0.08, garageZ);
  garageFloor.receiveShadow = true;
  scene.add(garageFloor);
  const garageFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.58, roughness: 0.38 });
  const garageRoof = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 11), garageFrameMat);
  garageRoof.position.set(garageX, garageY + 5.2, garageZ);
  garageRoof.castShadow = true;
  scene.add(garageRoof);
  for (const dx of [-7.2, 7.2]) {
    for (const dz of [-4.7, 4.7]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.1, 0.55), garageFrameMat);
      pillar.position.set(garageX + dx, garageY + 2.55, garageZ + dz);
      pillar.castShadow = true;
      scene.add(pillar);
    }
  }
  const garageSign = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 1.35, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.7, metalness: 0.3 })
  );
  garageSign.position.set(garageX, garageY + 6.2, garageZ - 5.55);
  scene.add(garageSign);
  const garageMarker = new THREE.Mesh(
    new THREE.RingGeometry(5.2, 6.3, 40),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  garageMarker.rotation.x = -Math.PI / 2;
  garageMarker.position.set(garageX, garageY + 0.22, garageZ);
  scene.add(garageMarker);
  const garageIcon = new THREE.Group();
  const iconMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const iconBarA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.32), iconMat);
  const iconBarB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.32), iconMat);
  iconBarA.position.set(garageX, garageY + 7.0, garageZ - 5.78);
  iconBarB.position.copy(iconBarA.position);
  garageIcon.add(iconBarA, iconBarB);
  scene.add(garageIcon);

  return {
    oceanMesh,
    oceanMat,
    oceanUniforms,
    skyMat,
    sunMesh,
    roadMaterials,
    lighthouseTop,
    cats,
    props,
    pickups,
    interiorZones,
    interiorDoors,
    interiorLootSpots,
    metroTrain,
    metroUndergroundTrain,
  };
}
, color: '#34d399' },
  { x: -115, z: 213, name: 'Casa Familiar · Miraflores', type: 'home', symbol: 'H', color: '#38bdf8' },
  { x: 130, z: 213, name: 'Casa Urbana · Lima Centro', type: 'home', symbol: 'H', color: '#38bdf8' },
];

export interface SpeedBumpDef {
  x: number;
  z: number;
  axis: 'x' | 'z';
}

export const SPEED_BUMPS: SpeedBumpDef[] = [
  { x: 130, z: -10, axis: 'z' },
  { x: -130, z: 25, axis: 'z' },
  { x: 260, z: -120, axis: 'z' },
  { x: -335, z: 100, axis: 'z' },
  { x: -130, z: -655, axis: 'z' },
  { x: 130, z: -780, axis: 'z' },
];

export const ROADWORK_ZONES: Array<{ x: number; z: number; radius: number; label: string }> = [
  { x: 130, z: 45, radius: 13, label: 'Desvío por Obras Línea 2' },
  { x: -130, z: -545, radius: 12, label: 'Obra Vial Av. Perú / Callao' },
];

export const RIMAC_BRIDGE_XS = [-130, 0, 130, 260];

export function isOnBridge(x: number, z: number): boolean {
  if (z < -416 || z > -344) return false;
  return RIMAC_BRIDGE_XS.some((bx) => Math.abs(x - bx) < 16);
}

export function waterSurfaceAt(x: number, z: number): number | null {
  if (x >= -432 && x <= -337) {
    const t = THREE.MathUtils.clamp((-x - 337) / 95, 0, 1);
    const halfWidth = THREE.MathUtils.lerp(29, 17, t);
    if (Math.abs(z + 380) <= halfWidth) return THREE.MathUtils.lerp(-0.1, -24.6, t);
  }
  if (x < -386) {
    return -24.6;
  }
  if (x >= -290 && x <= 405 && z >= -402 && z <= -358 && !isOnBridge(x, z)) {
    return -3.2;
  }
  return null;
}

/**
 * Continuous terrain + walkable transit infrastructure elevation:
 * - Metropolitano BRT Platforms (x in [-2.6, 2.6], z around -125 and 115):
 *   0.85 m boarding platform + 2.0 m stairs (0.17 m risers) at north/south ends.
 * - Metro Línea 2 Entrance Stairs (x in [141.5, 146.5], z in [-200, -190]):
 *   Walkable stepped descent down to -1.2 m concourse landing.
 * - Pacific Ocean seabed, Bajada Armendáriz ramp, Río Rímac channel, and Cerro stairs.
 */
export function groundHeightAt(x: number, z: number): number {
  // Muelles transitables e isla nueva: alturas coherentes con sus mallas visibles.
  if (x >= -428 && x <= -386 && z >= -225 && z <= -215) return -22.9;
  if (x >= -662 && x <= -638 && z >= -225 && z <= -215) return -22.9;
  const islandBeachR = Math.hypot((x + 760) / 100, (z + 220) / 66);
  if (islandBeachR <= 1) {
    const islandHillR = Math.hypot((x + 760) / 72, (z + 220) / 50);
    return islandHillR < 1 ? -22.9 + 4.2 * Math.sqrt(Math.max(0, 1 - islandHillR * islandHillR)) : -22.9;
  }
  if (x < -386) {
    const seaT = THREE.MathUtils.clamp((-386 - x) / 60, 0, 1);
    return -24 - seaT * 8;
  }
  if (x < -290) {
    if (x >= -338 && z >= 55 && z <= 225) {
      const t = THREE.MathUtils.clamp((z - 55) / (225 - 55), 0, 1);
      return -24 * t;
    }
    return -24;
  }
  if (x > 490) return hillHeightAt(x, z);
  if (x > 405) {
    const t = THREE.MathUtils.clamp((x - 405) / 85, 0, 1);
    return t * 14;
  }
  // La ciudad mantiene una cota peatonal continua; el cauce del Rímac es visual,
  // no un corte que haga caer al jugador o deje sectores sin piso.
  // Metropolitano Station Platforms (x in [-2.6, 2.6], z around -125 and 115)
  if (Math.abs(x) <= 2.6) {
    for (const sz of [-125, 115]) {
      const dz = Math.abs(z - sz);
      if (dz <= 15.0) return 0.85;
      if (dz <= 17.0) {
        const t = THREE.MathUtils.clamp((17.0 - dz) / 2.0, 0, 1);
        return t * 0.85;
      }
    }
  }



  return 0;
}

export function getDistrictName(x: number, z: number): string {
  if (Math.hypot((x + 760) / 100, (z + 220) / 66) <= 1) return 'Isla Costa Verde';
  if (x < -386) return 'Océano Pacífico · Costa Verde';
  const village = SIERRA_VILLAGES.find((v) => Math.hypot(v.x - x, v.z - z) < 60);
  if (village) return village.name;
  if (x > 520) return 'Sierra de Lima · Carretera de los Cerros';
  if (x > 405) return 'Cerro San Cristóbal / Laderas · Lima Norte-Este';
  if (x < -295) return 'Circuito de Playas · Costa Verde';
  if (z >= -404 && z <= -356) {
    return isOnBridge(x, z) ? 'Puente Evitamiento · Río Rímac' : 'Río Rímac · Ribera';
  }
  if (z < -404) {
    if (x < -140 && z < -695) return 'Nuevo Jorge Chávez · Callao';
    if (x < -140) return 'Puerto del Callao · Zona Logística';
    if (Math.abs(x - 65) < 55 && Math.abs(z + 530) < 55) {
      return 'Parque Mayta Cápac · S.M.P.';
    }
    if (z < -700 && x < 40) {
      return 'Plaza Norte / Panamericana Norte · Independencia';
    }
    if (z > -530) {
      return 'Av. Perú · San Martín de Porres';
    }
    return 'Av. Habich / José Granda · S.M.P.';
  }
  if (Math.abs(x) < 16 && z >= -240 && z <= 260) {
    return 'Vía Expresa · Corredor Metropolitano';
  }
  if (Math.abs(x - 65) < 55 && Math.abs(z) < 55) return 'Parque Kennedy · Miraflores';
  if (x < -130) return 'Malecón Cisneros · Miraflores';
  if (x > 215 && z >= -165 && z <= 170) return 'Gamarra / La Victoria · Metro L1';
  if (z < -110 && x > 100) return 'Cercado de Lima · Centro Histórico (Metro L2)';
  if (z < -75) return 'San Isidro Financiero · Javier Prado';
  if (z > 150) return 'Barranco Bohemio · Bajada de Baños';
  return 'Av. Larco · Miraflores';
}

export function getFactionControl(x: number, z: number): string {
  if (z < -404 && x < -140) return 'Mafias Portuarias y Carga · Callao';
  if (x > 215 && z >= -165 && z <= 170) return 'Redes de Cupos · Galerías Gamarra';
  if (x > 405 || z < -404) return 'Juntas Vecinales / Cobro de Rutas Norte';
  if (z < -75 && x <= 100) return 'Consorcio Financiero · Seguridad Privada';
  if (x < -130 || (Math.abs(x - 65) < 60 && z > -400)) return 'Serenazgo Miraflores · Vigilancia';
  return 'Control Mixto PNP / Transporte';
}

export interface WorldHandles {
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.MeshStandardMaterial;
  oceanUniforms: { uTime: { value: number } };
  skyMat: THREE.MeshBasicMaterial;
  sunMesh: THREE.Mesh;
  roadMaterials: THREE.MeshStandardMaterial[];
  lighthouseTop: THREE.Group;
  cats: THREE.Group[];
  props: DestructibleProp[];
  pickups: PickupEntity[];
  interiorZones: InteriorZoneDef[];
  interiorDoors: InteractiveDoorState[];
  interiorLootSpots: InteriorLootSpot[];
  metroTrain: THREE.Group;
  metroUndergroundTrain: THREE.Group;
  ferryBoat?: THREE.Group;
}

function createPalmTree(
  x: number,
  y: number,
  z: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const leanX = ((Math.abs(Math.sin(x * 0.13 + z * 0.07)) - 0.5) * 0.9);
  const leanZ = ((Math.abs(Math.cos(x * 0.09 - z * 0.11)) - 0.5) * 0.9);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, 3.2, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.85, 6.6, leanZ * 0.85),
    new THREE.Vector3(leanX, 9.5, leanZ),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.34, 10, false);
  // Subtle natural taper along height
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vy = tPos.getY(i);
    const taper = THREE.MathUtils.lerp(1.25, 0.68, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cx = THREE.MathUtils.lerp(0, leanX, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cz = THREE.MathUtils.lerp(0, leanZ, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    tPos.setX(i, cx + (tPos.getX(i) - cx) * taper);
    tPos.setZ(i, cz + (tPos.getZ(i) - cz) * taper);
  }
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  group.add(trunk);

  // Curved arched palm fronds
  const frondGeo = new THREE.CylinderGeometry(0.06, 0.55, 4.4, 8, 5);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = Math.max(0, fPos.getY(i) + 2.2); // 0..4.4
    const t = THREE.MathUtils.clamp(fy / 4.4, 0, 1);
    fPos.setZ(i, fPos.getZ(i) - Math.pow(t, 1.8) * 1.45);
    fPos.setX(i, fPos.getX(i) * (1.1 - t * 0.5));
  }
  fPos.needsUpdate = true;
  frondGeo.computeVertexNormals();
  frondGeo.computeBoundingSphere();

  for (let i = 0; i < 7; i++) {
    const frondPivot = new THREE.Group();
    frondPivot.position.set(leanX, 9.45, leanZ);
    frondPivot.rotation.y = (i * Math.PI * 2) / 7;
    const frond = new THREE.Mesh(frondGeo, leafMat);
    frond.position.y = 1.65;
    frond.rotation.x = 1.08;
    frond.castShadow = true;
    frondPivot.add(frond);
    group.add(frondPivot);
  }
  group.position.set(x, y, z);
  return group;
}

function createKennedyCat(x: number, z: number, colorHex: number): THREE.Group {
  const cat = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 5, 10), mat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.16;
  cat.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mat);
  head.position.set(0, 0.28, 0.23);
  cat.add(head);
  [-0.055, 0.055].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 6), mat);
    ear.position.set(ex, 0.39, 0.22);
    cat.add(ear);
  });
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.28, 4, 8), mat);
  tail.position.set(0, 0.28, -0.24);
  tail.rotation.x = -0.65;
  cat.add(tail);
  cat.position.set(x, 0.24, z);
  cat.rotation.y = Math.random() * Math.PI * 2;
  return cat;
}

function addCollider(x: number, y: number, z: number, w: number, h: number, d: number, tag: string) {
  WORLD_COLLIDERS.push({ x, y, z, w, h, d, tag });
}

export function buildLimaWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): WorldHandles {
  WORLD_COLLIDERS.length = 0;
  const roadMaterials: THREE.MeshStandardMaterial[] = [];

  // 1. Sky Dome & Sun
  const skyGeo = new THREE.SphereGeometry(1500, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.sky,
    color: 0xffffff,
    side: THREE.BackSide,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'sky';
  scene.add(sky);
  buildHills(scene, textures.grass, groundHeightAt);
  buildSierra(scene, addCollider);
  buildRiverSource(scene, textures.ocean, groundHeightAt);

  const sunGeo = new THREE.PlaneGeometry(340, 340);
  const sunMat = new THREE.MeshBasicMaterial({
    map: textures.sunDisc,
    transparent: true,
    fog: false,
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(-920, 175, -180);
  sunMesh.rotation.y = Math.PI / 2;
  scene.add(sunMesh);

  // Shared PBR Concrete & Cerro Materials with World-Aligned Box UVs + Normal/Roughness maps
  const concreteRoofMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
    metalness: 0.05,
  });

  const groundPlateauGeo1 = new THREE.BoxGeometry(720, 26, 825);
  applyWorldBoxUVs(groundPlateauGeo1, 720, 26, 825, 22, 22);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.9,
    metalness: 0.04,
  });
  const southPlateau = new THREE.Mesh(groundPlateauGeo1, groundMat);
  southPlateau.position.set(60, -13, 66.5);
  southPlateau.receiveShadow = true;
  scene.add(southPlateau);

  const groundPlateauGeo2 = new THREE.BoxGeometry(720, 26, 520);
  applyWorldBoxUVs(groundPlateauGeo2, 720, 26, 520, 22, 22);
  const smpPlateau = new THREE.Mesh(groundPlateauGeo2, groundMat);
  smpPlateau.position.set(60, -13, -674);
  smpPlateau.receiveShadow = true;
  scene.add(smpPlateau);

  // Río Rímac riverbed & sloped concrete banks
  const riverBedGeo = new THREE.BoxGeometry(715, 6, 76);
  applyWorldBoxUVs(riverBedGeo, 715, 6, 76, 16, 16);
  const riverBed = new THREE.Mesh(
    riverBedGeo,
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      map: textures.concrete,
      normalMap: textures.concreteNormal,
      roughness: 0.92,
    })
  );
  riverBed.position.set(58, -10.2, -380);
  riverBed.receiveShadow = true;
  scene.add(riverBed);

  const bankMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughnessMap: textures.concreteRoughness,
    roughness: 0.88,
  });
  // Orillas en rampa que bajan al cauce, interrumpidas en cada puente para no tapar la pista
  const bankEnds = [-297, ...RIMAC_BRIDGE_XS.flatMap((bx) => [bx - 15, bx + 15]), 413];
  for (let i = 0; i < bankEnds.length; i += 2) {
    const from = bankEnds[i];
    const width = bankEnds[i + 1] - from;
    [[-414, -400], [-346, -360]].forEach(([top, bottom]) => {
      const run = bottom - top;
      const len = Math.hypot(run, 7.2);
      const geo = new THREE.BoxGeometry(width, 0.4, len);
      applyWorldBoxUVs(geo, width, 0.4, len, 14, 14);
      const bank = new THREE.Mesh(geo, bankMat);
      bank.position.set(from + width / 2, -3.8, (top + bottom) / 2);
      bank.rotation.x = Math.sign(run) * Math.atan2(7.2, Math.abs(run));
      bank.receiveShadow = true;
      scene.add(bank);
    });
  }

  // 2b. Zona 4: Cerro Hillside Terraces & Climbable Concrete Stairs (x > 405, smoothed vertex normals)
  const cerroHillGeo = new THREE.PlaneGeometry(85, 1380, 14, 68);
  cerroHillGeo.rotateX(-Math.PI / 2);
  const cPos = cerroHillGeo.attributes.position;
  const cUv = cerroHillGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    const lx = cPos.getX(i); // -55..+55 -> world x = 405..515
    const lz = cPos.getZ(i);
    const wx = 447.5 + lx;
    const t = THREE.MathUtils.clamp((wx - 405) / 85, 0, 1);
    const ridge = (Math.sin(lz * 0.018) * 1.15 + Math.cos(lz * 0.043 + wx * 0.08) * 0.45) * Math.sin(t * Math.PI) * 0.15;
    cPos.setY(i, t * 14 + ridge);
    cUv.setXY(i, wx / 18, lz / 18);
  }
  cerroHillGeo.computeVertexNormals();
  const cerroHill = new THREE.Mesh(
    cerroHillGeo,
    new THREE.MeshStandardMaterial({
      map: textures.cerroSoil,
      normalMap: textures.cerroSoilNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  cerroHill.position.set(447.5, 0, -220);
  cerroHill.receiveShadow = true;
  scene.add(cerroHill);

  const stairMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.84,
  });
  [-590, -70, 55, 200].forEach((sz) => {
    for (let s = 0; s < 16; s++) {
      const sx = 407 + s * 5.2;
      const sy = groundHeightAt(sx, sz);
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.0, 11), stairMat);
      step.position.set(sx, sy - 0.35, sz);
      step.receiveShadow = true;
      scene.add(step);
    }
  });

  // 3. Costa Verde Cliffs (Subdivided organic coastal slope with smooth vertex normals)
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0xb8a38a,
    map: textures.cerroSoil,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.94,
  });
  const cliffGreenMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.9,
  });

  const cliffSegments: Array<[number, number]> = [
    [-440, 990],
    [360, 270],
  ];
  cliffSegments.forEach(([cz, len]) => {
    const cliffGeo = new THREE.PlaneGeometry(52, len, 10, Math.max(12, Math.round(len / 24)));
    cliffGeo.rotateX(-Math.PI / 2);
    const clPos = cliffGeo.attributes.position;
    const clUv = cliffGeo.attributes.uv;
    for (let i = 0; i < clPos.count; i++) {
      const lx = clPos.getX(i); // -26..+26 -> world x = -332..-280
      const lz = clPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 26) / 52, 0, 1);
      const smoothSlope = t * t * (3 - 2 * t);
      const strata = Math.sin(lz * 0.045 + t * 5.0) * 0.65 * Math.sin(t * Math.PI);
      // PlaneGeometry starts in XY. After rotateX(-PI/2), its local Y
      // becomes world Z and local Z becomes world Y. Set local Y to form
      // the cross-section slope in world height without distorting the cliff length.
      clPos.setY(i, 24 - smoothSlope * 24 - strata);
      clUv.setXY(i, (lx + 26) / 14, (lz + cz) / 14);
    }
    cliffGeo.computeVertexNormals();
    const cliff = new THREE.Mesh(cliffGeo, cliffMat);
    cliff.position.set(-306, 0, cz);
    cliff.receiveShadow = true;
    scene.add(cliff);

    const gGeo = new THREE.PlaneGeometry(24, len, 6, Math.max(10, Math.round(len / 28)));
    gGeo.rotateX(-Math.PI / 2);
    const gPos = gGeo.attributes.position;
    const gUv = gGeo.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      const lx = gPos.getX(i);
      const lz = gPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 12) / 24, 0, 1);
      // Match the cliff slope: local Y maps to world height after rotation.
      gPos.setY(i, 12 - t * 12.1 - Math.sin(lz * 0.05) * 0.35);
      gUv.setXY(i, (lx + 12) / 12, (lz + cz) / 12);
    }
    gGeo.computeVertexNormals();
    const green = new THREE.Mesh(gGeo, cliffGreenMat);
    green.position.set(-296, 0.15, cz);
    scene.add(green);
  });

  // 4. Drivable Bajada Armendáriz Ramp (y=0 at z=55 down to y=-24 at z=225)
  const rampLen = Math.hypot(170, 24);
  const rampAngle = Math.atan2(24, 170);
  const rampTex = textures.road.clone();
  rampTex.needsUpdate = true;
  rampTex.repeat.set(1, 6);
  const rampNorm = textures.roadNormal.clone();
  rampNorm.needsUpdate = true;
  rampNorm.repeat.set(1, 6);
  const rampMat = new THREE.MeshStandardMaterial({
    map: rampTex,
    normalMap: rampNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.48,
    metalness: 0.22,
  });
  roadMaterials.push(rampMat);
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(48, 2, rampLen), rampMat);
  rampMesh.position.set(-314, -13, 140);
  rampMesh.rotation.x = rampAngle;
  rampMesh.receiveShadow = true;
  scene.add(rampMesh);

  // Realistic amber highway delineator bollards (no retro neon pink)
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.2,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
  });
  for (let z = 65; z <= 215; z += 30) {
    const y = groundHeightAt(-314, z);
    [-335, -293].forEach((bx) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.05, 8), bollardMat);
      bollard.position.set(bx, y + 0.52, z);
      scene.add(bollard);
      addCollider(bx, y, z, 0.45, 1.1, 0.45, 'bollard');
    });
  }

  // 5. Costa Verde Beach, Seabed Slope & Pacific Ocean + Río Rímac Water
  const beachMat = new THREE.MeshStandardMaterial({
    color: 0xc2a878,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.92,
  });
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(86, 1520), beachMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-343, -24, -220);
  beach.receiveShadow = true;
  scene.add(beach);

  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(72, 1520), beachMat);
  seabed.rotation.x = -Math.PI / 2;
  seabed.rotation.y = 0.13;
  seabed.position.set(-420, -28.4, -220);
  scene.add(seabed);

  const oceanUniforms = { uTime: { value: 0 } };
  const oceanGeo = new THREE.PlaneGeometry(860, 1750, 32, 52);
  const oceanMat = new THREE.MeshStandardMaterial({
    map: textures.ocean,
    roughness: 0.18,
    metalness: 0.65,
    emissive: 0x075985,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  if (!isSoftwareGl) {
    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = oceanUniforms.uTime;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.z += sin(transformed.x * 0.04 + uTime * 1.8) * 0.45 + cos(transformed.y * 0.05 + uTime * 1.3) * 0.35;`
        );
    };
  }
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-816, -24.6, -220);
  scene.add(oceanMesh);

  const rimacWater = new THREE.Mesh(new THREE.PlaneGeometry(700, 52), oceanMat);
  rimacWater.rotation.x = -Math.PI / 2;
  rimacWater.position.set(58, -3.2, -380);
  scene.add(rimacWater);

  // 6. Circuito de Playas Highway (y = -23.85)
  const costaTex = textures.road.clone();
  costaTex.needsUpdate = true;
  costaTex.repeat.set(1, 42);
  const costaRough = textures.roadRoughness.clone();
  costaRough.needsUpdate = true;
  costaRough.repeat.set(1, 42);
  const costaNorm = textures.roadNormal.clone();
  costaNorm.needsUpdate = true;
  costaNorm.repeat.set(1, 42);
  const costaRoadMat = new THREE.MeshStandardMaterial({
    map: costaTex,
    normalMap: costaNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: costaRough,
    roughness: 0.55,
    metalness: 0.25,
  });
  roadMaterials.push(costaRoadMat);
  const costaRoad = new THREE.Mesh(new THREE.PlaneGeometry(30, 1380), costaRoadMat);
  costaRoad.rotation.x = -Math.PI / 2;
  costaRoad.position.set(-335, -23.85, -220);
  costaRoad.receiveShadow = true;
  scene.add(costaRoad);

  // Marcas viales y defensas continuas del Circuito de Playas para definir carriles.
  const costaMarkMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const costaCenterMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const costaBarrierMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.62, metalness: 0.58 });
  for (let z = -890; z <= 430; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 7.5), costaCenterMat);
    dash.position.set(-335, -23.76, z);
    scene.add(dash);
  }
  for (const x of [-348.5, -321.5]) {
    const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 1360), costaMarkMat);
    edgeLine.position.set(x, -23.76, -220);
    scene.add(edgeLine);
    for (let z = -890; z <= 430; z += 24) {
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.72, 18),
        costaBarrierMat
      );
      barrier.position.set(x, -23.32, z);
      barrier.castShadow = true;
      scene.add(barrier);
    }
  }

  // 7. Upper Lima & San Martín de Porres Avenue Grid
  const roadXCoords = [-265, -130, 0, 130, 260, 390];
  const roadZCoords = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];

  const vRoadTex = textures.road.clone();
  vRoadTex.needsUpdate = true;
  vRoadTex.repeat.set(1, 38);
  const vRoadRough = textures.roadRoughness.clone();
  vRoadRough.needsUpdate = true;
  vRoadRough.repeat.set(1, 38);
  const vRoadNorm = textures.roadNormal.clone();
  vRoadNorm.needsUpdate = true;
  vRoadNorm.repeat.set(1, 38);
  const vRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  roadMaterials.push(vRoadMat);

  roadXCoords.forEach((rx) => {
    const isBridgeAxis = RIMAC_BRIDGE_XS.includes(rx);
    if (isBridgeAxis) {
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 1320), vRoadMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(rx, 0.05, -240);
      rMesh.receiveShadow = true;
      scene.add(rMesh);

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(30, 1.4, 72),
        concreteRoofMat
      );
      deck.position.set(rx, -0.7, -380);
      deck.castShadow = true;
      deck.receiveShadow = true;
      scene.add(deck);

      [-14, 14].forEach((side) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 1.15, 62),
          new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.4 })
        );
        rail.position.set(rx + side, 0.58, -380);
        scene.add(rail);
        addCollider(rx + side, 0, -380, 0.7, 1.2, 62, 'bridge_rail');
      });
    } else {
      const southPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), vRoadMat);
      southPart.rotation.x = -Math.PI / 2;
      southPart.position.set(rx, 0.05, 34);
      southPart.receiveShadow = true;
      scene.add(southPart);

      const northPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 480), vRoadMat);
      northPart.rotation.x = -Math.PI / 2;
      northPart.position.set(rx, 0.05, -654);
      northPart.receiveShadow = true;
      scene.add(northPart);
    }
  });

  const hRoadTex = textures.road.clone();
  hRoadTex.needsUpdate = true;
  hRoadTex.repeat.set(1, 24);
  const hRoadMat = new THREE.MeshStandardMaterial({
    map: hRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  roadMaterials.push(hRoadMat);

  roadZCoords.forEach((rz) => {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), hRoadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.rotation.z = Math.PI / 2;
    rMesh.position.set(80, 0.08, rz);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  });

  // 7a. Diagonal avenues are real road surfaces, built segment-by-segment
  // from the same centerlines rendered on the pause map.
  const diagonalRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: vRoadRough,
    roughness: 0.78,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const diagonalSidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.92,
  });
  roadMaterials.push(diagonalRoadMat);
  DIAGONAL_AVENUES.forEach((avenue) => {
    for (let i = 0; i < avenue.length - 1; i++) {
      const [ax, az] = avenue[i];
      const [bx, bz] = avenue[i + 1];
      // Keep the new connectors on the flat urban basin; the coastal cliff,
      // river channel and Sierra retain their own terrain/road systems.
      if (ax < -285 || bx < -285 || ax > 405 || bx > 405) continue;
      if (az < -855 || bz < -855 || az > 325 || bz > 325) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      if (length < 18) continue;
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      if (mz >= -414 && mz <= -346) continue;
      const elevation = groundHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(30, 0.12, length + 3), diagonalSidewalkMat);
      shoulder.position.set(mx, elevation + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(22, 0.13, length), diagonalRoadMat);
      road.position.set(mx, elevation + 0.105, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
    }
  });

  // 7b. Carreteras de conexión a los tres pueblos serranos.
  const villageRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex, normalMap: vRoadNorm, normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: vRoadRough, roughness: 0.78, metalness: 0.03,
  });
  const villageEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  roadMaterials.push(villageRoadMat);
  HILL_VILLAGE_LINKS.forEach((villageLink) => {
    const points = villageLink.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
      const y = hillHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, length + 0.5), diagonalSidewalkMat);
      shoulder.position.set(mx, y + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, length), villageRoadMat);
      road.position.set(mx, y + 0.12, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, length), villageEdgeMat);
        edge.position.set(mx + Math.cos(angle) * side * 6.5, y + 0.22, mz - Math.sin(angle) * side * 6.5);
        edge.rotation.y = angle;
        scene.add(edge);
      }
    }
  });

  // 7c. Rompe-muelles (Speed bumps) across Lima & SMP streets
  const bumpMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65 });
  SPEED_BUMPS.forEach((sb) => {
    const by = groundHeightAt(sb.x, sb.z);
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 24, 8), bumpMat);
    bump.rotation.z = Math.PI / 2;
    bump.position.set(sb.x, by + 0.08, sb.z);
    scene.add(bump);
  });

  // 7c. Dynamic Cover Walls (1.32 m metric brick walls with world-aligned UVs & normal map)
  const coverBrickMat = new THREE.MeshStandardMaterial({
    map: textures.cerroBrick,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.86,
  });
  const coverCapMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.72,
  });
  COVER_WALLS.forEach((cw) => {
    const geo = new THREE.BoxGeometry(cw.w, cw.h, cw.d);
    applyWorldBoxUVs(geo, cw.w, cw.h, cw.d, 3.2, 2.2);
    const wall = new THREE.Mesh(geo, [
      coverBrickMat,
      coverBrickMat,
      coverCapMat,
      coverCapMat,
      coverBrickMat,
      coverBrickMat,
    ]);
    wall.position.set(cw.x, cw.y + cw.h / 2, cw.z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(cw.w + 0.12, 0.12, cw.d + 0.12), coverCapMat);
    cap.position.set(cw.x, cw.y + cw.h + 0.06, cw.z);
    scene.add(cap);
  });

  // 8. Streetlamps (metric 6.2 m poles with sidewalk colliders)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd });
  for (let z = -820; z <= 300; z += 130) {
    if (z > -415 && z < -345) continue;
    [-145, -15, 115, 245].forEach((x) => {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 6.2, 8), poleMat);
      pole.position.y = 3.1;
      pole.castShadow = true;
      lamp.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), poleMat);
      arm.position.set(0.95, 6.1, 0);
      lamp.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.34), bulbMat);
      bulb.position.set(1.65, 5.98, 0);
      lamp.add(bulb);

      lamp.position.set(x, 0, z);
      scene.add(lamp);
      addCollider(x, 0, z, 0.55, 6.2, 0.55, 'streetlamp');
    });
  }

  // 9. Parque Kennedy (Miraflores)
  const parkGeo = new THREE.BoxGeometry(74, 0.08, 74);
  applyWorldBoxUVs(parkGeo, 74, 0.08, 74, 8, 8);
  const park = new THREE.Mesh(
    parkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  park.position.set(65, 0.04, 0);
  park.receiveShadow = true;
  scene.add(park);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.78,
  });
  const pathCross1 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.08, 8), stoneMat);
  pathCross1.position.set(65, 0.05, 0);
  scene.add(pathCross1);
  const pathCross2 = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 74), stoneMat);
  pathCross2.position.set(65, 0.05, 0);
  scene.add(pathCross2);

  const fountainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 7.4, 1.1, 24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, normalMap: textures.concreteNormal, roughness: 0.48 })
  );
  fountainBase.position.set(65, 0.65, 0);
  fountainBase.castShadow = true;
  scene.add(fountainBase);
  addCollider(65, 0, 0, 14.2, 2.5, 14.2, 'fountain_kennedy');

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(6.1, 6.1, 1.18, 24),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    })
  );
  fountainWater.position.set(65, 0.7, 0);
  scene.add(fountainWater);

  const fountainTier = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.7, 2.6, 16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 })
  );
  fountainTier.position.set(65, 1.85, 0);
  scene.add(fountainTier);

  const catColors = [0xf97316, 0x334155, 0xf8fafc, 0x78350f, 0x94a3b8];
  const cats: THREE.Group[] = [];
  [
    [52, 14],
    [76, -15],
    [56, -18],
    [78, 12],
    [62, 22],
  ].forEach(([cx, cz], idx) => {
    const cat = createKennedyCat(cx, cz, catColors[idx % catColors.length]);
    scene.add(cat);
    cats.push(cat);
  });

  // 9b. San Martín de Porres Landmarks: Parque Zonal Mayta Cápac + Losa Deportiva + Óvalo Habich
  const smpParkGeo = new THREE.BoxGeometry(82, 0.08, 82);
  applyWorldBoxUVs(smpParkGeo, 82, 0.08, 82, 8, 8);
  const smpPark = new THREE.Mesh(
    smpParkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  smpPark.position.set(65, 0.04, -530);
  smpPark.receiveShadow = true;
  scene.add(smpPark);

  const losaCourt = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.08, 22),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, normalMap: textures.concreteNormal, roughness: 0.65 })
  );
  losaCourt.position.set(65, 0.05, -530);
  losaCourt.receiveShadow = true;
  scene.add(losaCourt);

  const losaLines = new THREE.Mesh(
    new THREE.BoxGeometry(31, 0.09, 0.45),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  losaLines.position.set(65, 0.055, -530);
  scene.add(losaLines);

  // Óvalo Habich Roundabout & Monument (x = 0, z = -595)
  const ovaloBase = new THREE.Mesh(
    new THREE.CylinderGeometry(10.5, 11.4, 0.85, 24),
    stoneMat
  );
  ovaloBase.position.set(0, 0.42, -595);
  scene.add(ovaloBase);
  addCollider(0, 0, -595, 21.0, 14.0, 21.0, 'ovalo_habich');

  const ovaloPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 2.0, 11.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.55 })
  );
  ovaloPillar.position.set(0, 6.2, -595);
  ovaloPillar.castShadow = true;
  scene.add(ovaloPillar);

  const ovaloRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.35, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.6 })
  );
  ovaloRing.position.set(0, 12.6, -595);
  scene.add(ovaloRing);

  // 10. Faro de Miraflores
  const lighthouseGroup = new THREE.Group();
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.4, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, normalMap: textures.concreteNormal, roughness: 0.45 })
  );
  lhBase.position.y = 12;
  lhBase.castShadow = true;
  lighthouseGroup.add(lhBase);

  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(3.55, 3.9, 7, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 })
  );
  lhStripe.position.y = 12;
  lighthouseGroup.add(lhStripe);

  const lighthouseTop = new THREE.Group();
  lighthouseTop.position.y = 25.8;
  const lhBulb = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 3.6, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lighthouseTop.add(lhBulb);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(new THREE.ConeGeometry(16, 95, 16, 1, true), beamMat);
  beamCone.rotation.z = Math.PI / 2;
  beamCone.position.x = -48;
  lighthouseTop.add(beamCone);

  lighthouseGroup.add(lighthouseTop);
  lighthouseGroup.position.set(-285, 0, -25);
  scene.add(lighthouseGroup);
  addCollider(-285, 0, -25, 8.6, 26, 8.6, 'faro_miraflores');

  // 11. Buildings (2026 Modern + Colonial + Gamarra + Callao Port/Airport + Cerro Brick + SMP)
  // Per-face world-metric UVs + dedicated roof concrete material (zero UV stretching on rooftops)
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.4 });
  const parapetMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    color: 0x475569,
    roughness: 0.84,
    metalness: 0.1,
  });
  LIMA_BUILDINGS.forEach((b) => {
    const baseY = b.baseY ?? 0;
    const facadeW = b.style === 'modern' ? b.w * 0.9 : b.w;
    const facadeD = b.style === 'modern' ? b.d * 0.9 : b.d;
    const geo = new THREE.BoxGeometry(facadeW, b.h, facadeD);
    let wallMat: THREE.MeshStandardMaterial;

    if (b.style === 'colonial') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.colonialBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.78,
        metalness: 0.04,
      });
    } else if (b.style === 'cerro') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 7.5, 7.5);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.cerroBrick,
        normalMap: textures.brickNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.88,
        metalness: 0.04,
      });
    } else if (b.style === 'smp') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 16);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.smpBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.74,
        metalness: 0.08,
      });
    } else if (b.style === 'gamarra') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.gamarraBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.68,
        metalness: 0.14,
      });
    } else if (b.style === 'port' || b.style === 'airport') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 14);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.portContainer,
        normalMap: textures.concreteNormal,
        color: b.style === 'airport' ? 0xdbeafe : 0xffffff,
        roughness: b.style === 'airport' ? 0.34 : 0.64,
        metalness: b.style === 'airport' ? 0.42 : 0.28,
      });
    } else {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 22, 32);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.modernBuilding,
        roughness: 0.24,
        metalness: 0.56,
      });
    }

    const mesh = new THREE.Mesh(geo, [
      wallMat,
      wallMat,
      concreteRoofMat,
      concreteRoofMat,
      wallMat,
      wallMat,
    ]);
    mesh.position.set(b.x, baseY + b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    if (b.style !== 'cerro') {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(facadeW + 0.12, 0.55, facadeD + 0.12), parapetMat);
      parapet.position.set(b.x, baseY + b.h - 0.28, b.z);
      scene.add(parapet);
    }

    if (b.style === 'cerro' || b.style === 'smp') {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 1.85, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
      );
      tank.position.set(b.x + 3, baseY + b.h + 0.92, b.z - 2);
      scene.add(tank);
    }

    if (b.style === 'colonial') {
      const balc = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 3.2, 3.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x3e1f0d, roughness: 0.72 })
      );
      balc.position.set(b.x, baseY + b.h * 0.56, b.z + b.d / 2 + 1.0);
      balc.castShadow = true;
      scene.add(balc);
    } else if (b.style === 'modern') {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.26, 2.8, b.d * 0.22), hvacMat);
      hvac.position.set(b.x - b.w * 0.18, baseY + b.h + 1.4, b.z + b.d * 0.14);
      scene.add(hvac);

      if (b.h >= 100) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 14, 6), hvacMat);
        spire.position.set(b.x + b.w * 0.2, baseY + b.h + 7, b.z - b.d * 0.18);
        scene.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.5, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        beacon.position.set(b.x + b.w * 0.2, baseY + b.h + 14.2, b.z - b.d * 0.18);
        scene.add(beacon);
      }
    }
  });

  // 11b. Lima 2026 Mass Transit & Urban Infrastructure (100% Metric & Collision-Audited)
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
  });
  const metro1GreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.35 });
  const metropolitanoBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.28 });

  // Segregated BRT Barriers split cleanly around cross avenues (Z = -195, -65, 65, 195)
  const brtBarrierSpans: Array<[number, number]> = [
    [-255, -212],
    [-178, -82],
    [-48, 48],
    [82, 178],
    [212, 265],
  ];
  brtBarrierSpans.forEach(([zStart, zEnd]) => {
    const len = zEnd - zStart;
    const cz = (zStart + zEnd) * 0.5;
    [-7.4, 7.4].forEach((offsetX) => {
      const bGeo = new THREE.BoxGeometry(0.45, 0.72, len);
      applyWorldBoxUVs(bGeo, 0.45, 0.72, len, 4, 1);
      const segBarrier = new THREE.Mesh(bGeo, concreteMat);
      segBarrier.position.set(offsetX, 0.36, cz);
      segBarrier.castShadow = true;
      segBarrier.receiveShadow = true;
      scene.add(segBarrier);
      addCollider(offsetX, 0, cz, 0.5, 0.75, len, 'brt_barrier');
    });
  });

  // Estaciones del Metropolitano (Andén 0.85 m, Techo libre a 4.25 m = 3.40 m libres sobre el andén, Escaleras 0.17 m x 0.40 m)
  [-125, 115].forEach((sz) => {
    const platGeo = new THREE.BoxGeometry(5.2, 0.85, 30);
    applyWorldBoxUVs(platGeo, 5.2, 0.85, 30, 5, 1.5);
    const plat = new THREE.Mesh(platGeo, concreteMat);
    plat.position.set(0, 0.425, sz);
    plat.receiveShadow = true;
    scene.add(plat);

    // 5-step walkable entry stairs at North & South ends (17 cm riser, 40 cm tread)
    [-1, 1].forEach((endDir) => {
      for (let s = 0; s < 5; s++) {
        const stepH = (5 - s) * 0.17;
        const stepZ = sz + endDir * (15.2 + s * 0.40);
        const step = new THREE.Mesh(new THREE.BoxGeometry(5.2, stepH, 0.42), concreteMat);
        step.position.set(0, stepH * 0.5, stepZ);
        step.receiveShadow = true;
        scene.add(step);
      }
    });

    // Clear canopy at y = 4.45 m (underside 4.25 m -> 3.40 m / 340 cm headroom above 0.85 m platform!)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.4, 34), metropolitanoBlueMat);
    canopy.position.set(0, 4.45, sz);
    canopy.castShadow = true;
    scene.add(canopy);

    const yellowStripe = new THREE.Mesh(
      new THREE.BoxGeometry(6.75, 0.22, 34.2),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    yellowStripe.position.set(0, 4.22, sz);
    scene.add(yellowStripe);

    // Central structural columns & turnstile pillars (with colliders)
    [-12, 0, 12].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 3.6, 10), poleMat);
      post.position.set(0, 0.85 + 1.8, sz + pz);
      post.castShadow = true;
      scene.add(post);
      addCollider(0, 0.85, sz + pz, 0.45, 3.6, 0.45, 'metropolitano_post');
    });

    // Boarding safety side rails at north/south halves (leaving center boarding bays open)
    [-2.45, 2.45].forEach((rx) => {
      [-9, 9].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 8.0), poleMat);
        rail.position.set(rx, 0.85 + 0.525, sz + rz);
        scene.add(rail);
        addCollider(rx, 0.85, sz + rz, 0.24, 1.1, 8.0, 'metropolitano_rail');
      });
    });
  });

  // B) Metro elevado Línea 1: viaducto longitudinal (x = 260, z: -480..280)
  const viaductGeo = new THREE.BoxGeometry(8.5, 1.8, 760);
  applyWorldBoxUVs(viaductGeo, 8.5, 1.8, 760, 12, 4);
  const viaductDeck = new THREE.Mesh(viaductGeo, concreteMat);
  viaductDeck.position.set(260, 14.2, -100);
  viaductDeck.castShadow = true;
  scene.add(viaductDeck);

  [-1, 1].forEach((side) => {
    const viaductRail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 760), metro1GreenMat);
    viaductRail.position.set(260 + side * 4.55, 15.2, -100);
    scene.add(viaductRail);
  });

  for (let vz = -460; vz <= 260; vz += 45) {
    if (vz > -410 && vz < -350) continue;
    const pGeo = new THREE.BoxGeometry(2.4, 14.2, 2.8);
    applyWorldBoxUVs(pGeo, 2.4, 14.2, 2.8, 3, 4);
    const pier = new THREE.Mesh(pGeo, concreteMat);
    pier.position.set(260, 7.1, vz);
    pier.castShadow = true;
    scene.add(pier);
    addCollider(260, 0, vz, 2.5, 14.2, 2.9, 'metro_l1_pier');
  }

  // C) Tren urbano elevado y visible: corredor despejado, sin túnel ni rampas subterráneas.
  const metroSignMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.38, metalness: 0.35 });
  const metroGlassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.48 });
  const metroYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.3 });
  const railDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.8, 760), concreteMat);
  railDeck.position.set(260, 15.5, -100);
  railDeck.receiveShadow = true;
  railDeck.castShadow = true;
  scene.add(railDeck);
  [-1.35, 1.35].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(260 + offset, 16.0, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(260, 15.93, z);
    scene.add(sleeper);
  }
  // Pórticos laterales: dejan libre el gálibo de la calzada y no añaden colisionadores.
  for (let x = 155; x <= 370; x += 43) {
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 0.9), concreteMat);
      pier.position.set(x, 3.15, -320 + side * 5.4);
      pier.castShadow = true;
      scene.add(pier);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.7, 0.9), concreteMat);
    crossBeam.position.set(x, 6.1, -320);
    scene.add(crossBeam);
  }
  // Estaciones de superficie compactas en los extremos del viaducto.
  [-430, 230].forEach((sz, idx) => {
    const platform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 8), concreteMat);
    platform.position.set(260, 0.14, sz);
    platform.receiveShadow = true;
    scene.add(platform);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(13, 0.32, 7), metroSignMat);
    canopy.position.set(260, 4.0, sz);
    scene.add(canopy);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 0.16), metroYellowMat);
    sign.position.set(260, 4.75, sz + 3.65);
    scene.add(sign);
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), metroSignMat);
    label.position.set(260 + (idx ? 6 : -6), 0.9, sz + 5.2);
    scene.add(label);
  });
  // Andén central de intercambio para facilitar el acceso a ambas líneas.
  const transferPlatform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 10), concreteMat);
  transferPlatform.position.set(260, 0.14, -320);
  scene.add(transferPlatform);
  // Acceso central abierto: dos pilares y dintel, sin una pared sólida delante del jugador.
  const undergroundPillarGeometry = new THREE.BoxGeometry(1.1, 6.2, 1.1);
  [-5.4, 5.4].forEach((offset) => {
    const pillar = new THREE.Mesh(undergroundPillarGeometry, metroSignMat);
    pillar.position.set(130 + offset, 3.1, -320);
    pillar.castShadow = true;
    scene.add(pillar);
  });
  const undergroundHeader = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
  undergroundHeader.position.set(130, 6.0, -320);
  undergroundHeader.castShadow = true;
  scene.add(undergroundHeader);
  const undergroundBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.32, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x5eead4 })
  );
  undergroundBeacon.position.set(130, 4.85, -319.35);
  scene.add(undergroundBeacon);
  // La interacción E activa el viaje; el marco permanece abierto y no bloquea el acceso.

  // Tren articulado: circula por encima del tráfico, sin atravesar edificios ni vehículos.
  const metroTrain = new THREE.Group();
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.42, roughness: 0.32 });
  const trainStripeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.35, roughness: 0.3 });
  const trainBody = new THREE.Mesh(new THREE.BoxGeometry(21, 3.0, 3.65), trainBodyMat);
  trainBody.position.y = 1.65;
  trainBody.castShadow = true;
  metroTrain.add(trainBody);
  const trainStripe = new THREE.Mesh(new THREE.BoxGeometry(21.1, 0.52, 3.72), trainStripeMat);
  trainStripe.position.y = 1.05;
  metroTrain.add(trainStripe);
  for (const side of [-1, 1]) {
    for (let wx = -8; wx <= 8; wx += 4) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.05, 0.08), metroGlassMat);
      window.position.set(wx, 2.12, side * 1.86);
      metroTrain.add(window);
    }
    for (const dx of [-3.5, 3.5]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.15, 0.1), trainBodyMat);
      door.position.set(dx, 1.55, side * 1.88);
      metroTrain.add(door);
    }
  }
  const trainFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 3.5), trainStripeMat);
  trainFront.position.set(10.55, 1.6, 0);
  metroTrain.add(trainFront);
  for (const z of [-1.05, 1.05]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    light.position.set(10.68, 1.15, z);
    metroTrain.add(light);
  }
  for (const x of [-7, 7]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 2.8), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.55 }));
    bogie.position.set(x, 0.22, 0);
    metroTrain.add(bogie);
  }
  metroTrain.position.set(260, 8.0, -320);
  metroTrain.rotation.y = Math.PI / 2;
  metroTrain.name = 'tren-urbano-elevado';
  scene.add(metroTrain);

  // E) Línea 2 subterránea: túnel, vía, estaciones y tren autónomo.
  const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x202a36, roughness: 0.96, side: THREE.BackSide });
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 760, 20, 1, true), tunnelMat);
  tunnel.rotation.x = Math.PI / 2;
  tunnel.position.set(130, -7.2, -100);
  scene.add(tunnel);
  const undergroundBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.8, 760), concreteMat);
  undergroundBed.position.set(130, -12.1, -100);
  scene.add(undergroundBed);
  [-1.25, 1.25].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(130 + offset, -11.6, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(130, -11.72, z);
    scene.add(sleeper);
  }
  // Bocas de estación y escaleras de acceso desde la superficie.
  [-460, 260].forEach((sz) => {
    // Portales abiertos para que las entradas de estación se lean como accesos y no como muros.
    [-5.4, 5.4].forEach((offset) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7, 1.1), metroSignMat);
      post.position.set(130 + offset, 3.5, sz);
      post.castShadow = true;
      scene.add(post);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
    lintel.position.set(130, 6.7, sz);
    scene.add(lintel);
    const stair = new THREE.Mesh(new THREE.BoxGeometry(5, 0.22, 18), concreteMat);
    stair.position.set(130, -2.0, sz + (sz < 0 ? 10 : -10));
    stair.rotation.x = sz < 0 ? -0.42 : 0.42;
    scene.add(stair);
  });
  const metroUndergroundTrain = metroTrain.clone(true);
  metroUndergroundTrain.position.set(130, -11.45, -320);
  metroUndergroundTrain.rotation.y = Math.PI / 2;
  metroUndergroundTrain.name = 'tren-urbano-subterraneo';
  scene.add(metroUndergroundTrain);

  // D) Puerto del Callao (Grúas pórtico y contenedores) + Torre de Control Nuevo Jorge Chávez
  const craneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.5 });
  [-560, -640].forEach((cz) => {
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg1.position.set(-245, 17, cz - 7);
    scene.add(leg1);
    addCollider(-245, 0, cz - 7, 2.0, 34, 2.0, 'callao_crane');

    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg2.position.set(-245, 17, cz + 7);
    scene.add(leg2);
    addCollider(-245, 0, cz + 7, 2.0, 34, 2.0, 'callao_crane');

    const boom = new THREE.Mesh(new THREE.BoxGeometry(44, 2.2, 4.5), craneOrangeMat);
    boom.position.set(-262, 33, cz);
    scene.add(boom);
  });

  const atcTower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.4, 48, 12), concreteMat);
  atcTower.position.set(-238, 24, -805);
  atcTower.castShadow = true;
  scene.add(atcTower);
  addCollider(-238, 0, -805, 6.8, 48, 6.8, 'atc_tower');

  const atcCab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 4.0, 5.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 })
  );
  atcCab.position.set(-238, 49, -805);
  scene.add(atcCab);

  // Aeropuerto Jorge Chávez: pista despejada en el corredor libre entre manzanas del Callao.
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.92, metalness: 0.02 });
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(34, 270), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-130, 0.12, -850);
  runway.receiveShadow = true;
  scene.add(runway);
  const runwayEdgeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.8 });
  for (const x of [-146, -114]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 264), runwayEdgeMat);
    edge.position.set(x, 0.16, -850);
    scene.add(edge);
  }
  const runwayDashMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  for (let z = -972; z <= -728; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 8), runwayDashMat);
    dash.position.set(-130, 0.17, z);
    scene.add(dash);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(74, 36), concreteMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-130, 0.1, -704);
  apron.receiveShadow = true;
  scene.add(apron);
  const terminalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72, metalness: 0.12 });
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(42, 10, 18), terminalMat);
  terminal.position.set(-130, 5, -675);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  scene.add(terminal);
  const terminalGlass = new THREE.Mesh(new THREE.BoxGeometry(42.2, 3.2, 0.22), metroGlassMat);
  terminalGlass.position.set(-130, 5.8, -665.85);
  scene.add(terminalGlass);
  const terminalRoof = new THREE.Mesh(new THREE.BoxGeometry(44, 0.65, 20), concreteMat);
  terminalRoof.position.set(-130, 10.3, -675);
  scene.add(terminalRoof);
  const terminalSign = new THREE.Mesh(new THREE.BoxGeometry(16, 1.7, 0.35), metroSignMat);
  terminalSign.position.set(-130, 8.5, -665.6);
  scene.add(terminalSign);
  // Luces de borde y aproximación de pista, fuera del área de rodaje.
  const runwayLightMat = new THREE.MeshBasicMaterial({ color: 0xbfdbfe });
  for (let z = -970; z <= -730; z += 24) {
    for (const x of [-149, -111]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), runwayLightMat);
      light.position.set(x, 0.42, z);
      scene.add(light);
    }
  }

  // Aeronave estacionada, plataforma de embarque y zona de servicio del terminal.
  const airportPlane = new THREE.Group();
  const aircraftBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.32 });
  const aircraftAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42, metalness: 0.28 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 28, 14), aircraftBodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 2.15;
  airportPlane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.14, 4.2, 14), aircraftBodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 2.15, 16.0);
  airportPlane.add(nose);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.42, 5.2), aircraftBodyMat);
  wings.position.set(0, 1.95, -1.5);
  airportPlane.add(wings);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(12, 0.34, 3.2), aircraftAccentMat);
  tailWing.position.set(0, 3.0, -11.8);
  airportPlane.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.0, 4.2), aircraftAccentMat);
  fin.position.set(0, 3.6, -11.5);
  airportPlane.add(fin);
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.32 });
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 3.2, 12), engineMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 8.5, 1.35, -1.5);
    airportPlane.add(engine);
  }
  airportPlane.position.set(-112, 0.2, -704);
  airportPlane.rotation.y = Math.PI;
  airportPlane.name = 'avion-estacionado-aeropuerto-jorge-chavez';
  airportPlane.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(airportPlane);

  const jetBridge = new THREE.Mesh(
    new THREE.BoxGeometry(24, 2.4, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.52 })
  );
  jetBridge.position.set(-121, 3.0, -680);
  jetBridge.rotation.y = -0.18;
  scene.add(jetBridge);

  // E) Se eliminan barreras transversales y rejas con colisión para mantener libres las calzadas.

  const wireMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (let z = -780; z <= 120; z += 130) {
    if (z > -415 && z < -345) continue;
    const wire1 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire1.position.set(180, 6.2, z);
    scene.add(wire1);
    const wire2 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire2.position.set(50, 5.9, z + 3);
    scene.add(wire2);
  }

  // 12. Palm Trees (Malecón, Parque Kennedy & Parque Mayta Cápac SMP)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 });
  for (let z = -820; z <= 340; z += 45) {
    if (z > -410 && z < -350) continue;
    scene.add(createPalmTree(-288, 0, z, trunkMat, leafMat));
    if (Math.abs(z) < 35) {
      scene.add(createPalmTree(42, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(88, 0, z, trunkMat, leafMat));
    }
    if (Math.abs(z + 530) < 35) {
      scene.add(createPalmTree(30, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(100, 0, z, trunkMat, leafMat));
    }
  }

  // 13. Destructible Barrels & Props (metric 0.96 m height)
  const barrelCoords: Array<[number, number, boolean]> = [
    [-112, -50, true],
    [-115, -46, false],
    [15, -48, true],
    [118, 48, true],
    [-250, -55, true],
    [-250, 75, true],
    [245, -180, true],
    [145, 185, true],
    [-145, 205, true],
    [-320, -40, true],
    [420, -65, true],
    [-15, -480, true],
    [145, -605, true],
    [-115, -735, true],
  ];
  const props: DestructibleProp[] = barrelCoords.map(([bx, bz, explosive], idx) => {
    const by = groundHeightAt(bx, bz);
    const mesh = createBarrelModel(explosive);
    mesh.position.set(bx, by, bz);
    scene.add(mesh);
    return {
      id: idx + 1,
      mesh,
      x: bx,
      y: by,
      z: bz,
      radius: 0.45,
      hp: 35,
      explosive,
      respawnTimer: 0,
    };
  });

  // 14. Pickups
  const pickupDefs: Array<[number, number, PickupKind, string]> = [
    [45, -24, 'ammo', 'Munición Completa'],
    [85, 24, 'health', 'Botiquín +50 Salud'],
    [-130, -82, 'armor', 'Chaleco Táctico +50'],
    [-265, -20, 'weapon_shotgun', 'SPAS-86 + Cartuchos'],
    [-65, -195, 'weapon_rpg', 'Cohetes RPG-86'],
    [195, -195, 'cash', 'Botín S/ 500'],
    [-335, 10, 'armor', 'Chaleco Costa Verde'],
    [130, 130, 'ammo', 'Caja de Munición'],
    [0, 195, 'health', 'Botiquín +50 Salud'],
    [450, -68, 'weapon_rpg', 'Alijo Cerro RPG-86'],
    [65, -500, 'health', 'Botiquín Parque Mayta Cápac'],
    [-20, -595, 'cash', 'Botín Óvalo Habich S/ 500'],
    [-130, -725, 'weapon_shotgun', 'Escopeta Plaza Norte'],
    [130, -465, 'armor', 'Chaleco Av. Perú'],
  ];
  const pickups: PickupEntity[] = pickupDefs.map(([px, pz, kind, label], idx) => {
    const py = groundHeightAt(px, pz);
    const mesh = createPickupModel(kind);
    mesh.position.set(px, py, pz);
    scene.add(mesh);
    return {
      id: idx + 1,
      kind,
      label,
      mesh,
      x: px,
      y: py,
      z: pz,
      active: true,
      respawnTimer: 0,
    };
  });

  // 15. Seamless Walk-In Interiors (Human Metric 3.8 m – 4.2 m Ceilings, World-Aligned Walls, Clean Lighting)
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.72,
    metalness: 0.06,
  });
  const interiorTileMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    normalMap: textures.concreteNormal,
    roughness: 0.48,
    metalness: 0.08,
  });
  const woodCounterMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65, metalness: 0.08 });
  const bankMarbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.16 });

  INTERIOR_WALLS.forEach((w) => {
    const geo = new THREE.BoxGeometry(w.w, w.h, w.d);
    applyWorldBoxUVs(geo, w.w, w.h, w.d, 4, 4);
    const mesh = new THREE.Mesh(geo, interiorWallMat);
    mesh.position.set(w.x, w.y + w.h / 2, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  const buildInteriorShell = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    accentHex: number,
    floorMat: THREE.Material
  ) => {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.12, d - 0.5), floorMat);
    floor.position.set(cx, 0.06, cz);
    floor.receiveShadow = true;
    scene.add(floor);

    const roofGeo = new THREE.BoxGeometry(w + 0.6, 0.36, d + 0.6);
    applyWorldBoxUVs(roofGeo, w + 0.6, 0.36, d + 0.6, 6, 6);
    const roof = new THREE.Mesh(roofGeo, concreteRoofMat);
    roof.position.set(cx, h + 0.18, cz);
    roof.castShadow = true;
    scene.add(roof);

    const light = new THREE.PointLight(accentHex, isSoftwareGl ? 1.8 : 2.6, 26, 1.4);
    light.position.set(cx, h - 0.45, cz);
    scene.add(light);
    return light;
  };

  // A) Pollería & Bodega "Don Lucho" (1.05 m metric counter, h = 3.8 m)
  const bodegaLight = buildInteriorShell(24, -96, 20, 20, 3.8, 0xfef3c7, interiorTileMat);
  const bodegaCounter = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.05, 1.1), woodCounterMat);
  bodegaCounter.position.set(24, 0.525, -100);
  scene.add(bodegaCounter);
  addCollider(24, 0, -100, 9.2, 1.1, 1.1, 'interior_counter');
  const bodegaSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.55, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 })
  );
  bodegaSign.position.set(24, 3.25, -85.6);
  scene.add(bodegaSign);


  // B) JATO de San Martín de Porres, zona Av. Habich / José Granda (h = 3.8 m)
  const refugioLight = buildInteriorShell(65, -621, 20, 20, 3.8, 0xe0f2fe, woodCounterMat);
  const refugioTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 3.6), bankMarbleMat);
  refugioTable.position.set(61, 0.425, -621);
  scene.add(refugioTable);
  addCollider(61, 0, -621, 2.2, 0.9, 3.6, 'interior_table');
  const refugioSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.55, 3.8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
  );
  refugioSign.position.set(75.4, 3.25, -621);
  scene.add(refugioSign);

  // C) Banco Metropolitano (Centro Histórico, h = 4.2 m)
  const bancoLight = buildInteriorShell(284, -163, 20, 26, 4.2, 0xf8fafc, bankMarbleMat);
  const bancoCounter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 12), woodCounterMat);
  bancoCounter.position.set(285, 0.55, -163);
  scene.add(bancoCounter);
  addCollider(285, 0, -163, 1.15, 1.15, 12, 'interior_counter');
  const bancoVault = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.6, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.25 })
  );
  bancoVault.position.set(291.5, 1.3, -163);
  scene.add(bancoVault);
  addCollider(291.5, 0, -163, 2.3, 2.7, 2.9, 'bank_vault');
  const bancoSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.6, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35 })
  );
  bancoSign.position.set(273.6, 3.55, -163);
  scene.add(bancoSign);

  // Dos viviendas con interiores completos y accesibles a pie.
  const casaMirafloresLight = buildInteriorShell(-115, 205, 16, 16, 3.8, 0xfef3c7, woodCounterMat);
  const casaMirafloresBed = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 2.3), bankMarbleMat);
  casaMirafloresBed.position.set(-119, 0.35, 201);
  scene.add(casaMirafloresBed);
  const casaMirafloresTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 1.4), woodCounterMat);
  casaMirafloresTable.position.set(-111, 0.39, 208);
  scene.add(casaMirafloresTable);

  const casaCentroLight = buildInteriorShell(130, 205, 16, 16, 3.8, 0xdbeafe, interiorTileMat);
  const casaCentroSofa = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.25), woodCounterMat);
  casaCentroSofa.position.set(134, 0.43, 201);
  scene.add(casaCentroSofa);
  const casaCentroTable = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.5), bankMarbleMat);
  casaCentroTable.position.set(126, 0.36, 208);
  scene.add(casaCentroTable);

  const interiorZones: InteriorZoneDef[] = [
    {
      id: 'bodega_lucho',
      name: 'Mercado Don Lucho · Bodega y Comidas',
      kind: 'bodega',
      minX: 14,
      maxX: 34,
      minZ: -106,
      maxZ: -86,
      roofY: 3.8,
      light: bodegaLight,
    },
    {
      id: 'refugio_smp',
      name: 'JATO · San Martín de Porres',
      kind: 'refugio',
      minX: 55,
      maxX: 75,
      minZ: -631,
      maxZ: -611,
      roofY: 3.8,
      light: refugioLight,
    },
    {
      id: 'banco_centro',
      name: 'Banco Metropolitano · Centro',
      kind: 'banco',
      minX: 274,
      maxX: 294,
      minZ: -176,
      maxZ: -150,
      roofY: 4.2,
      light: bancoLight,
    },
    {
      id: 'casa_miraflores',
      name: 'Casa Familiar · Miraflores',
      kind: 'bodega',
      minX: -123,
      maxX: -107,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaMirafloresLight,
    },
    {
      id: 'casa_centro',
      name: 'Casa Urbana · Lima Centro',
      kind: 'bodega',
      minX: 122,
      maxX: 138,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaCentroLight,
    },
  ];

  // Physical Hinged Swinging Doors (Metric 2.20 m x 2.55–2.65 m double doors)
  const doorDefs: InteractiveDoorDef[] = [
    {
      id: 'door_bodega',
      interiorId: 'bodega_lucho',
      hingeX: 22.9,
      hingeY: 0,
      hingeZ: -86,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0xd97706,
      glass: true,
    },
    {
      id: 'door_refugio',
      interiorId: 'refugio_smp',
      hingeX: 63.9,
      hingeY: 0,
      hingeZ: -611,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0284c7,
      glass: false,
    },
    {
      id: 'door_banco',
      interiorId: 'banco_centro',
      hingeX: 274,
      hingeY: 0,
      hingeZ: -164.1,
      baseAngle: -Math.PI / 2,
      width: 2.2,
      height: 2.65,
      thickness: 0.14,
      color: 0x16a34a,
      glass: true,
    },
    {
      id: 'door_casa_miraflores',
      interiorId: 'casa_miraflores',
      hingeX: -116.1,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x92400e,
      glass: false,
    },
    {
      id: 'door_casa_centro',
      interiorId: 'casa_centro',
      hingeX: 128.9,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0f766e,
      glass: false,
    },
  ];

  const interiorDoors: InteractiveDoorState[] = doorDefs.map((dd) => {
    const pivot = new THREE.Group();
    pivot.position.set(dd.hingeX, dd.hingeY, dd.hingeZ);
    pivot.rotation.y = dd.baseAngle;

    const leafMat = new THREE.MeshStandardMaterial({
      color: dd.color,
      roughness: dd.glass ? 0.18 : 0.6,
      metalness: dd.glass ? 0.35 : 0.15,
      transparent: !!dd.glass,
      opacity: dd.glass ? 0.68 : 1,
    });
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(dd.width, dd.height, dd.thickness),
      leafMat
    );
    leaf.position.set(dd.width / 2, dd.height / 2, 0);
    pivot.add(leaf);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, dd.thickness + 0.1),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    handle.position.set(dd.width - 0.26, 1.05, 0);
    pivot.add(handle);

    scene.add(pivot);
    return {
      ...dd,
      pivot,
      currentAngle: 0,
      targetAngle: 0,
      isOpen: false,
    };
  });

  const lootDefs: Array<Omit<InteriorLootSpot, 'cooldown' | 'markerMesh'>> = [
    {
      id: 'loot_bodega_register',
      interiorId: 'bodega_lucho',
      kind: 'register',
      label: '[E] Robar Caja Registradora (+S/ 420)',
      x: 24,
      y: 0,
      z: -98.5,
      rewardCash: 420,
      wantedIncrease: 1,
    },
    {
      id: 'loot_refugio_stash',
      interiorId: 'refugio_smp',
      kind: 'stash',
      label: '[E] JATO SMP: Guardar partida, depositar efectivo y curar',
      x: 65,
      y: 0,
      z: -621,
      rewardCash: 0,
      wantedIncrease: 0,
    },
    {
      id: 'loot_banco_vault',
      interiorId: 'banco_centro',
      kind: 'vault',
      label: '[E] Asaltar Bóveda del Banco (+S/ 1,600)',
      x: 288.5,
      y: 0,
      z: -163,
      rewardCash: 1600,
      wantedIncrease: 3,
    },
  ];

  const interiorLootSpots: InteriorLootSpot[] = lootDefs.map((ld) => {
    const markerColor = ld.kind === 'stash' ? 0x38bdf8 : 0xfacc15;
    const markerMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: markerColor, side: THREE.DoubleSide })
    );
    markerMesh.rotation.x = -Math.PI / 2;
    markerMesh.position.set(ld.x, ld.y + 0.18, ld.z);
    scene.add(markerMesh);
    return {
      ...ld,
      cooldown: 0,
      markerMesh,
    };
  });

  // Taller Lima: punto de servicio mecánico visible en el mapa y en el mundo.
  const garageX = 130;
  const garageZ = -300;
  const garageY = groundHeightAt(garageX, garageZ);
  const garageFloor = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.18, 13),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 })
  );
  garageFloor.position.set(garageX, garageY + 0.08, garageZ);
  garageFloor.receiveShadow = true;
  scene.add(garageFloor);
  const garageFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.58, roughness: 0.38 });
  const garageRoof = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 11), garageFrameMat);
  garageRoof.position.set(garageX, garageY + 5.2, garageZ);
  garageRoof.castShadow = true;
  scene.add(garageRoof);
  for (const dx of [-7.2, 7.2]) {
    for (const dz of [-4.7, 4.7]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.1, 0.55), garageFrameMat);
      pillar.position.set(garageX + dx, garageY + 2.55, garageZ + dz);
      pillar.castShadow = true;
      scene.add(pillar);
    }
  }
  const garageSign = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 1.35, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.7, metalness: 0.3 })
  );
  garageSign.position.set(garageX, garageY + 6.2, garageZ - 5.55);
  scene.add(garageSign);
  const garageMarker = new THREE.Mesh(
    new THREE.RingGeometry(5.2, 6.3, 40),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  garageMarker.rotation.x = -Math.PI / 2;
  garageMarker.position.set(garageX, garageY + 0.22, garageZ);
  scene.add(garageMarker);
  const garageIcon = new THREE.Group();
  const iconMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const iconBarA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.32), iconMat);
  const iconBarB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.32), iconMat);
  iconBarA.position.set(garageX, garageY + 7.0, garageZ - 5.78);
  iconBarB.position.copy(iconBarA.position);
  garageIcon.add(iconBarA, iconBarB);
  scene.add(garageIcon);

  return {
    oceanMesh,
    oceanMat,
    oceanUniforms,
    skyMat,
    sunMesh,
    roadMaterials,
    lighthouseTop,
    cats,
    props,
    pickups,
    interiorZones,
    interiorDoors,
    interiorLootSpots,
    metroTrain,
    metroUndergroundTrain,
  };
}
, color: '#34d399' },
  { x: -115, z: 213, name: 'Casa Familiar · Miraflores', type: 'home', symbol: 'H', color: '#38bdf8' },
  { x: 130, z: 213, name: 'Casa Urbana · Lima Centro', type: 'home', symbol: 'H', color: '#38bdf8' },
];
export interface SpeedBumpDef {
  x: number;
  z: number;
  axis: 'x' | 'z';
}

export const SPEED_BUMPS: SpeedBumpDef[] = [
  { x: 130, z: -10, axis: 'z' },
  { x: -130, z: 25, axis: 'z' },
  { x: 260, z: -120, axis: 'z' },
  { x: -335, z: 100, axis: 'z' },
  { x: -130, z: -655, axis: 'z' },
  { x: 130, z: -780, axis: 'z' },
];

export const ROADWORK_ZONES: Array<{ x: number; z: number; radius: number; label: string }> = [
  { x: 130, z: 45, radius: 13, label: 'Desvío por Obras Línea 2' },
  { x: -130, z: -545, radius: 12, label: 'Obra Vial Av. Perú / Callao' },
];

export const RIMAC_BRIDGE_XS = [-130, 0, 130, 260];

export function isOnBridge(x: number, z: number): boolean {
  if (z < -416 || z > -344) return false;
  return RIMAC_BRIDGE_XS.some((bx) => Math.abs(x - bx) < 16);
}

export function waterSurfaceAt(x: number, z: number): number | null {
  if (x >= -432 && x <= -337) {
    const t = THREE.MathUtils.clamp((-x - 337) / 95, 0, 1);
    const halfWidth = THREE.MathUtils.lerp(29, 17, t);
    if (Math.abs(z + 380) <= halfWidth) return THREE.MathUtils.lerp(-0.1, -24.6, t);
  }
  if (x < -386) {
    return -24.6;
  }
  if (x >= -290 && x <= 405 && z >= -402 && z <= -358 && !isOnBridge(x, z)) {
    return -3.2;
  }
  return null;
}

/**
 * Continuous terrain + walkable transit infrastructure elevation:
 * - Metropolitano BRT Platforms (x in [-2.6, 2.6], z around -125 and 115):
 *   0.85 m boarding platform + 2.0 m stairs (0.17 m risers) at north/south ends.
 * - Metro Línea 2 Entrance Stairs (x in [141.5, 146.5], z in [-200, -190]):
 *   Walkable stepped descent down to -1.2 m concourse landing.
 * - Pacific Ocean seabed, Bajada Armendáriz ramp, Río Rímac channel, and Cerro stairs.
 */
export function groundHeightAt(x: number, z: number): number {
  // Muelles transitables e isla nueva: alturas coherentes con sus mallas visibles.
  if (x >= -428 && x <= -386 && z >= -225 && z <= -215) return -22.9;
  if (x >= -662 && x <= -638 && z >= -225 && z <= -215) return -22.9;
  const islandBeachR = Math.hypot((x + 760) / 100, (z + 220) / 66);
  if (islandBeachR <= 1) {
    const islandHillR = Math.hypot((x + 760) / 72, (z + 220) / 50);
    return islandHillR < 1 ? -22.9 + 4.2 * Math.sqrt(Math.max(0, 1 - islandHillR * islandHillR)) : -22.9;
  }
  if (x < -386) {
    const seaT = THREE.MathUtils.clamp((-386 - x) / 60, 0, 1);
    return -24 - seaT * 8;
  }
  if (x < -290) {
    if (x >= -338 && z >= 55 && z <= 225) {
      const t = THREE.MathUtils.clamp((z - 55) / (225 - 55), 0, 1);
      return -24 * t;
    }
    return -24;
  }
  if (x > 490) return hillHeightAt(x, z);
  if (x > 405) {
    const t = THREE.MathUtils.clamp((x - 405) / 85, 0, 1);
    return t * 14;
  }
  // La ciudad mantiene una cota peatonal continua; el cauce del Rímac es visual,
  // no un corte que haga caer al jugador o deje sectores sin piso.
  // Metropolitano Station Platforms (x in [-2.6, 2.6], z around -125 and 115)
  if (Math.abs(x) <= 2.6) {
    for (const sz of [-125, 115]) {
      const dz = Math.abs(z - sz);
      if (dz <= 15.0) return 0.85;
      if (dz <= 17.0) {
        const t = THREE.MathUtils.clamp((17.0 - dz) / 2.0, 0, 1);
        return t * 0.85;
      }
    }
  }



  return 0;
}

export function getDistrictName(x: number, z: number): string {
  if (Math.hypot((x + 760) / 100, (z + 220) / 66) <= 1) return 'Isla Costa Verde';
  if (x < -386) return 'Océano Pacífico · Costa Verde';
  const village = SIERRA_VILLAGES.find((v) => Math.hypot(v.x - x, v.z - z) < 60);
  if (village) return village.name;
  if (x > 520) return 'Sierra de Lima · Carretera de los Cerros';
  if (x > 405) return 'Cerro San Cristóbal / Laderas · Lima Norte-Este';
  if (x < -295) return 'Circuito de Playas · Costa Verde';
  if (z >= -404 && z <= -356) {
    return isOnBridge(x, z) ? 'Puente Evitamiento · Río Rímac' : 'Río Rímac · Ribera';
  }
  if (z < -404) {
    if (x < -140 && z < -695) return 'Nuevo Jorge Chávez · Callao';
    if (x < -140) return 'Puerto del Callao · Zona Logística';
    if (Math.abs(x - 65) < 55 && Math.abs(z + 530) < 55) {
      return 'Parque Mayta Cápac · S.M.P.';
    }
    if (z < -700 && x < 40) {
      return 'Plaza Norte / Panamericana Norte · Independencia';
    }
    if (z > -530) {
      return 'Av. Perú · San Martín de Porres';
    }
    return 'Av. Habich / José Granda · S.M.P.';
  }
  if (Math.abs(x) < 16 && z >= -240 && z <= 260) {
    return 'Vía Expresa · Corredor Metropolitano';
  }
  if (Math.abs(x - 65) < 55 && Math.abs(z) < 55) return 'Parque Kennedy · Miraflores';
  if (x < -130) return 'Malecón Cisneros · Miraflores';
  if (x > 215 && z >= -165 && z <= 170) return 'Gamarra / La Victoria · Metro L1';
  if (z < -110 && x > 100) return 'Cercado de Lima · Centro Histórico (Metro L2)';
  if (z < -75) return 'San Isidro Financiero · Javier Prado';
  if (z > 150) return 'Barranco Bohemio · Bajada de Baños';
  return 'Av. Larco · Miraflores';
}

export function getFactionControl(x: number, z: number): string {
  if (z < -404 && x < -140) return 'Mafias Portuarias y Carga · Callao';
  if (x > 215 && z >= -165 && z <= 170) return 'Redes de Cupos · Galerías Gamarra';
  if (x > 405 || z < -404) return 'Juntas Vecinales / Cobro de Rutas Norte';
  if (z < -75 && x <= 100) return 'Consorcio Financiero · Seguridad Privada';
  if (x < -130 || (Math.abs(x - 65) < 60 && z > -400)) return 'Serenazgo Miraflores · Vigilancia';
  return 'Control Mixto PNP / Transporte';
}

export interface WorldHandles {
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.MeshStandardMaterial;
  oceanUniforms: { uTime: { value: number } };
  skyMat: THREE.MeshBasicMaterial;
  sunMesh: THREE.Mesh;
  roadMaterials: THREE.MeshStandardMaterial[];
  lighthouseTop: THREE.Group;
  cats: THREE.Group[];
  props: DestructibleProp[];
  pickups: PickupEntity[];
  interiorZones: InteriorZoneDef[];
  interiorDoors: InteractiveDoorState[];
  interiorLootSpots: InteriorLootSpot[];
  metroTrain: THREE.Group;
  metroUndergroundTrain: THREE.Group;
  ferryBoat?: THREE.Group;
}

function createPalmTree(
  x: number,
  y: number,
  z: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const leanX = ((Math.abs(Math.sin(x * 0.13 + z * 0.07)) - 0.5) * 0.9);
  const leanZ = ((Math.abs(Math.cos(x * 0.09 - z * 0.11)) - 0.5) * 0.9);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, 3.2, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.85, 6.6, leanZ * 0.85),
    new THREE.Vector3(leanX, 9.5, leanZ),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.34, 10, false);
  // Subtle natural taper along height
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vy = tPos.getY(i);
    const taper = THREE.MathUtils.lerp(1.25, 0.68, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cx = THREE.MathUtils.lerp(0, leanX, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cz = THREE.MathUtils.lerp(0, leanZ, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    tPos.setX(i, cx + (tPos.getX(i) - cx) * taper);
    tPos.setZ(i, cz + (tPos.getZ(i) - cz) * taper);
  }
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  group.add(trunk);

  // Curved arched palm fronds
  const frondGeo = new THREE.CylinderGeometry(0.06, 0.55, 4.4, 8, 5);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = Math.max(0, fPos.getY(i) + 2.2); // 0..4.4
    const t = THREE.MathUtils.clamp(fy / 4.4, 0, 1);
    fPos.setZ(i, fPos.getZ(i) - Math.pow(t, 1.8) * 1.45);
    fPos.setX(i, fPos.getX(i) * (1.1 - t * 0.5));
  }
  fPos.needsUpdate = true;
  frondGeo.computeVertexNormals();
  frondGeo.computeBoundingSphere();

  for (let i = 0; i < 7; i++) {
    const frondPivot = new THREE.Group();
    frondPivot.position.set(leanX, 9.45, leanZ);
    frondPivot.rotation.y = (i * Math.PI * 2) / 7;
    const frond = new THREE.Mesh(frondGeo, leafMat);
    frond.position.y = 1.65;
    frond.rotation.x = 1.08;
    frond.castShadow = true;
    frondPivot.add(frond);
    group.add(frondPivot);
  }
  group.position.set(x, y, z);
  return group;
}

function createKennedyCat(x: number, z: number, colorHex: number): THREE.Group {
  const cat = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 5, 10), mat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.16;
  cat.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mat);
  head.position.set(0, 0.28, 0.23);
  cat.add(head);
  [-0.055, 0.055].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 6), mat);
    ear.position.set(ex, 0.39, 0.22);
    cat.add(ear);
  });
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.28, 4, 8), mat);
  tail.position.set(0, 0.28, -0.24);
  tail.rotation.x = -0.65;
  cat.add(tail);
  cat.position.set(x, 0.24, z);
  cat.rotation.y = Math.random() * Math.PI * 2;
  return cat;
}

function addCollider(x: number, y: number, z: number, w: number, h: number, d: number, tag: string) {
  WORLD_COLLIDERS.push({ x, y, z, w, h, d, tag });
}

export function buildLimaWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): WorldHandles {
  WORLD_COLLIDERS.length = 0;
  const roadMaterials: THREE.MeshStandardMaterial[] = [];

  // 1. Sky Dome & Sun
  const skyGeo = new THREE.SphereGeometry(1500, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.sky,
    color: 0xffffff,
    side: THREE.BackSide,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'sky';
  scene.add(sky);
  buildHills(scene, textures.grass, groundHeightAt);
  buildSierra(scene, addCollider);
  buildRiverSource(scene, textures.ocean, groundHeightAt);

  const sunGeo = new THREE.PlaneGeometry(340, 340);
  const sunMat = new THREE.MeshBasicMaterial({
    map: textures.sunDisc,
    transparent: true,
    fog: false,
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(-920, 175, -180);
  sunMesh.rotation.y = Math.PI / 2;
  scene.add(sunMesh);

  // Shared PBR Concrete & Cerro Materials with World-Aligned Box UVs + Normal/Roughness maps
  const concreteRoofMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
    metalness: 0.05,
  });

  const groundPlateauGeo1 = new THREE.BoxGeometry(720, 26, 825);
  applyWorldBoxUVs(groundPlateauGeo1, 720, 26, 825, 22, 22);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.9,
    metalness: 0.04,
  });
  const southPlateau = new THREE.Mesh(groundPlateauGeo1, groundMat);
  southPlateau.position.set(60, -13, 66.5);
  southPlateau.receiveShadow = true;
  scene.add(southPlateau);

  const groundPlateauGeo2 = new THREE.BoxGeometry(720, 26, 520);
  applyWorldBoxUVs(groundPlateauGeo2, 720, 26, 520, 22, 22);
  const smpPlateau = new THREE.Mesh(groundPlateauGeo2, groundMat);
  smpPlateau.position.set(60, -13, -674);
  smpPlateau.receiveShadow = true;
  scene.add(smpPlateau);

  // Río Rímac riverbed & sloped concrete banks
  const riverBedGeo = new THREE.BoxGeometry(715, 6, 76);
  applyWorldBoxUVs(riverBedGeo, 715, 6, 76, 16, 16);
  const riverBed = new THREE.Mesh(
    riverBedGeo,
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      map: textures.concrete,
      normalMap: textures.concreteNormal,
      roughness: 0.92,
    })
  );
  riverBed.position.set(58, -10.2, -380);
  riverBed.receiveShadow = true;
  scene.add(riverBed);

  const bankMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughnessMap: textures.concreteRoughness,
    roughness: 0.88,
  });
  // Orillas en rampa que bajan al cauce, interrumpidas en cada puente para no tapar la pista
  const bankEnds = [-297, ...RIMAC_BRIDGE_XS.flatMap((bx) => [bx - 15, bx + 15]), 413];
  for (let i = 0; i < bankEnds.length; i += 2) {
    const from = bankEnds[i];
    const width = bankEnds[i + 1] - from;
    [[-414, -400], [-346, -360]].forEach(([top, bottom]) => {
      const run = bottom - top;
      const len = Math.hypot(run, 7.2);
      const geo = new THREE.BoxGeometry(width, 0.4, len);
      applyWorldBoxUVs(geo, width, 0.4, len, 14, 14);
      const bank = new THREE.Mesh(geo, bankMat);
      bank.position.set(from + width / 2, -3.8, (top + bottom) / 2);
      bank.rotation.x = Math.sign(run) * Math.atan2(7.2, Math.abs(run));
      bank.receiveShadow = true;
      scene.add(bank);
    });
  }

  // 2b. Zona 4: Cerro Hillside Terraces & Climbable Concrete Stairs (x > 405, smoothed vertex normals)
  const cerroHillGeo = new THREE.PlaneGeometry(85, 1380, 14, 68);
  cerroHillGeo.rotateX(-Math.PI / 2);
  const cPos = cerroHillGeo.attributes.position;
  const cUv = cerroHillGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    const lx = cPos.getX(i); // -55..+55 -> world x = 405..515
    const lz = cPos.getZ(i);
    const wx = 447.5 + lx;
    const t = THREE.MathUtils.clamp((wx - 405) / 85, 0, 1);
    const ridge = (Math.sin(lz * 0.018) * 1.15 + Math.cos(lz * 0.043 + wx * 0.08) * 0.45) * Math.sin(t * Math.PI) * 0.15;
    cPos.setY(i, t * 14 + ridge);
    cUv.setXY(i, wx / 18, lz / 18);
  }
  cerroHillGeo.computeVertexNormals();
  const cerroHill = new THREE.Mesh(
    cerroHillGeo,
    new THREE.MeshStandardMaterial({
      map: textures.cerroSoil,
      normalMap: textures.cerroSoilNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  cerroHill.position.set(447.5, 0, -220);
  cerroHill.receiveShadow = true;
  scene.add(cerroHill);

  const stairMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.84,
  });
  [-590, -70, 55, 200].forEach((sz) => {
    for (let s = 0; s < 16; s++) {
      const sx = 407 + s * 5.2;
      const sy = groundHeightAt(sx, sz);
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.0, 11), stairMat);
      step.position.set(sx, sy - 0.35, sz);
      step.receiveShadow = true;
      scene.add(step);
    }
  });

  // 3. Costa Verde Cliffs (Subdivided organic coastal slope with smooth vertex normals)
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0xb8a38a,
    map: textures.cerroSoil,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.94,
  });
  const cliffGreenMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.9,
  });

  const cliffSegments: Array<[number, number]> = [
    [-440, 990],
    [360, 270],
  ];
  cliffSegments.forEach(([cz, len]) => {
    const cliffGeo = new THREE.PlaneGeometry(52, len, 10, Math.max(12, Math.round(len / 24)));
    cliffGeo.rotateX(-Math.PI / 2);
    const clPos = cliffGeo.attributes.position;
    const clUv = cliffGeo.attributes.uv;
    for (let i = 0; i < clPos.count; i++) {
      const lx = clPos.getX(i); // -26..+26 -> world x = -332..-280
      const lz = clPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 26) / 52, 0, 1);
      const smoothSlope = t * t * (3 - 2 * t);
      const strata = Math.sin(lz * 0.045 + t * 5.0) * 0.65 * Math.sin(t * Math.PI);
      // PlaneGeometry starts in XY. After rotateX(-PI/2), its local Y
      // becomes world Z and local Z becomes world Y. Set local Y to form
      // the cross-section slope in world height without distorting the cliff length.
      clPos.setY(i, 24 - smoothSlope * 24 - strata);
      clUv.setXY(i, (lx + 26) / 14, (lz + cz) / 14);
    }
    cliffGeo.computeVertexNormals();
    const cliff = new THREE.Mesh(cliffGeo, cliffMat);
    cliff.position.set(-306, 0, cz);
    cliff.receiveShadow = true;
    scene.add(cliff);

    const gGeo = new THREE.PlaneGeometry(24, len, 6, Math.max(10, Math.round(len / 28)));
    gGeo.rotateX(-Math.PI / 2);
    const gPos = gGeo.attributes.position;
    const gUv = gGeo.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      const lx = gPos.getX(i);
      const lz = gPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 12) / 24, 0, 1);
      // Match the cliff slope: local Y maps to world height after rotation.
      gPos.setY(i, 12 - t * 12.1 - Math.sin(lz * 0.05) * 0.35);
      gUv.setXY(i, (lx + 12) / 12, (lz + cz) / 12);
    }
    gGeo.computeVertexNormals();
    const green = new THREE.Mesh(gGeo, cliffGreenMat);
    green.position.set(-296, 0.15, cz);
    scene.add(green);
  });

  // 4. Drivable Bajada Armendáriz Ramp (y=0 at z=55 down to y=-24 at z=225)
  const rampLen = Math.hypot(170, 24);
  const rampAngle = Math.atan2(24, 170);
  const rampTex = textures.road.clone();
  rampTex.needsUpdate = true;
  rampTex.repeat.set(1, 6);
  const rampNorm = textures.roadNormal.clone();
  rampNorm.needsUpdate = true;
  rampNorm.repeat.set(1, 6);
  const rampMat = new THREE.MeshStandardMaterial({
    map: rampTex,
    normalMap: rampNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.48,
    metalness: 0.22,
  });
  roadMaterials.push(rampMat);
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(48, 2, rampLen), rampMat);
  rampMesh.position.set(-314, -13, 140);
  rampMesh.rotation.x = rampAngle;
  rampMesh.receiveShadow = true;
  scene.add(rampMesh);

  // Realistic amber highway delineator bollards (no retro neon pink)
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.2,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
  });
  for (let z = 65; z <= 215; z += 30) {
    const y = groundHeightAt(-314, z);
    [-335, -293].forEach((bx) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.05, 8), bollardMat);
      bollard.position.set(bx, y + 0.52, z);
      scene.add(bollard);
      addCollider(bx, y, z, 0.45, 1.1, 0.45, 'bollard');
    });
  }

  // 5. Costa Verde Beach, Seabed Slope & Pacific Ocean + Río Rímac Water
  const beachMat = new THREE.MeshStandardMaterial({
    color: 0xc2a878,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.92,
  });
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(86, 1520), beachMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-343, -24, -220);
  beach.receiveShadow = true;
  scene.add(beach);

  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(72, 1520), beachMat);
  seabed.rotation.x = -Math.PI / 2;
  seabed.rotation.y = 0.13;
  seabed.position.set(-420, -28.4, -220);
  scene.add(seabed);

  const oceanUniforms = { uTime: { value: 0 } };
  const oceanGeo = new THREE.PlaneGeometry(860, 1750, 32, 52);
  const oceanMat = new THREE.MeshStandardMaterial({
    map: textures.ocean,
    roughness: 0.18,
    metalness: 0.65,
    emissive: 0x075985,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  if (!isSoftwareGl) {
    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = oceanUniforms.uTime;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.z += sin(transformed.x * 0.04 + uTime * 1.8) * 0.45 + cos(transformed.y * 0.05 + uTime * 1.3) * 0.35;`
        );
    };
  }
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-816, -24.6, -220);
  scene.add(oceanMesh);

  const rimacWater = new THREE.Mesh(new THREE.PlaneGeometry(700, 52), oceanMat);
  rimacWater.rotation.x = -Math.PI / 2;
  rimacWater.position.set(58, -3.2, -380);
  scene.add(rimacWater);

  // 6. Circuito de Playas Highway (y = -23.85)
  const costaTex = textures.road.clone();
  costaTex.needsUpdate = true;
  costaTex.repeat.set(1, 42);
  const costaRough = textures.roadRoughness.clone();
  costaRough.needsUpdate = true;
  costaRough.repeat.set(1, 42);
  const costaNorm = textures.roadNormal.clone();
  costaNorm.needsUpdate = true;
  costaNorm.repeat.set(1, 42);
  const costaRoadMat = new THREE.MeshStandardMaterial({
    map: costaTex,
    normalMap: costaNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: costaRough,
    roughness: 0.55,
    metalness: 0.25,
  });
  roadMaterials.push(costaRoadMat);
  const costaRoad = new THREE.Mesh(new THREE.PlaneGeometry(30, 1380), costaRoadMat);
  costaRoad.rotation.x = -Math.PI / 2;
  costaRoad.position.set(-335, -23.85, -220);
  costaRoad.receiveShadow = true;
  scene.add(costaRoad);

  // Marcas viales y defensas continuas del Circuito de Playas para definir carriles.
  const costaMarkMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const costaCenterMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const costaBarrierMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.62, metalness: 0.58 });
  for (let z = -890; z <= 430; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 7.5), costaCenterMat);
    dash.position.set(-335, -23.76, z);
    scene.add(dash);
  }
  for (const x of [-348.5, -321.5]) {
    const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 1360), costaMarkMat);
    edgeLine.position.set(x, -23.76, -220);
    scene.add(edgeLine);
    for (let z = -890; z <= 430; z += 24) {
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.72, 18),
        costaBarrierMat
      );
      barrier.position.set(x, -23.32, z);
      barrier.castShadow = true;
      scene.add(barrier);
    }
  }

  // 7. Upper Lima & San Martín de Porres Avenue Grid
  const roadXCoords = [-265, -130, 0, 130, 260, 390];
  const roadZCoords = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];

  const vRoadTex = textures.road.clone();
  vRoadTex.needsUpdate = true;
  vRoadTex.repeat.set(1, 38);
  const vRoadRough = textures.roadRoughness.clone();
  vRoadRough.needsUpdate = true;
  vRoadRough.repeat.set(1, 38);
  const vRoadNorm = textures.roadNormal.clone();
  vRoadNorm.needsUpdate = true;
  vRoadNorm.repeat.set(1, 38);
  const vRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  roadMaterials.push(vRoadMat);

  roadXCoords.forEach((rx) => {
    const isBridgeAxis = RIMAC_BRIDGE_XS.includes(rx);
    if (isBridgeAxis) {
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 1320), vRoadMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(rx, 0.05, -240);
      rMesh.receiveShadow = true;
      scene.add(rMesh);

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(30, 1.4, 72),
        concreteRoofMat
      );
      deck.position.set(rx, -0.7, -380);
      deck.castShadow = true;
      deck.receiveShadow = true;
      scene.add(deck);

      [-14, 14].forEach((side) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 1.15, 62),
          new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.4 })
        );
        rail.position.set(rx + side, 0.58, -380);
        scene.add(rail);
        addCollider(rx + side, 0, -380, 0.7, 1.2, 62, 'bridge_rail');
      });
    } else {
      const southPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), vRoadMat);
      southPart.rotation.x = -Math.PI / 2;
      southPart.position.set(rx, 0.05, 34);
      southPart.receiveShadow = true;
      scene.add(southPart);

      const northPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 480), vRoadMat);
      northPart.rotation.x = -Math.PI / 2;
      northPart.position.set(rx, 0.05, -654);
      northPart.receiveShadow = true;
      scene.add(northPart);
    }
  });

  const hRoadTex = textures.road.clone();
  hRoadTex.needsUpdate = true;
  hRoadTex.repeat.set(1, 24);
  const hRoadMat = new THREE.MeshStandardMaterial({
    map: hRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  roadMaterials.push(hRoadMat);

  roadZCoords.forEach((rz) => {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), hRoadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.rotation.z = Math.PI / 2;
    rMesh.position.set(80, 0.08, rz);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  });

  // 7a. Diagonal avenues are real road surfaces, built segment-by-segment
  // from the same centerlines rendered on the pause map.
  const diagonalRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: vRoadRough,
    roughness: 0.78,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const diagonalSidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.92,
  });
  roadMaterials.push(diagonalRoadMat);
  DIAGONAL_AVENUES.forEach((avenue) => {
    for (let i = 0; i < avenue.length - 1; i++) {
      const [ax, az] = avenue[i];
      const [bx, bz] = avenue[i + 1];
      // Keep the new connectors on the flat urban basin; the coastal cliff,
      // river channel and Sierra retain their own terrain/road systems.
      if (ax < -285 || bx < -285 || ax > 405 || bx > 405) continue;
      if (az < -855 || bz < -855 || az > 325 || bz > 325) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      if (length < 18) continue;
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      if (mz >= -414 && mz <= -346) continue;
      const elevation = groundHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(30, 0.12, length + 3), diagonalSidewalkMat);
      shoulder.position.set(mx, elevation + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(22, 0.13, length), diagonalRoadMat);
      road.position.set(mx, elevation + 0.105, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
    }
  });

  // 7b. Carreteras de conexión a los tres pueblos serranos.
  const villageRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex, normalMap: vRoadNorm, normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: vRoadRough, roughness: 0.78, metalness: 0.03,
  });
  const villageEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  roadMaterials.push(villageRoadMat);
  HILL_VILLAGE_LINKS.forEach((villageLink) => {
    const points = villageLink.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
      const y = hillHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, length + 0.5), diagonalSidewalkMat);
      shoulder.position.set(mx, y + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, length), villageRoadMat);
      road.position.set(mx, y + 0.12, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, length), villageEdgeMat);
        edge.position.set(mx + Math.cos(angle) * side * 6.5, y + 0.22, mz - Math.sin(angle) * side * 6.5);
        edge.rotation.y = angle;
        scene.add(edge);
      }
    }
  });

  // 7c. Rompe-muelles (Speed bumps) across Lima & SMP streets
  const bumpMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65 });
  SPEED_BUMPS.forEach((sb) => {
    const by = groundHeightAt(sb.x, sb.z);
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 24, 8), bumpMat);
    bump.rotation.z = Math.PI / 2;
    bump.position.set(sb.x, by + 0.08, sb.z);
    scene.add(bump);
  });

  // 7c. Dynamic Cover Walls (1.32 m metric brick walls with world-aligned UVs & normal map)
  const coverBrickMat = new THREE.MeshStandardMaterial({
    map: textures.cerroBrick,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.86,
  });
  const coverCapMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.72,
  });
  COVER_WALLS.forEach((cw) => {
    const geo = new THREE.BoxGeometry(cw.w, cw.h, cw.d);
    applyWorldBoxUVs(geo, cw.w, cw.h, cw.d, 3.2, 2.2);
    const wall = new THREE.Mesh(geo, [
      coverBrickMat,
      coverBrickMat,
      coverCapMat,
      coverCapMat,
      coverBrickMat,
      coverBrickMat,
    ]);
    wall.position.set(cw.x, cw.y + cw.h / 2, cw.z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(cw.w + 0.12, 0.12, cw.d + 0.12), coverCapMat);
    cap.position.set(cw.x, cw.y + cw.h + 0.06, cw.z);
    scene.add(cap);
  });

  // 8. Streetlamps (metric 6.2 m poles with sidewalk colliders)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd });
  for (let z = -820; z <= 300; z += 130) {
    if (z > -415 && z < -345) continue;
    [-145, -15, 115, 245].forEach((x) => {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 6.2, 8), poleMat);
      pole.position.y = 3.1;
      pole.castShadow = true;
      lamp.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), poleMat);
      arm.position.set(0.95, 6.1, 0);
      lamp.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.34), bulbMat);
      bulb.position.set(1.65, 5.98, 0);
      lamp.add(bulb);

      lamp.position.set(x, 0, z);
      scene.add(lamp);
      addCollider(x, 0, z, 0.55, 6.2, 0.55, 'streetlamp');
    });
  }

  // 9. Parque Kennedy (Miraflores)
  const parkGeo = new THREE.BoxGeometry(74, 0.08, 74);
  applyWorldBoxUVs(parkGeo, 74, 0.08, 74, 8, 8);
  const park = new THREE.Mesh(
    parkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  park.position.set(65, 0.04, 0);
  park.receiveShadow = true;
  scene.add(park);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.78,
  });
  const pathCross1 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.08, 8), stoneMat);
  pathCross1.position.set(65, 0.05, 0);
  scene.add(pathCross1);
  const pathCross2 = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 74), stoneMat);
  pathCross2.position.set(65, 0.05, 0);
  scene.add(pathCross2);

  const fountainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 7.4, 1.1, 24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, normalMap: textures.concreteNormal, roughness: 0.48 })
  );
  fountainBase.position.set(65, 0.65, 0);
  fountainBase.castShadow = true;
  scene.add(fountainBase);
  addCollider(65, 0, 0, 14.2, 2.5, 14.2, 'fountain_kennedy');

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(6.1, 6.1, 1.18, 24),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    })
  );
  fountainWater.position.set(65, 0.7, 0);
  scene.add(fountainWater);

  const fountainTier = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.7, 2.6, 16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 })
  );
  fountainTier.position.set(65, 1.85, 0);
  scene.add(fountainTier);

  const catColors = [0xf97316, 0x334155, 0xf8fafc, 0x78350f, 0x94a3b8];
  const cats: THREE.Group[] = [];
  [
    [52, 14],
    [76, -15],
    [56, -18],
    [78, 12],
    [62, 22],
  ].forEach(([cx, cz], idx) => {
    const cat = createKennedyCat(cx, cz, catColors[idx % catColors.length]);
    scene.add(cat);
    cats.push(cat);
  });

  // 9b. San Martín de Porres Landmarks: Parque Zonal Mayta Cápac + Losa Deportiva + Óvalo Habich
  const smpParkGeo = new THREE.BoxGeometry(82, 0.08, 82);
  applyWorldBoxUVs(smpParkGeo, 82, 0.08, 82, 8, 8);
  const smpPark = new THREE.Mesh(
    smpParkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  smpPark.position.set(65, 0.04, -530);
  smpPark.receiveShadow = true;
  scene.add(smpPark);

  const losaCourt = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.08, 22),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, normalMap: textures.concreteNormal, roughness: 0.65 })
  );
  losaCourt.position.set(65, 0.05, -530);
  losaCourt.receiveShadow = true;
  scene.add(losaCourt);

  const losaLines = new THREE.Mesh(
    new THREE.BoxGeometry(31, 0.09, 0.45),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  losaLines.position.set(65, 0.055, -530);
  scene.add(losaLines);

  // Óvalo Habich Roundabout & Monument (x = 0, z = -595)
  const ovaloBase = new THREE.Mesh(
    new THREE.CylinderGeometry(10.5, 11.4, 0.85, 24),
    stoneMat
  );
  ovaloBase.position.set(0, 0.42, -595);
  scene.add(ovaloBase);
  addCollider(0, 0, -595, 21.0, 14.0, 21.0, 'ovalo_habich');

  const ovaloPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 2.0, 11.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.55 })
  );
  ovaloPillar.position.set(0, 6.2, -595);
  ovaloPillar.castShadow = true;
  scene.add(ovaloPillar);

  const ovaloRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.35, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.6 })
  );
  ovaloRing.position.set(0, 12.6, -595);
  scene.add(ovaloRing);

  // 10. Faro de Miraflores
  const lighthouseGroup = new THREE.Group();
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.4, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, normalMap: textures.concreteNormal, roughness: 0.45 })
  );
  lhBase.position.y = 12;
  lhBase.castShadow = true;
  lighthouseGroup.add(lhBase);

  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(3.55, 3.9, 7, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 })
  );
  lhStripe.position.y = 12;
  lighthouseGroup.add(lhStripe);

  const lighthouseTop = new THREE.Group();
  lighthouseTop.position.y = 25.8;
  const lhBulb = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 3.6, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lighthouseTop.add(lhBulb);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(new THREE.ConeGeometry(16, 95, 16, 1, true), beamMat);
  beamCone.rotation.z = Math.PI / 2;
  beamCone.position.x = -48;
  lighthouseTop.add(beamCone);

  lighthouseGroup.add(lighthouseTop);
  lighthouseGroup.position.set(-285, 0, -25);
  scene.add(lighthouseGroup);
  addCollider(-285, 0, -25, 8.6, 26, 8.6, 'faro_miraflores');

  // 11. Buildings (2026 Modern + Colonial + Gamarra + Callao Port/Airport + Cerro Brick + SMP)
  // Per-face world-metric UVs + dedicated roof concrete material (zero UV stretching on rooftops)
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.4 });
  const parapetMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    color: 0x475569,
    roughness: 0.84,
    metalness: 0.1,
  });
  LIMA_BUILDINGS.forEach((b) => {
    const baseY = b.baseY ?? 0;
    const facadeW = b.style === 'modern' ? b.w * 0.9 : b.w;
    const facadeD = b.style === 'modern' ? b.d * 0.9 : b.d;
    const geo = new THREE.BoxGeometry(facadeW, b.h, facadeD);
    let wallMat: THREE.MeshStandardMaterial;

    if (b.style === 'colonial') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.colonialBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.78,
        metalness: 0.04,
      });
    } else if (b.style === 'cerro') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 7.5, 7.5);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.cerroBrick,
        normalMap: textures.brickNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.88,
        metalness: 0.04,
      });
    } else if (b.style === 'smp') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 16);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.smpBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.74,
        metalness: 0.08,
      });
    } else if (b.style === 'gamarra') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.gamarraBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.68,
        metalness: 0.14,
      });
    } else if (b.style === 'port' || b.style === 'airport') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 14);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.portContainer,
        normalMap: textures.concreteNormal,
        color: b.style === 'airport' ? 0xdbeafe : 0xffffff,
        roughness: b.style === 'airport' ? 0.34 : 0.64,
        metalness: b.style === 'airport' ? 0.42 : 0.28,
      });
    } else {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 22, 32);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.modernBuilding,
        roughness: 0.24,
        metalness: 0.56,
      });
    }

    const mesh = new THREE.Mesh(geo, [
      wallMat,
      wallMat,
      concreteRoofMat,
      concreteRoofMat,
      wallMat,
      wallMat,
    ]);
    mesh.position.set(b.x, baseY + b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    if (b.style !== 'cerro') {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(facadeW + 0.12, 0.55, facadeD + 0.12), parapetMat);
      parapet.position.set(b.x, baseY + b.h - 0.28, b.z);
      scene.add(parapet);
    }

    if (b.style === 'cerro' || b.style === 'smp') {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 1.85, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
      );
      tank.position.set(b.x + 3, baseY + b.h + 0.92, b.z - 2);
      scene.add(tank);
    }

    if (b.style === 'colonial') {
      const balc = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 3.2, 3.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x3e1f0d, roughness: 0.72 })
      );
      balc.position.set(b.x, baseY + b.h * 0.56, b.z + b.d / 2 + 1.0);
      balc.castShadow = true;
      scene.add(balc);
    } else if (b.style === 'modern') {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.26, 2.8, b.d * 0.22), hvacMat);
      hvac.position.set(b.x - b.w * 0.18, baseY + b.h + 1.4, b.z + b.d * 0.14);
      scene.add(hvac);

      if (b.h >= 100) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 14, 6), hvacMat);
        spire.position.set(b.x + b.w * 0.2, baseY + b.h + 7, b.z - b.d * 0.18);
        scene.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.5, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        beacon.position.set(b.x + b.w * 0.2, baseY + b.h + 14.2, b.z - b.d * 0.18);
        scene.add(beacon);
      }
    }
  });

  // 11b. Lima 2026 Mass Transit & Urban Infrastructure (100% Metric & Collision-Audited)
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
  });
  const metro1GreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.35 });
  const metropolitanoBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.28 });

  // Segregated BRT Barriers split cleanly around cross avenues (Z = -195, -65, 65, 195)
  const brtBarrierSpans: Array<[number, number]> = [
    [-255, -212],
    [-178, -82],
    [-48, 48],
    [82, 178],
    [212, 265],
  ];
  brtBarrierSpans.forEach(([zStart, zEnd]) => {
    const len = zEnd - zStart;
    const cz = (zStart + zEnd) * 0.5;
    [-7.4, 7.4].forEach((offsetX) => {
      const bGeo = new THREE.BoxGeometry(0.45, 0.72, len);
      applyWorldBoxUVs(bGeo, 0.45, 0.72, len, 4, 1);
      const segBarrier = new THREE.Mesh(bGeo, concreteMat);
      segBarrier.position.set(offsetX, 0.36, cz);
      segBarrier.castShadow = true;
      segBarrier.receiveShadow = true;
      scene.add(segBarrier);
      addCollider(offsetX, 0, cz, 0.5, 0.75, len, 'brt_barrier');
    });
  });

  // Estaciones del Metropolitano (Andén 0.85 m, Techo libre a 4.25 m = 3.40 m libres sobre el andén, Escaleras 0.17 m x 0.40 m)
  [-125, 115].forEach((sz) => {
    const platGeo = new THREE.BoxGeometry(5.2, 0.85, 30);
    applyWorldBoxUVs(platGeo, 5.2, 0.85, 30, 5, 1.5);
    const plat = new THREE.Mesh(platGeo, concreteMat);
    plat.position.set(0, 0.425, sz);
    plat.receiveShadow = true;
    scene.add(plat);

    // 5-step walkable entry stairs at North & South ends (17 cm riser, 40 cm tread)
    [-1, 1].forEach((endDir) => {
      for (let s = 0; s < 5; s++) {
        const stepH = (5 - s) * 0.17;
        const stepZ = sz + endDir * (15.2 + s * 0.40);
        const step = new THREE.Mesh(new THREE.BoxGeometry(5.2, stepH, 0.42), concreteMat);
        step.position.set(0, stepH * 0.5, stepZ);
        step.receiveShadow = true;
        scene.add(step);
      }
    });

    // Clear canopy at y = 4.45 m (underside 4.25 m -> 3.40 m / 340 cm headroom above 0.85 m platform!)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.4, 34), metropolitanoBlueMat);
    canopy.position.set(0, 4.45, sz);
    canopy.castShadow = true;
    scene.add(canopy);

    const yellowStripe = new THREE.Mesh(
      new THREE.BoxGeometry(6.75, 0.22, 34.2),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    yellowStripe.position.set(0, 4.22, sz);
    scene.add(yellowStripe);

    // Central structural columns & turnstile pillars (with colliders)
    [-12, 0, 12].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 3.6, 10), poleMat);
      post.position.set(0, 0.85 + 1.8, sz + pz);
      post.castShadow = true;
      scene.add(post);
      addCollider(0, 0.85, sz + pz, 0.45, 3.6, 0.45, 'metropolitano_post');
    });

    // Boarding safety side rails at north/south halves (leaving center boarding bays open)
    [-2.45, 2.45].forEach((rx) => {
      [-9, 9].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 8.0), poleMat);
        rail.position.set(rx, 0.85 + 0.525, sz + rz);
        scene.add(rail);
        addCollider(rx, 0.85, sz + rz, 0.24, 1.1, 8.0, 'metropolitano_rail');
      });
    });
  });

  // B) Metro elevado Línea 1: viaducto longitudinal (x = 260, z: -480..280)
  const viaductGeo = new THREE.BoxGeometry(8.5, 1.8, 760);
  applyWorldBoxUVs(viaductGeo, 8.5, 1.8, 760, 12, 4);
  const viaductDeck = new THREE.Mesh(viaductGeo, concreteMat);
  viaductDeck.position.set(260, 14.2, -100);
  viaductDeck.castShadow = true;
  scene.add(viaductDeck);

  [-1, 1].forEach((side) => {
    const viaductRail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 760), metro1GreenMat);
    viaductRail.position.set(260 + side * 4.55, 15.2, -100);
    scene.add(viaductRail);
  });

  for (let vz = -460; vz <= 260; vz += 45) {
    if (vz > -410 && vz < -350) continue;
    const pGeo = new THREE.BoxGeometry(2.4, 14.2, 2.8);
    applyWorldBoxUVs(pGeo, 2.4, 14.2, 2.8, 3, 4);
    const pier = new THREE.Mesh(pGeo, concreteMat);
    pier.position.set(260, 7.1, vz);
    pier.castShadow = true;
    scene.add(pier);
    addCollider(260, 0, vz, 2.5, 14.2, 2.9, 'metro_l1_pier');
  }

  // C) Tren urbano elevado y visible: corredor despejado, sin túnel ni rampas subterráneas.
  const metroSignMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.38, metalness: 0.35 });
  const metroGlassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.48 });
  const metroYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.3 });
  const railDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.8, 760), concreteMat);
  railDeck.position.set(260, 15.5, -100);
  railDeck.receiveShadow = true;
  railDeck.castShadow = true;
  scene.add(railDeck);
  [-1.35, 1.35].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(260 + offset, 16.0, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(260, 15.93, z);
    scene.add(sleeper);
  }
  // Pórticos laterales: dejan libre el gálibo de la calzada y no añaden colisionadores.
  for (let x = 155; x <= 370; x += 43) {
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 0.9), concreteMat);
      pier.position.set(x, 3.15, -320 + side * 5.4);
      pier.castShadow = true;
      scene.add(pier);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.7, 0.9), concreteMat);
    crossBeam.position.set(x, 6.1, -320);
    scene.add(crossBeam);
  }
  // Estaciones de superficie compactas en los extremos del viaducto.
  [-430, 230].forEach((sz, idx) => {
    const platform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 8), concreteMat);
    platform.position.set(260, 0.14, sz);
    platform.receiveShadow = true;
    scene.add(platform);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(13, 0.32, 7), metroSignMat);
    canopy.position.set(260, 4.0, sz);
    scene.add(canopy);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 0.16), metroYellowMat);
    sign.position.set(260, 4.75, sz + 3.65);
    scene.add(sign);
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), metroSignMat);
    label.position.set(260 + (idx ? 6 : -6), 0.9, sz + 5.2);
    scene.add(label);
  });
  // Andén central de intercambio para facilitar el acceso a ambas líneas.
  const transferPlatform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 10), concreteMat);
  transferPlatform.position.set(260, 0.14, -320);
  scene.add(transferPlatform);
  // Acceso central abierto: dos pilares y dintel, sin una pared sólida delante del jugador.
  const undergroundPillarGeometry = new THREE.BoxGeometry(1.1, 6.2, 1.1);
  [-5.4, 5.4].forEach((offset) => {
    const pillar = new THREE.Mesh(undergroundPillarGeometry, metroSignMat);
    pillar.position.set(130 + offset, 3.1, -320);
    pillar.castShadow = true;
    scene.add(pillar);
  });
  const undergroundHeader = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
  undergroundHeader.position.set(130, 6.0, -320);
  undergroundHeader.castShadow = true;
  scene.add(undergroundHeader);
  const undergroundBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.32, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x5eead4 })
  );
  undergroundBeacon.position.set(130, 4.85, -319.35);
  scene.add(undergroundBeacon);
  // La interacción E activa el viaje; el marco permanece abierto y no bloquea el acceso.

  // Tren articulado: circula por encima del tráfico, sin atravesar edificios ni vehículos.
  const metroTrain = new THREE.Group();
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.42, roughness: 0.32 });
  const trainStripeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.35, roughness: 0.3 });
  const trainBody = new THREE.Mesh(new THREE.BoxGeometry(21, 3.0, 3.65), trainBodyMat);
  trainBody.position.y = 1.65;
  trainBody.castShadow = true;
  metroTrain.add(trainBody);
  const trainStripe = new THREE.Mesh(new THREE.BoxGeometry(21.1, 0.52, 3.72), trainStripeMat);
  trainStripe.position.y = 1.05;
  metroTrain.add(trainStripe);
  for (const side of [-1, 1]) {
    for (let wx = -8; wx <= 8; wx += 4) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.05, 0.08), metroGlassMat);
      window.position.set(wx, 2.12, side * 1.86);
      metroTrain.add(window);
    }
    for (const dx of [-3.5, 3.5]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.15, 0.1), trainBodyMat);
      door.position.set(dx, 1.55, side * 1.88);
      metroTrain.add(door);
    }
  }
  const trainFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 3.5), trainStripeMat);
  trainFront.position.set(10.55, 1.6, 0);
  metroTrain.add(trainFront);
  for (const z of [-1.05, 1.05]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    light.position.set(10.68, 1.15, z);
    metroTrain.add(light);
  }
  for (const x of [-7, 7]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 2.8), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.55 }));
    bogie.position.set(x, 0.22, 0);
    metroTrain.add(bogie);
  }
  metroTrain.position.set(260, 8.0, -320);
  metroTrain.rotation.y = Math.PI / 2;
  metroTrain.name = 'tren-urbano-elevado';
  scene.add(metroTrain);

  // E) Línea 2 subterránea: túnel, vía, estaciones y tren autónomo.
  const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x202a36, roughness: 0.96, side: THREE.BackSide });
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 760, 20, 1, true), tunnelMat);
  tunnel.rotation.x = Math.PI / 2;
  tunnel.position.set(130, -7.2, -100);
  scene.add(tunnel);
  const undergroundBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.8, 760), concreteMat);
  undergroundBed.position.set(130, -12.1, -100);
  scene.add(undergroundBed);
  [-1.25, 1.25].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(130 + offset, -11.6, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(130, -11.72, z);
    scene.add(sleeper);
  }
  // Bocas de estación y escaleras de acceso desde la superficie.
  [-460, 260].forEach((sz) => {
    // Portales abiertos para que las entradas de estación se lean como accesos y no como muros.
    [-5.4, 5.4].forEach((offset) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7, 1.1), metroSignMat);
      post.position.set(130 + offset, 3.5, sz);
      post.castShadow = true;
      scene.add(post);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
    lintel.position.set(130, 6.7, sz);
    scene.add(lintel);
    const stair = new THREE.Mesh(new THREE.BoxGeometry(5, 0.22, 18), concreteMat);
    stair.position.set(130, -2.0, sz + (sz < 0 ? 10 : -10));
    stair.rotation.x = sz < 0 ? -0.42 : 0.42;
    scene.add(stair);
  });
  const metroUndergroundTrain = metroTrain.clone(true);
  metroUndergroundTrain.position.set(130, -11.45, -320);
  metroUndergroundTrain.rotation.y = Math.PI / 2;
  metroUndergroundTrain.name = 'tren-urbano-subterraneo';
  scene.add(metroUndergroundTrain);

  // D) Puerto del Callao (Grúas pórtico y contenedores) + Torre de Control Nuevo Jorge Chávez
  const craneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.5 });
  [-560, -640].forEach((cz) => {
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg1.position.set(-245, 17, cz - 7);
    scene.add(leg1);
    addCollider(-245, 0, cz - 7, 2.0, 34, 2.0, 'callao_crane');

    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg2.position.set(-245, 17, cz + 7);
    scene.add(leg2);
    addCollider(-245, 0, cz + 7, 2.0, 34, 2.0, 'callao_crane');

    const boom = new THREE.Mesh(new THREE.BoxGeometry(44, 2.2, 4.5), craneOrangeMat);
    boom.position.set(-262, 33, cz);
    scene.add(boom);
  });

  const atcTower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.4, 48, 12), concreteMat);
  atcTower.position.set(-238, 24, -805);
  atcTower.castShadow = true;
  scene.add(atcTower);
  addCollider(-238, 0, -805, 6.8, 48, 6.8, 'atc_tower');

  const atcCab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 4.0, 5.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 })
  );
  atcCab.position.set(-238, 49, -805);
  scene.add(atcCab);

  // Aeropuerto Jorge Chávez: pista despejada en el corredor libre entre manzanas del Callao.
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.92, metalness: 0.02 });
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(34, 270), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-130, 0.12, -850);
  runway.receiveShadow = true;
  scene.add(runway);
  const runwayEdgeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.8 });
  for (const x of [-146, -114]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 264), runwayEdgeMat);
    edge.position.set(x, 0.16, -850);
    scene.add(edge);
  }
  const runwayDashMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  for (let z = -972; z <= -728; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 8), runwayDashMat);
    dash.position.set(-130, 0.17, z);
    scene.add(dash);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(74, 36), concreteMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-130, 0.1, -704);
  apron.receiveShadow = true;
  scene.add(apron);
  const terminalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72, metalness: 0.12 });
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(42, 10, 18), terminalMat);
  terminal.position.set(-130, 5, -675);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  scene.add(terminal);
  const terminalGlass = new THREE.Mesh(new THREE.BoxGeometry(42.2, 3.2, 0.22), metroGlassMat);
  terminalGlass.position.set(-130, 5.8, -665.85);
  scene.add(terminalGlass);
  const terminalRoof = new THREE.Mesh(new THREE.BoxGeometry(44, 0.65, 20), concreteMat);
  terminalRoof.position.set(-130, 10.3, -675);
  scene.add(terminalRoof);
  const terminalSign = new THREE.Mesh(new THREE.BoxGeometry(16, 1.7, 0.35), metroSignMat);
  terminalSign.position.set(-130, 8.5, -665.6);
  scene.add(terminalSign);
  // Luces de borde y aproximación de pista, fuera del área de rodaje.
  const runwayLightMat = new THREE.MeshBasicMaterial({ color: 0xbfdbfe });
  for (let z = -970; z <= -730; z += 24) {
    for (const x of [-149, -111]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), runwayLightMat);
      light.position.set(x, 0.42, z);
      scene.add(light);
    }
  }

  // Aeronave estacionada, plataforma de embarque y zona de servicio del terminal.
  const airportPlane = new THREE.Group();
  const aircraftBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.32 });
  const aircraftAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42, metalness: 0.28 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 28, 14), aircraftBodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 2.15;
  airportPlane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.14, 4.2, 14), aircraftBodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 2.15, 16.0);
  airportPlane.add(nose);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.42, 5.2), aircraftBodyMat);
  wings.position.set(0, 1.95, -1.5);
  airportPlane.add(wings);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(12, 0.34, 3.2), aircraftAccentMat);
  tailWing.position.set(0, 3.0, -11.8);
  airportPlane.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.0, 4.2), aircraftAccentMat);
  fin.position.set(0, 3.6, -11.5);
  airportPlane.add(fin);
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.32 });
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 3.2, 12), engineMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 8.5, 1.35, -1.5);
    airportPlane.add(engine);
  }
  airportPlane.position.set(-112, 0.2, -704);
  airportPlane.rotation.y = Math.PI;
  airportPlane.name = 'avion-estacionado-aeropuerto-jorge-chavez';
  airportPlane.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(airportPlane);

  const jetBridge = new THREE.Mesh(
    new THREE.BoxGeometry(24, 2.4, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.52 })
  );
  jetBridge.position.set(-121, 3.0, -680);
  jetBridge.rotation.y = -0.18;
  scene.add(jetBridge);

  // E) Se eliminan barreras transversales y rejas con colisión para mantener libres las calzadas.

  const wireMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (let z = -780; z <= 120; z += 130) {
    if (z > -415 && z < -345) continue;
    const wire1 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire1.position.set(180, 6.2, z);
    scene.add(wire1);
    const wire2 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire2.position.set(50, 5.9, z + 3);
    scene.add(wire2);
  }

  // 12. Palm Trees (Malecón, Parque Kennedy & Parque Mayta Cápac SMP)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 });
  for (let z = -820; z <= 340; z += 45) {
    if (z > -410 && z < -350) continue;
    scene.add(createPalmTree(-288, 0, z, trunkMat, leafMat));
    if (Math.abs(z) < 35) {
      scene.add(createPalmTree(42, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(88, 0, z, trunkMat, leafMat));
    }
    if (Math.abs(z + 530) < 35) {
      scene.add(createPalmTree(30, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(100, 0, z, trunkMat, leafMat));
    }
  }

  // 13. Destructible Barrels & Props (metric 0.96 m height)
  const barrelCoords: Array<[number, number, boolean]> = [
    [-112, -50, true],
    [-115, -46, false],
    [15, -48, true],
    [118, 48, true],
    [-250, -55, true],
    [-250, 75, true],
    [245, -180, true],
    [145, 185, true],
    [-145, 205, true],
    [-320, -40, true],
    [420, -65, true],
    [-15, -480, true],
    [145, -605, true],
    [-115, -735, true],
  ];
  const props: DestructibleProp[] = barrelCoords.map(([bx, bz, explosive], idx) => {
    const by = groundHeightAt(bx, bz);
    const mesh = createBarrelModel(explosive);
    mesh.position.set(bx, by, bz);
    scene.add(mesh);
    return {
      id: idx + 1,
      mesh,
      x: bx,
      y: by,
      z: bz,
      radius: 0.45,
      hp: 35,
      explosive,
      respawnTimer: 0,
    };
  });

  // 14. Pickups
  const pickupDefs: Array<[number, number, PickupKind, string]> = [
    [45, -24, 'ammo', 'Munición Completa'],
    [85, 24, 'health', 'Botiquín +50 Salud'],
    [-130, -82, 'armor', 'Chaleco Táctico +50'],
    [-265, -20, 'weapon_shotgun', 'SPAS-86 + Cartuchos'],
    [-65, -195, 'weapon_rpg', 'Cohetes RPG-86'],
    [195, -195, 'cash', 'Botín S/ 500'],
    [-335, 10, 'armor', 'Chaleco Costa Verde'],
    [130, 130, 'ammo', 'Caja de Munición'],
    [0, 195, 'health', 'Botiquín +50 Salud'],
    [450, -68, 'weapon_rpg', 'Alijo Cerro RPG-86'],
    [65, -500, 'health', 'Botiquín Parque Mayta Cápac'],
    [-20, -595, 'cash', 'Botín Óvalo Habich S/ 500'],
    [-130, -725, 'weapon_shotgun', 'Escopeta Plaza Norte'],
    [130, -465, 'armor', 'Chaleco Av. Perú'],
  ];
  const pickups: PickupEntity[] = pickupDefs.map(([px, pz, kind, label], idx) => {
    const py = groundHeightAt(px, pz);
    const mesh = createPickupModel(kind);
    mesh.position.set(px, py, pz);
    scene.add(mesh);
    return {
      id: idx + 1,
      kind,
      label,
      mesh,
      x: px,
      y: py,
      z: pz,
      active: true,
      respawnTimer: 0,
    };
  });

  // 15. Seamless Walk-In Interiors (Human Metric 3.8 m – 4.2 m Ceilings, World-Aligned Walls, Clean Lighting)
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.72,
    metalness: 0.06,
  });
  const interiorTileMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    normalMap: textures.concreteNormal,
    roughness: 0.48,
    metalness: 0.08,
  });
  const woodCounterMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65, metalness: 0.08 });
  const bankMarbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.16 });

  INTERIOR_WALLS.forEach((w) => {
    const geo = new THREE.BoxGeometry(w.w, w.h, w.d);
    applyWorldBoxUVs(geo, w.w, w.h, w.d, 4, 4);
    const mesh = new THREE.Mesh(geo, interiorWallMat);
    mesh.position.set(w.x, w.y + w.h / 2, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  const buildInteriorShell = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    accentHex: number,
    floorMat: THREE.Material
  ) => {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.12, d - 0.5), floorMat);
    floor.position.set(cx, 0.06, cz);
    floor.receiveShadow = true;
    scene.add(floor);

    const roofGeo = new THREE.BoxGeometry(w + 0.6, 0.36, d + 0.6);
    applyWorldBoxUVs(roofGeo, w + 0.6, 0.36, d + 0.6, 6, 6);
    const roof = new THREE.Mesh(roofGeo, concreteRoofMat);
    roof.position.set(cx, h + 0.18, cz);
    roof.castShadow = true;
    scene.add(roof);

    const light = new THREE.PointLight(accentHex, isSoftwareGl ? 1.8 : 2.6, 26, 1.4);
    light.position.set(cx, h - 0.45, cz);
    scene.add(light);
    return light;
  };

  // A) Pollería & Bodega "Don Lucho" (1.05 m metric counter, h = 3.8 m)
  const bodegaLight = buildInteriorShell(24, -96, 20, 20, 3.8, 0xfef3c7, interiorTileMat);
  const bodegaCounter = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.05, 1.1), woodCounterMat);
  bodegaCounter.position.set(24, 0.525, -100);
  scene.add(bodegaCounter);
  addCollider(24, 0, -100, 9.2, 1.1, 1.1, 'interior_counter');
  const bodegaSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.55, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 })
  );
  bodegaSign.position.set(24, 3.25, -85.6);
  scene.add(bodegaSign);


  // B) JATO de San Martín de Porres, zona Av. Habich / José Granda (h = 3.8 m)
  const refugioLight = buildInteriorShell(65, -621, 20, 20, 3.8, 0xe0f2fe, woodCounterMat);
  const refugioTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 3.6), bankMarbleMat);
  refugioTable.position.set(61, 0.425, -621);
  scene.add(refugioTable);
  addCollider(61, 0, -621, 2.2, 0.9, 3.6, 'interior_table');
  const refugioSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.55, 3.8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
  );
  refugioSign.position.set(75.4, 3.25, -621);
  scene.add(refugioSign);

  // C) Banco Metropolitano (Centro Histórico, h = 4.2 m)
  const bancoLight = buildInteriorShell(284, -163, 20, 26, 4.2, 0xf8fafc, bankMarbleMat);
  const bancoCounter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 12), woodCounterMat);
  bancoCounter.position.set(285, 0.55, -163);
  scene.add(bancoCounter);
  addCollider(285, 0, -163, 1.15, 1.15, 12, 'interior_counter');
  const bancoVault = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.6, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.25 })
  );
  bancoVault.position.set(291.5, 1.3, -163);
  scene.add(bancoVault);
  addCollider(291.5, 0, -163, 2.3, 2.7, 2.9, 'bank_vault');
  const bancoSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.6, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35 })
  );
  bancoSign.position.set(273.6, 3.55, -163);
  scene.add(bancoSign);

  // Dos viviendas con interiores completos y accesibles a pie.
  const casaMirafloresLight = buildInteriorShell(-115, 205, 16, 16, 3.8, 0xfef3c7, woodCounterMat);
  const casaMirafloresBed = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 2.3), bankMarbleMat);
  casaMirafloresBed.position.set(-119, 0.35, 201);
  scene.add(casaMirafloresBed);
  const casaMirafloresTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 1.4), woodCounterMat);
  casaMirafloresTable.position.set(-111, 0.39, 208);
  scene.add(casaMirafloresTable);

  const casaCentroLight = buildInteriorShell(130, 205, 16, 16, 3.8, 0xdbeafe, interiorTileMat);
  const casaCentroSofa = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.25), woodCounterMat);
  casaCentroSofa.position.set(134, 0.43, 201);
  scene.add(casaCentroSofa);
  const casaCentroTable = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.5), bankMarbleMat);
  casaCentroTable.position.set(126, 0.36, 208);
  scene.add(casaCentroTable);

  const interiorZones: InteriorZoneDef[] = [
    {
      id: 'bodega_lucho',
      name: 'Mercado Don Lucho · Bodega y Comidas',
      kind: 'bodega',
      minX: 14,
      maxX: 34,
      minZ: -106,
      maxZ: -86,
      roofY: 3.8,
      light: bodegaLight,
    },
    {
      id: 'refugio_smp',
      name: 'JATO · San Martín de Porres',
      kind: 'refugio',
      minX: 55,
      maxX: 75,
      minZ: -631,
      maxZ: -611,
      roofY: 3.8,
      light: refugioLight,
    },
    {
      id: 'banco_centro',
      name: 'Banco Metropolitano · Centro',
      kind: 'banco',
      minX: 274,
      maxX: 294,
      minZ: -176,
      maxZ: -150,
      roofY: 4.2,
      light: bancoLight,
    },
    {
      id: 'casa_miraflores',
      name: 'Casa Familiar · Miraflores',
      kind: 'bodega',
      minX: -123,
      maxX: -107,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaMirafloresLight,
    },
    {
      id: 'casa_centro',
      name: 'Casa Urbana · Lima Centro',
      kind: 'bodega',
      minX: 122,
      maxX: 138,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaCentroLight,
    },
  ];

  // Physical Hinged Swinging Doors (Metric 2.20 m x 2.55–2.65 m double doors)
  const doorDefs: InteractiveDoorDef[] = [
    {
      id: 'door_bodega',
      interiorId: 'bodega_lucho',
      hingeX: 22.9,
      hingeY: 0,
      hingeZ: -86,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0xd97706,
      glass: true,
    },
    {
      id: 'door_refugio',
      interiorId: 'refugio_smp',
      hingeX: 63.9,
      hingeY: 0,
      hingeZ: -611,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0284c7,
      glass: false,
    },
    {
      id: 'door_banco',
      interiorId: 'banco_centro',
      hingeX: 274,
      hingeY: 0,
      hingeZ: -164.1,
      baseAngle: -Math.PI / 2,
      width: 2.2,
      height: 2.65,
      thickness: 0.14,
      color: 0x16a34a,
      glass: true,
    },
    {
      id: 'door_casa_miraflores',
      interiorId: 'casa_miraflores',
      hingeX: -116.1,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x92400e,
      glass: false,
    },
    {
      id: 'door_casa_centro',
      interiorId: 'casa_centro',
      hingeX: 128.9,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0f766e,
      glass: false,
    },
  ];

  const interiorDoors: InteractiveDoorState[] = doorDefs.map((dd) => {
    const pivot = new THREE.Group();
    pivot.position.set(dd.hingeX, dd.hingeY, dd.hingeZ);
    pivot.rotation.y = dd.baseAngle;

    const leafMat = new THREE.MeshStandardMaterial({
      color: dd.color,
      roughness: dd.glass ? 0.18 : 0.6,
      metalness: dd.glass ? 0.35 : 0.15,
      transparent: !!dd.glass,
      opacity: dd.glass ? 0.68 : 1,
    });
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(dd.width, dd.height, dd.thickness),
      leafMat
    );
    leaf.position.set(dd.width / 2, dd.height / 2, 0);
    pivot.add(leaf);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, dd.thickness + 0.1),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    handle.position.set(dd.width - 0.26, 1.05, 0);
    pivot.add(handle);

    scene.add(pivot);
    return {
      ...dd,
      pivot,
      currentAngle: 0,
      targetAngle: 0,
      isOpen: false,
    };
  });

  const lootDefs: Array<Omit<InteriorLootSpot, 'cooldown' | 'markerMesh'>> = [
    {
      id: 'loot_bodega_register',
      interiorId: 'bodega_lucho',
      kind: 'register',
      label: '[E] Robar Caja Registradora (+S/ 420)',
      x: 24,
      y: 0,
      z: -98.5,
      rewardCash: 420,
      wantedIncrease: 1,
    },
    {
      id: 'loot_refugio_stash',
      interiorId: 'refugio_smp',
      kind: 'stash',
      label: '[E] JATO SMP: Guardar partida, depositar efectivo y curar',
      x: 65,
      y: 0,
      z: -621,
      rewardCash: 0,
      wantedIncrease: 0,
    },
    {
      id: 'loot_banco_vault',
      interiorId: 'banco_centro',
      kind: 'vault',
      label: '[E] Asaltar Bóveda del Banco (+S/ 1,600)',
      x: 288.5,
      y: 0,
      z: -163,
      rewardCash: 1600,
      wantedIncrease: 3,
    },
  ];

  const interiorLootSpots: InteriorLootSpot[] = lootDefs.map((ld) => {
    const markerColor = ld.kind === 'stash' ? 0x38bdf8 : 0xfacc15;
    const markerMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: markerColor, side: THREE.DoubleSide })
    );
    markerMesh.rotation.x = -Math.PI / 2;
    markerMesh.position.set(ld.x, ld.y + 0.18, ld.z);
    scene.add(markerMesh);
    return {
      ...ld,
      cooldown: 0,
      markerMesh,
    };
  });

  // Taller Lima: punto de servicio mecánico visible en el mapa y en el mundo.
  const garageX = 130;
  const garageZ = -300;
  const garageY = groundHeightAt(garageX, garageZ);
  const garageFloor = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.18, 13),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 })
  );
  garageFloor.position.set(garageX, garageY + 0.08, garageZ);
  garageFloor.receiveShadow = true;
  scene.add(garageFloor);
  const garageFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.58, roughness: 0.38 });
  const garageRoof = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 11), garageFrameMat);
  garageRoof.position.set(garageX, garageY + 5.2, garageZ);
  garageRoof.castShadow = true;
  scene.add(garageRoof);
  for (const dx of [-7.2, 7.2]) {
    for (const dz of [-4.7, 4.7]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.1, 0.55), garageFrameMat);
      pillar.position.set(garageX + dx, garageY + 2.55, garageZ + dz);
      pillar.castShadow = true;
      scene.add(pillar);
    }
  }
  const garageSign = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 1.35, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.7, metalness: 0.3 })
  );
  garageSign.position.set(garageX, garageY + 6.2, garageZ - 5.55);
  scene.add(garageSign);
  const garageMarker = new THREE.Mesh(
    new THREE.RingGeometry(5.2, 6.3, 40),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  garageMarker.rotation.x = -Math.PI / 2;
  garageMarker.position.set(garageX, garageY + 0.22, garageZ);
  scene.add(garageMarker);
  const garageIcon = new THREE.Group();
  const iconMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const iconBarA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.32), iconMat);
  const iconBarB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.32), iconMat);
  iconBarA.position.set(garageX, garageY + 7.0, garageZ - 5.78);
  iconBarB.position.copy(iconBarA.position);
  garageIcon.add(iconBarA, iconBarB);
  scene.add(garageIcon);

  return {
    oceanMesh,
    oceanMat,
    oceanUniforms,
    skyMat,
    sunMesh,
    roadMaterials,
    lighthouseTop,
    cats,
    props,
    pickups,
    interiorZones,
    interiorDoors,
    interiorLootSpots,
    metroTrain,
    metroUndergroundTrain,
  };
}
, color: '#34d399' },
  { x: -115, z: 213, name: 'Casa Familiar · Miraflores', type: 'home', symbol: 'H', color: '#38bdf8' },
  { x: 130, z: 213, name: 'Casa Urbana · Lima Centro', type: 'home', symbol: 'H', color: '#38bdf8' },
];

export interface SpeedBumpDef {
  x: number;
  z: number;
  axis: 'x' | 'z';
}

export const SPEED_BUMPS: SpeedBumpDef[] = [
  { x: 130, z: -10, axis: 'z' },
  { x: -130, z: 25, axis: 'z' },
  { x: 260, z: -120, axis: 'z' },
  { x: -335, z: 100, axis: 'z' },
  { x: -130, z: -655, axis: 'z' },
  { x: 130, z: -780, axis: 'z' },
];

export const ROADWORK_ZONES: Array<{ x: number; z: number; radius: number; label: string }> = [
  { x: 130, z: 45, radius: 13, label: 'Desvío por Obras Línea 2' },
  { x: -130, z: -545, radius: 12, label: 'Obra Vial Av. Perú / Callao' },
];

export const RIMAC_BRIDGE_XS = [-130, 0, 130, 260];

export function isOnBridge(x: number, z: number): boolean {
  if (z < -416 || z > -344) return false;
  return RIMAC_BRIDGE_XS.some((bx) => Math.abs(x - bx) < 16);
}

export function waterSurfaceAt(x: number, z: number): number | null {
  if (x >= -432 && x <= -337) {
    const t = THREE.MathUtils.clamp((-x - 337) / 95, 0, 1);
    const halfWidth = THREE.MathUtils.lerp(29, 17, t);
    if (Math.abs(z + 380) <= halfWidth) return THREE.MathUtils.lerp(-0.1, -24.6, t);
  }
  if (x < -386) {
    return -24.6;
  }
  if (x >= -290 && x <= 405 && z >= -402 && z <= -358 && !isOnBridge(x, z)) {
    return -3.2;
  }
  return null;
}

/**
 * Continuous terrain + walkable transit infrastructure elevation:
 * - Metropolitano BRT Platforms (x in [-2.6, 2.6], z around -125 and 115):
 *   0.85 m boarding platform + 2.0 m stairs (0.17 m risers) at north/south ends.
 * - Metro Línea 2 Entrance Stairs (x in [141.5, 146.5], z in [-200, -190]):
 *   Walkable stepped descent down to -1.2 m concourse landing.
 * - Pacific Ocean seabed, Bajada Armendáriz ramp, Río Rímac channel, and Cerro stairs.
 */
export function groundHeightAt(x: number, z: number): number {
  // Muelles transitables e isla nueva: alturas coherentes con sus mallas visibles.
  if (x >= -428 && x <= -386 && z >= -225 && z <= -215) return -22.9;
  if (x >= -662 && x <= -638 && z >= -225 && z <= -215) return -22.9;
  const islandBeachR = Math.hypot((x + 760) / 100, (z + 220) / 66);
  if (islandBeachR <= 1) {
    const islandHillR = Math.hypot((x + 760) / 72, (z + 220) / 50);
    return islandHillR < 1 ? -22.9 + 4.2 * Math.sqrt(Math.max(0, 1 - islandHillR * islandHillR)) : -22.9;
  }
  if (x < -386) {
    const seaT = THREE.MathUtils.clamp((-386 - x) / 60, 0, 1);
    return -24 - seaT * 8;
  }
  if (x < -290) {
    if (x >= -338 && z >= 55 && z <= 225) {
      const t = THREE.MathUtils.clamp((z - 55) / (225 - 55), 0, 1);
      return -24 * t;
    }
    return -24;
  }
  if (x > 490) return hillHeightAt(x, z);
  if (x > 405) {
    const t = THREE.MathUtils.clamp((x - 405) / 85, 0, 1);
    return t * 14;
  }
  // La ciudad mantiene una cota peatonal continua; el cauce del Rímac es visual,
  // no un corte que haga caer al jugador o deje sectores sin piso.
  // Metropolitano Station Platforms (x in [-2.6, 2.6], z around -125 and 115)
  if (Math.abs(x) <= 2.6) {
    for (const sz of [-125, 115]) {
      const dz = Math.abs(z - sz);
      if (dz <= 15.0) return 0.85;
      if (dz <= 17.0) {
        const t = THREE.MathUtils.clamp((17.0 - dz) / 2.0, 0, 1);
        return t * 0.85;
      }
    }
  }



  return 0;
}

export function getDistrictName(x: number, z: number): string {
  if (Math.hypot((x + 760) / 100, (z + 220) / 66) <= 1) return 'Isla Costa Verde';
  if (x < -386) return 'Océano Pacífico · Costa Verde';
  const village = SIERRA_VILLAGES.find((v) => Math.hypot(v.x - x, v.z - z) < 60);
  if (village) return village.name;
  if (x > 520) return 'Sierra de Lima · Carretera de los Cerros';
  if (x > 405) return 'Cerro San Cristóbal / Laderas · Lima Norte-Este';
  if (x < -295) return 'Circuito de Playas · Costa Verde';
  if (z >= -404 && z <= -356) {
    return isOnBridge(x, z) ? 'Puente Evitamiento · Río Rímac' : 'Río Rímac · Ribera';
  }
  if (z < -404) {
    if (x < -140 && z < -695) return 'Nuevo Jorge Chávez · Callao';
    if (x < -140) return 'Puerto del Callao · Zona Logística';
    if (Math.abs(x - 65) < 55 && Math.abs(z + 530) < 55) {
      return 'Parque Mayta Cápac · S.M.P.';
    }
    if (z < -700 && x < 40) {
      return 'Plaza Norte / Panamericana Norte · Independencia';
    }
    if (z > -530) {
      return 'Av. Perú · San Martín de Porres';
    }
    return 'Av. Habich / José Granda · S.M.P.';
  }
  if (Math.abs(x) < 16 && z >= -240 && z <= 260) {
    return 'Vía Expresa · Corredor Metropolitano';
  }
  if (Math.abs(x - 65) < 55 && Math.abs(z) < 55) return 'Parque Kennedy · Miraflores';
  if (x < -130) return 'Malecón Cisneros · Miraflores';
  if (x > 215 && z >= -165 && z <= 170) return 'Gamarra / La Victoria · Metro L1';
  if (z < -110 && x > 100) return 'Cercado de Lima · Centro Histórico (Metro L2)';
  if (z < -75) return 'San Isidro Financiero · Javier Prado';
  if (z > 150) return 'Barranco Bohemio · Bajada de Baños';
  return 'Av. Larco · Miraflores';
}

export function getFactionControl(x: number, z: number): string {
  if (z < -404 && x < -140) return 'Mafias Portuarias y Carga · Callao';
  if (x > 215 && z >= -165 && z <= 170) return 'Redes de Cupos · Galerías Gamarra';
  if (x > 405 || z < -404) return 'Juntas Vecinales / Cobro de Rutas Norte';
  if (z < -75 && x <= 100) return 'Consorcio Financiero · Seguridad Privada';
  if (x < -130 || (Math.abs(x - 65) < 60 && z > -400)) return 'Serenazgo Miraflores · Vigilancia';
  return 'Control Mixto PNP / Transporte';
}

export interface WorldHandles {
  oceanMesh: THREE.Mesh;
  oceanMat: THREE.MeshStandardMaterial;
  oceanUniforms: { uTime: { value: number } };
  skyMat: THREE.MeshBasicMaterial;
  sunMesh: THREE.Mesh;
  roadMaterials: THREE.MeshStandardMaterial[];
  lighthouseTop: THREE.Group;
  cats: THREE.Group[];
  props: DestructibleProp[];
  pickups: PickupEntity[];
  interiorZones: InteriorZoneDef[];
  interiorDoors: InteractiveDoorState[];
  interiorLootSpots: InteriorLootSpot[];
  metroTrain: THREE.Group;
  metroUndergroundTrain: THREE.Group;
  ferryBoat?: THREE.Group;
}

function createPalmTree(
  x: number,
  y: number,
  z: number,
  trunkMat: THREE.Material,
  leafMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const leanX = ((Math.abs(Math.sin(x * 0.13 + z * 0.07)) - 0.5) * 0.9);
  const leanZ = ((Math.abs(Math.cos(x * 0.09 - z * 0.11)) - 0.5) * 0.9);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.35, 3.2, leanZ * 0.35),
    new THREE.Vector3(leanX * 0.85, 6.6, leanZ * 0.85),
    new THREE.Vector3(leanX, 9.5, leanZ),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.34, 10, false);
  // Subtle natural taper along height
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const vy = tPos.getY(i);
    const taper = THREE.MathUtils.lerp(1.25, 0.68, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cx = THREE.MathUtils.lerp(0, leanX, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    const cz = THREE.MathUtils.lerp(0, leanZ, THREE.MathUtils.clamp(vy / 9.5, 0, 1));
    tPos.setX(i, cx + (tPos.getX(i) - cx) * taper);
    tPos.setZ(i, cz + (tPos.getZ(i) - cz) * taper);
  }
  trunkGeo.computeVertexNormals();
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.castShadow = true;
  group.add(trunk);

  // Curved arched palm fronds
  const frondGeo = new THREE.CylinderGeometry(0.06, 0.55, 4.4, 8, 5);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = Math.max(0, fPos.getY(i) + 2.2); // 0..4.4
    const t = THREE.MathUtils.clamp(fy / 4.4, 0, 1);
    fPos.setZ(i, fPos.getZ(i) - Math.pow(t, 1.8) * 1.45);
    fPos.setX(i, fPos.getX(i) * (1.1 - t * 0.5));
  }
  fPos.needsUpdate = true;
  frondGeo.computeVertexNormals();
  frondGeo.computeBoundingSphere();

  for (let i = 0; i < 7; i++) {
    const frondPivot = new THREE.Group();
    frondPivot.position.set(leanX, 9.45, leanZ);
    frondPivot.rotation.y = (i * Math.PI * 2) / 7;
    const frond = new THREE.Mesh(frondGeo, leafMat);
    frond.position.y = 1.65;
    frond.rotation.x = 1.08;
    frond.castShadow = true;
    frondPivot.add(frond);
    group.add(frondPivot);
  }
  group.position.set(x, y, z);
  return group;
}

function createKennedyCat(x: number, z: number, colorHex: number): THREE.Group {
  const cat = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.72 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.24, 5, 10), mat);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.16;
  cat.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), mat);
  head.position.set(0, 0.28, 0.23);
  cat.add(head);
  [-0.055, 0.055].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 6), mat);
    ear.position.set(ex, 0.39, 0.22);
    cat.add(ear);
  });
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.28, 4, 8), mat);
  tail.position.set(0, 0.28, -0.24);
  tail.rotation.x = -0.65;
  cat.add(tail);
  cat.position.set(x, 0.24, z);
  cat.rotation.y = Math.random() * Math.PI * 2;
  return cat;
}

function addCollider(x: number, y: number, z: number, w: number, h: number, d: number, tag: string) {
  WORLD_COLLIDERS.push({ x, y, z, w, h, d, tag });
}

export function buildLimaWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): WorldHandles {
  WORLD_COLLIDERS.length = 0;
  const roadMaterials: THREE.MeshStandardMaterial[] = [];

  // 1. Sky Dome & Sun
  const skyGeo = new THREE.SphereGeometry(1500, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.sky,
    color: 0xffffff,
    side: THREE.BackSide,
    fog: false,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'sky';
  scene.add(sky);
  buildHills(scene, textures.grass, groundHeightAt);
  buildSierra(scene, addCollider);
  buildRiverSource(scene, textures.ocean, groundHeightAt);

  const sunGeo = new THREE.PlaneGeometry(340, 340);
  const sunMat = new THREE.MeshBasicMaterial({
    map: textures.sunDisc,
    transparent: true,
    fog: false,
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(-920, 175, -180);
  sunMesh.rotation.y = Math.PI / 2;
  scene.add(sunMesh);

  // Shared PBR Concrete & Cerro Materials with World-Aligned Box UVs + Normal/Roughness maps
  const concreteRoofMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
    metalness: 0.05,
  });

  const groundPlateauGeo1 = new THREE.BoxGeometry(720, 26, 825);
  applyWorldBoxUVs(groundPlateauGeo1, 720, 26, 825, 22, 22);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.9,
    metalness: 0.04,
  });
  const southPlateau = new THREE.Mesh(groundPlateauGeo1, groundMat);
  southPlateau.position.set(60, -13, 66.5);
  southPlateau.receiveShadow = true;
  scene.add(southPlateau);

  const groundPlateauGeo2 = new THREE.BoxGeometry(720, 26, 520);
  applyWorldBoxUVs(groundPlateauGeo2, 720, 26, 520, 22, 22);
  const smpPlateau = new THREE.Mesh(groundPlateauGeo2, groundMat);
  smpPlateau.position.set(60, -13, -674);
  smpPlateau.receiveShadow = true;
  scene.add(smpPlateau);

  // Río Rímac riverbed & sloped concrete banks
  const riverBedGeo = new THREE.BoxGeometry(715, 6, 76);
  applyWorldBoxUVs(riverBedGeo, 715, 6, 76, 16, 16);
  const riverBed = new THREE.Mesh(
    riverBedGeo,
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      map: textures.concrete,
      normalMap: textures.concreteNormal,
      roughness: 0.92,
    })
  );
  riverBed.position.set(58, -10.2, -380);
  riverBed.receiveShadow = true;
  scene.add(riverBed);

  const bankMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughnessMap: textures.concreteRoughness,
    roughness: 0.88,
  });
  // Orillas en rampa que bajan al cauce, interrumpidas en cada puente para no tapar la pista
  const bankEnds = [-297, ...RIMAC_BRIDGE_XS.flatMap((bx) => [bx - 15, bx + 15]), 413];
  for (let i = 0; i < bankEnds.length; i += 2) {
    const from = bankEnds[i];
    const width = bankEnds[i + 1] - from;
    [[-414, -400], [-346, -360]].forEach(([top, bottom]) => {
      const run = bottom - top;
      const len = Math.hypot(run, 7.2);
      const geo = new THREE.BoxGeometry(width, 0.4, len);
      applyWorldBoxUVs(geo, width, 0.4, len, 14, 14);
      const bank = new THREE.Mesh(geo, bankMat);
      bank.position.set(from + width / 2, -3.8, (top + bottom) / 2);
      bank.rotation.x = Math.sign(run) * Math.atan2(7.2, Math.abs(run));
      bank.receiveShadow = true;
      scene.add(bank);
    });
  }

  // 2b. Zona 4: Cerro Hillside Terraces & Climbable Concrete Stairs (x > 405, smoothed vertex normals)
  const cerroHillGeo = new THREE.PlaneGeometry(85, 1380, 14, 68);
  cerroHillGeo.rotateX(-Math.PI / 2);
  const cPos = cerroHillGeo.attributes.position;
  const cUv = cerroHillGeo.attributes.uv;
  for (let i = 0; i < cPos.count; i++) {
    const lx = cPos.getX(i); // -55..+55 -> world x = 405..515
    const lz = cPos.getZ(i);
    const wx = 447.5 + lx;
    const t = THREE.MathUtils.clamp((wx - 405) / 85, 0, 1);
    const ridge = (Math.sin(lz * 0.018) * 1.15 + Math.cos(lz * 0.043 + wx * 0.08) * 0.45) * Math.sin(t * Math.PI) * 0.15;
    cPos.setY(i, t * 14 + ridge);
    cUv.setXY(i, wx / 18, lz / 18);
  }
  cerroHillGeo.computeVertexNormals();
  const cerroHill = new THREE.Mesh(
    cerroHillGeo,
    new THREE.MeshStandardMaterial({
      map: textures.cerroSoil,
      normalMap: textures.cerroSoilNormal,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.95,
      metalness: 0.02,
    })
  );
  cerroHill.position.set(447.5, 0, -220);
  cerroHill.receiveShadow = true;
  scene.add(cerroHill);

  const stairMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.84,
  });
  [-590, -70, 55, 200].forEach((sz) => {
    for (let s = 0; s < 16; s++) {
      const sx = 407 + s * 5.2;
      const sy = groundHeightAt(sx, sz);
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.0, 11), stairMat);
      step.position.set(sx, sy - 0.35, sz);
      step.receiveShadow = true;
      scene.add(step);
    }
  });

  // 3. Costa Verde Cliffs (Subdivided organic coastal slope with smooth vertex normals)
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0xb8a38a,
    map: textures.cerroSoil,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.94,
  });
  const cliffGreenMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.9,
  });

  const cliffSegments: Array<[number, number]> = [
    [-440, 990],
    [360, 270],
  ];
  cliffSegments.forEach(([cz, len]) => {
    const cliffGeo = new THREE.PlaneGeometry(52, len, 10, Math.max(12, Math.round(len / 24)));
    cliffGeo.rotateX(-Math.PI / 2);
    const clPos = cliffGeo.attributes.position;
    const clUv = cliffGeo.attributes.uv;
    for (let i = 0; i < clPos.count; i++) {
      const lx = clPos.getX(i); // -26..+26 -> world x = -332..-280
      const lz = clPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 26) / 52, 0, 1);
      const smoothSlope = t * t * (3 - 2 * t);
      const strata = Math.sin(lz * 0.045 + t * 5.0) * 0.65 * Math.sin(t * Math.PI);
      // PlaneGeometry starts in XY. After rotateX(-PI/2), its local Y
      // becomes world Z and local Z becomes world Y. Set local Y to form
      // the cross-section slope in world height without distorting the cliff length.
      clPos.setY(i, 24 - smoothSlope * 24 - strata);
      clUv.setXY(i, (lx + 26) / 14, (lz + cz) / 14);
    }
    cliffGeo.computeVertexNormals();
    const cliff = new THREE.Mesh(cliffGeo, cliffMat);
    cliff.position.set(-306, 0, cz);
    cliff.receiveShadow = true;
    scene.add(cliff);

    const gGeo = new THREE.PlaneGeometry(24, len, 6, Math.max(10, Math.round(len / 28)));
    gGeo.rotateX(-Math.PI / 2);
    const gPos = gGeo.attributes.position;
    const gUv = gGeo.attributes.uv;
    for (let i = 0; i < gPos.count; i++) {
      const lx = gPos.getX(i);
      const lz = gPos.getZ(i);
      const t = THREE.MathUtils.clamp((lx + 12) / 24, 0, 1);
      // Match the cliff slope: local Y maps to world height after rotation.
      gPos.setY(i, 12 - t * 12.1 - Math.sin(lz * 0.05) * 0.35);
      gUv.setXY(i, (lx + 12) / 12, (lz + cz) / 12);
    }
    gGeo.computeVertexNormals();
    const green = new THREE.Mesh(gGeo, cliffGreenMat);
    green.position.set(-296, 0.15, cz);
    scene.add(green);
  });

  // 4. Drivable Bajada Armendáriz Ramp (y=0 at z=55 down to y=-24 at z=225)
  const rampLen = Math.hypot(170, 24);
  const rampAngle = Math.atan2(24, 170);
  const rampTex = textures.road.clone();
  rampTex.needsUpdate = true;
  rampTex.repeat.set(1, 6);
  const rampNorm = textures.roadNormal.clone();
  rampNorm.needsUpdate = true;
  rampNorm.repeat.set(1, 6);
  const rampMat = new THREE.MeshStandardMaterial({
    map: rampTex,
    normalMap: rampNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.48,
    metalness: 0.22,
  });
  roadMaterials.push(rampMat);
  const rampMesh = new THREE.Mesh(new THREE.BoxGeometry(48, 2, rampLen), rampMat);
  rampMesh.position.set(-314, -13, 140);
  rampMesh.rotation.x = rampAngle;
  rampMesh.receiveShadow = true;
  scene.add(rampMesh);

  // Realistic amber highway delineator bollards (no retro neon pink)
  const bollardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.2,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
  });
  for (let z = 65; z <= 215; z += 30) {
    const y = groundHeightAt(-314, z);
    [-335, -293].forEach((bx) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.05, 8), bollardMat);
      bollard.position.set(bx, y + 0.52, z);
      scene.add(bollard);
      addCollider(bx, y, z, 0.45, 1.1, 0.45, 'bollard');
    });
  }

  // 5. Costa Verde Beach, Seabed Slope & Pacific Ocean + Río Rímac Water
  const beachMat = new THREE.MeshStandardMaterial({
    color: 0xc2a878,
    normalMap: textures.cerroSoilNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.92,
  });
  const beach = new THREE.Mesh(new THREE.PlaneGeometry(86, 1520), beachMat);
  beach.rotation.x = -Math.PI / 2;
  beach.position.set(-343, -24, -220);
  beach.receiveShadow = true;
  scene.add(beach);

  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(72, 1520), beachMat);
  seabed.rotation.x = -Math.PI / 2;
  seabed.rotation.y = 0.13;
  seabed.position.set(-420, -28.4, -220);
  scene.add(seabed);

  const oceanUniforms = { uTime: { value: 0 } };
  const oceanGeo = new THREE.PlaneGeometry(860, 1750, 32, 52);
  const oceanMat = new THREE.MeshStandardMaterial({
    map: textures.ocean,
    roughness: 0.18,
    metalness: 0.65,
    emissive: 0x075985,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.9,
  });
  if (!isSoftwareGl) {
    oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = oceanUniforms.uTime;
      shader.vertexShader =
        `uniform float uTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          transformed.z += sin(transformed.x * 0.04 + uTime * 1.8) * 0.45 + cos(transformed.y * 0.05 + uTime * 1.3) * 0.35;`
        );
    };
  }
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(-816, -24.6, -220);
  scene.add(oceanMesh);

  const rimacWater = new THREE.Mesh(new THREE.PlaneGeometry(700, 52), oceanMat);
  rimacWater.rotation.x = -Math.PI / 2;
  rimacWater.position.set(58, -3.2, -380);
  scene.add(rimacWater);

  // 6. Circuito de Playas Highway (y = -23.85)
  const costaTex = textures.road.clone();
  costaTex.needsUpdate = true;
  costaTex.repeat.set(1, 42);
  const costaRough = textures.roadRoughness.clone();
  costaRough.needsUpdate = true;
  costaRough.repeat.set(1, 42);
  const costaNorm = textures.roadNormal.clone();
  costaNorm.needsUpdate = true;
  costaNorm.repeat.set(1, 42);
  const costaRoadMat = new THREE.MeshStandardMaterial({
    map: costaTex,
    normalMap: costaNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: costaRough,
    roughness: 0.55,
    metalness: 0.25,
  });
  roadMaterials.push(costaRoadMat);
  const costaRoad = new THREE.Mesh(new THREE.PlaneGeometry(30, 1380), costaRoadMat);
  costaRoad.rotation.x = -Math.PI / 2;
  costaRoad.position.set(-335, -23.85, -220);
  costaRoad.receiveShadow = true;
  scene.add(costaRoad);

  // Marcas viales y defensas continuas del Circuito de Playas para definir carriles.
  const costaMarkMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const costaCenterMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const costaBarrierMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.62, metalness: 0.58 });
  for (let z = -890; z <= 430; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, 7.5), costaCenterMat);
    dash.position.set(-335, -23.76, z);
    scene.add(dash);
  }
  for (const x of [-348.5, -321.5]) {
    const edgeLine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 1360), costaMarkMat);
    edgeLine.position.set(x, -23.76, -220);
    scene.add(edgeLine);
    for (let z = -890; z <= 430; z += 24) {
      const barrier = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.72, 18),
        costaBarrierMat
      );
      barrier.position.set(x, -23.32, z);
      barrier.castShadow = true;
      scene.add(barrier);
    }
  }

  // 7. Upper Lima & San Martín de Porres Avenue Grid
  const roadXCoords = [-265, -130, 0, 130, 260, 390];
  const roadZCoords = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];

  const vRoadTex = textures.road.clone();
  vRoadTex.needsUpdate = true;
  vRoadTex.repeat.set(1, 38);
  const vRoadRough = textures.roadRoughness.clone();
  vRoadRough.needsUpdate = true;
  vRoadRough.repeat.set(1, 38);
  const vRoadNorm = textures.roadNormal.clone();
  vRoadNorm.needsUpdate = true;
  vRoadNorm.repeat.set(1, 38);
  const vRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  roadMaterials.push(vRoadMat);

  roadXCoords.forEach((rx) => {
    const isBridgeAxis = RIMAC_BRIDGE_XS.includes(rx);
    if (isBridgeAxis) {
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 1320), vRoadMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(rx, 0.05, -240);
      rMesh.receiveShadow = true;
      scene.add(rMesh);

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(30, 1.4, 72),
        concreteRoofMat
      );
      deck.position.set(rx, -0.7, -380);
      deck.castShadow = true;
      deck.receiveShadow = true;
      scene.add(deck);

      [-14, 14].forEach((side) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.65, 1.15, 62),
          new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.4 })
        );
        rail.position.set(rx + side, 0.58, -380);
        scene.add(rail);
        addCollider(rx + side, 0, -380, 0.7, 1.2, 62, 'bridge_rail');
      });
    } else {
      const southPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), vRoadMat);
      southPart.rotation.x = -Math.PI / 2;
      southPart.position.set(rx, 0.05, 34);
      southPart.receiveShadow = true;
      scene.add(southPart);

      const northPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 480), vRoadMat);
      northPart.rotation.x = -Math.PI / 2;
      northPart.position.set(rx, 0.05, -654);
      northPart.receiveShadow = true;
      scene.add(northPart);
    }
  });

  const hRoadTex = textures.road.clone();
  hRoadTex.needsUpdate = true;
  hRoadTex.repeat.set(1, 24);
  const hRoadMat = new THREE.MeshStandardMaterial({
    map: hRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: vRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  roadMaterials.push(hRoadMat);

  roadZCoords.forEach((rz) => {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), hRoadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.rotation.z = Math.PI / 2;
    rMesh.position.set(80, 0.08, rz);
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  });

  // 7a. Diagonal avenues are real road surfaces, built segment-by-segment
  // from the same centerlines rendered on the pause map.
  const diagonalRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex,
    normalMap: vRoadNorm,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: vRoadRough,
    roughness: 0.78,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const diagonalSidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.92,
  });
  roadMaterials.push(diagonalRoadMat);
  DIAGONAL_AVENUES.forEach((avenue) => {
    for (let i = 0; i < avenue.length - 1; i++) {
      const [ax, az] = avenue[i];
      const [bx, bz] = avenue[i + 1];
      // Keep the new connectors on the flat urban basin; the coastal cliff,
      // river channel and Sierra retain their own terrain/road systems.
      if (ax < -285 || bx < -285 || ax > 405 || bx > 405) continue;
      if (az < -855 || bz < -855 || az > 325 || bz > 325) continue;
      const dx = bx - ax;
      const dz = bz - az;
      const length = Math.hypot(dx, dz);
      if (length < 18) continue;
      const mx = (ax + bx) * 0.5;
      const mz = (az + bz) * 0.5;
      if (mz >= -414 && mz <= -346) continue;
      const elevation = groundHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(30, 0.12, length + 3), diagonalSidewalkMat);
      shoulder.position.set(mx, elevation + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(22, 0.13, length), diagonalRoadMat);
      road.position.set(mx, elevation + 0.105, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
    }
  });

  // 7b. Carreteras de conexión a los tres pueblos serranos.
  const villageRoadMat = new THREE.MeshStandardMaterial({
    map: vRoadTex, normalMap: vRoadNorm, normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: vRoadRough, roughness: 0.78, metalness: 0.03,
  });
  const villageEdgeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 });
  roadMaterials.push(villageRoadMat);
  HILL_VILLAGE_LINKS.forEach((villageLink) => {
    const points = villageLink.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
      const y = hillHeightAt(mx, mz);
      const angle = Math.atan2(dx, dz);
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, length + 0.5), diagonalSidewalkMat);
      shoulder.position.set(mx, y + 0.035, mz);
      shoulder.rotation.y = angle;
      shoulder.receiveShadow = true;
      scene.add(shoulder);
      const road = new THREE.Mesh(new THREE.BoxGeometry(14, 0.16, length), villageRoadMat);
      road.position.set(mx, y + 0.12, mz);
      road.rotation.y = angle;
      road.receiveShadow = true;
      scene.add(road);
      for (const side of [-1, 1]) {
        const edge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, length), villageEdgeMat);
        edge.position.set(mx + Math.cos(angle) * side * 6.5, y + 0.22, mz - Math.sin(angle) * side * 6.5);
        edge.rotation.y = angle;
        scene.add(edge);
      }
    }
  });

  // 7c. Rompe-muelles (Speed bumps) across Lima & SMP streets
  const bumpMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.65 });
  SPEED_BUMPS.forEach((sb) => {
    const by = groundHeightAt(sb.x, sb.z);
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 24, 8), bumpMat);
    bump.rotation.z = Math.PI / 2;
    bump.position.set(sb.x, by + 0.08, sb.z);
    scene.add(bump);
  });

  // 7c. Dynamic Cover Walls (1.32 m metric brick walls with world-aligned UVs & normal map)
  const coverBrickMat = new THREE.MeshStandardMaterial({
    map: textures.cerroBrick,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.86,
  });
  const coverCapMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.72,
  });
  COVER_WALLS.forEach((cw) => {
    const geo = new THREE.BoxGeometry(cw.w, cw.h, cw.d);
    applyWorldBoxUVs(geo, cw.w, cw.h, cw.d, 3.2, 2.2);
    const wall = new THREE.Mesh(geo, [
      coverBrickMat,
      coverBrickMat,
      coverCapMat,
      coverCapMat,
      coverBrickMat,
      coverBrickMat,
    ]);
    wall.position.set(cw.x, cw.y + cw.h / 2, cw.z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(cw.w + 0.12, 0.12, cw.d + 0.12), coverCapMat);
    cap.position.set(cw.x, cw.y + cw.h + 0.06, cw.z);
    scene.add(cap);
  });

  // 8. Streetlamps (metric 6.2 m poles with sidewalk colliders)
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x93c5fd });
  for (let z = -820; z <= 300; z += 130) {
    if (z > -415 && z < -345) continue;
    [-145, -15, 115, 245].forEach((x) => {
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 6.2, 8), poleMat);
      pole.position.y = 3.1;
      pole.castShadow = true;
      lamp.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.14), poleMat);
      arm.position.set(0.95, 6.1, 0);
      lamp.add(arm);

      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 0.34), bulbMat);
      bulb.position.set(1.65, 5.98, 0);
      lamp.add(bulb);

      lamp.position.set(x, 0, z);
      scene.add(lamp);
      addCollider(x, 0, z, 0.55, 6.2, 0.55, 'streetlamp');
    });
  }

  // 9. Parque Kennedy (Miraflores)
  const parkGeo = new THREE.BoxGeometry(74, 0.08, 74);
  applyWorldBoxUVs(parkGeo, 74, 0.08, 74, 8, 8);
  const park = new THREE.Mesh(
    parkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  park.position.set(65, 0.04, 0);
  park.receiveShadow = true;
  scene.add(park);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    roughness: 0.78,
  });
  const pathCross1 = new THREE.Mesh(new THREE.BoxGeometry(74, 0.08, 8), stoneMat);
  pathCross1.position.set(65, 0.05, 0);
  scene.add(pathCross1);
  const pathCross2 = new THREE.Mesh(new THREE.BoxGeometry(8, 0.08, 74), stoneMat);
  pathCross2.position.set(65, 0.05, 0);
  scene.add(pathCross2);

  const fountainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 7.4, 1.1, 24),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, normalMap: textures.concreteNormal, roughness: 0.48 })
  );
  fountainBase.position.set(65, 0.65, 0);
  fountainBase.castShadow = true;
  scene.add(fountainBase);
  addCollider(65, 0, 0, 14.2, 2.5, 14.2, 'fountain_kennedy');

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(6.1, 6.1, 1.18, 24),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.12,
    })
  );
  fountainWater.position.set(65, 0.7, 0);
  scene.add(fountainWater);

  const fountainTier = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.7, 2.6, 16),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.42 })
  );
  fountainTier.position.set(65, 1.85, 0);
  scene.add(fountainTier);

  const catColors = [0xf97316, 0x334155, 0xf8fafc, 0x78350f, 0x94a3b8];
  const cats: THREE.Group[] = [];
  [
    [52, 14],
    [76, -15],
    [56, -18],
    [78, 12],
    [62, 22],
  ].forEach(([cx, cz], idx) => {
    const cat = createKennedyCat(cx, cz, catColors[idx % catColors.length]);
    scene.add(cat);
    cats.push(cat);
  });

  // 9b. San Martín de Porres Landmarks: Parque Zonal Mayta Cápac + Losa Deportiva + Óvalo Habich
  const smpParkGeo = new THREE.BoxGeometry(82, 0.08, 82);
  applyWorldBoxUVs(smpParkGeo, 82, 0.08, 82, 8, 8);
  const smpPark = new THREE.Mesh(
    smpParkGeo,
    new THREE.MeshStandardMaterial({ map: textures.grass, roughness: 0.9 })
  );
  smpPark.position.set(65, 0.04, -530);
  smpPark.receiveShadow = true;
  scene.add(smpPark);

  const losaCourt = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.08, 22),
    new THREE.MeshStandardMaterial({ color: 0x0369a1, normalMap: textures.concreteNormal, roughness: 0.65 })
  );
  losaCourt.position.set(65, 0.05, -530);
  losaCourt.receiveShadow = true;
  scene.add(losaCourt);

  const losaLines = new THREE.Mesh(
    new THREE.BoxGeometry(31, 0.09, 0.45),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  losaLines.position.set(65, 0.055, -530);
  scene.add(losaLines);

  // Óvalo Habich Roundabout & Monument (x = 0, z = -595)
  const ovaloBase = new THREE.Mesh(
    new THREE.CylinderGeometry(10.5, 11.4, 0.85, 24),
    stoneMat
  );
  ovaloBase.position.set(0, 0.42, -595);
  scene.add(ovaloBase);
  addCollider(0, 0, -595, 21.0, 14.0, 21.0, 'ovalo_habich');

  const ovaloPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 2.0, 11.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.55 })
  );
  ovaloPillar.position.set(0, 6.2, -595);
  ovaloPillar.castShadow = true;
  scene.add(ovaloPillar);

  const ovaloRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.35, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.6 })
  );
  ovaloRing.position.set(0, 12.6, -595);
  scene.add(ovaloRing);

  // 10. Faro de Miraflores
  const lighthouseGroup = new THREE.Group();
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.4, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, normalMap: textures.concreteNormal, roughness: 0.45 })
  );
  lhBase.position.y = 12;
  lhBase.castShadow = true;
  lighthouseGroup.add(lhBase);

  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(3.55, 3.9, 7, 16),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 })
  );
  lhStripe.position.y = 12;
  lighthouseGroup.add(lhStripe);

  const lighthouseTop = new THREE.Group();
  lighthouseTop.position.y = 25.8;
  const lhBulb = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 3.6, 16),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lighthouseTop.add(lhBulb);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(new THREE.ConeGeometry(16, 95, 16, 1, true), beamMat);
  beamCone.rotation.z = Math.PI / 2;
  beamCone.position.x = -48;
  lighthouseTop.add(beamCone);

  lighthouseGroup.add(lighthouseTop);
  lighthouseGroup.position.set(-285, 0, -25);
  scene.add(lighthouseGroup);
  addCollider(-285, 0, -25, 8.6, 26, 8.6, 'faro_miraflores');

  // 11. Buildings (2026 Modern + Colonial + Gamarra + Callao Port/Airport + Cerro Brick + SMP)
  // Per-face world-metric UVs + dedicated roof concrete material (zero UV stretching on rooftops)
  const hvacMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.4 });
  const parapetMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    color: 0x475569,
    roughness: 0.84,
    metalness: 0.1,
  });
  LIMA_BUILDINGS.forEach((b) => {
    const baseY = b.baseY ?? 0;
    const facadeW = b.style === 'modern' ? b.w * 0.9 : b.w;
    const facadeD = b.style === 'modern' ? b.d * 0.9 : b.d;
    const geo = new THREE.BoxGeometry(facadeW, b.h, facadeD);
    let wallMat: THREE.MeshStandardMaterial;

    if (b.style === 'colonial') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.colonialBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.78,
        metalness: 0.04,
      });
    } else if (b.style === 'cerro') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 7.5, 7.5);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.cerroBrick,
        normalMap: textures.brickNormal,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughness: 0.88,
        metalness: 0.04,
      });
    } else if (b.style === 'smp') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 16);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.smpBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.74,
        metalness: 0.08,
      });
    } else if (b.style === 'gamarra') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 18, 18);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.gamarraBuilding,
        normalMap: textures.concreteNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.68,
        metalness: 0.14,
      });
    } else if (b.style === 'port' || b.style === 'airport') {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 16, 14);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.portContainer,
        normalMap: textures.concreteNormal,
        color: b.style === 'airport' ? 0xdbeafe : 0xffffff,
        roughness: b.style === 'airport' ? 0.34 : 0.64,
        metalness: b.style === 'airport' ? 0.42 : 0.28,
      });
    } else {
      applyWorldBoxUVs(geo, b.w, b.h, b.d, 22, 32);
      wallMat = new THREE.MeshStandardMaterial({
        map: textures.modernBuilding,
        roughness: 0.24,
        metalness: 0.56,
      });
    }

    const mesh = new THREE.Mesh(geo, [
      wallMat,
      wallMat,
      concreteRoofMat,
      concreteRoofMat,
      wallMat,
      wallMat,
    ]);
    mesh.position.set(b.x, baseY + b.h / 2, b.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    if (b.style !== 'cerro') {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(facadeW + 0.12, 0.55, facadeD + 0.12), parapetMat);
      parapet.position.set(b.x, baseY + b.h - 0.28, b.z);
      scene.add(parapet);
    }

    if (b.style === 'cerro' || b.style === 'smp') {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 1.85, 10),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
      );
      tank.position.set(b.x + 3, baseY + b.h + 0.92, b.z - 2);
      scene.add(tank);
    }

    if (b.style === 'colonial') {
      const balc = new THREE.Mesh(
        new THREE.BoxGeometry(b.w + 3.2, 3.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0x3e1f0d, roughness: 0.72 })
      );
      balc.position.set(b.x, baseY + b.h * 0.56, b.z + b.d / 2 + 1.0);
      balc.castShadow = true;
      scene.add(balc);
    } else if (b.style === 'modern') {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.26, 2.8, b.d * 0.22), hvacMat);
      hvac.position.set(b.x - b.w * 0.18, baseY + b.h + 1.4, b.z + b.d * 0.14);
      scene.add(hvac);

      if (b.h >= 100) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 14, 6), hvacMat);
        spire.position.set(b.x + b.w * 0.2, baseY + b.h + 7, b.z - b.d * 0.18);
        scene.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.5, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xef4444 })
        );
        beacon.position.set(b.x + b.w * 0.2, baseY + b.h + 14.2, b.z - b.d * 0.18);
        scene.add(beacon);
      }
    }
  });

  // 11b. Lima 2026 Mass Transit & Urban Infrastructure (100% Metric & Collision-Audited)
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: textures.concreteRoughness,
    roughness: 0.85,
  });
  const metro1GreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.35 });
  const metropolitanoBlueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42, metalness: 0.28 });

  // Segregated BRT Barriers split cleanly around cross avenues (Z = -195, -65, 65, 195)
  const brtBarrierSpans: Array<[number, number]> = [
    [-255, -212],
    [-178, -82],
    [-48, 48],
    [82, 178],
    [212, 265],
  ];
  brtBarrierSpans.forEach(([zStart, zEnd]) => {
    const len = zEnd - zStart;
    const cz = (zStart + zEnd) * 0.5;
    [-7.4, 7.4].forEach((offsetX) => {
      const bGeo = new THREE.BoxGeometry(0.45, 0.72, len);
      applyWorldBoxUVs(bGeo, 0.45, 0.72, len, 4, 1);
      const segBarrier = new THREE.Mesh(bGeo, concreteMat);
      segBarrier.position.set(offsetX, 0.36, cz);
      segBarrier.castShadow = true;
      segBarrier.receiveShadow = true;
      scene.add(segBarrier);
      addCollider(offsetX, 0, cz, 0.5, 0.75, len, 'brt_barrier');
    });
  });

  // Estaciones del Metropolitano (Andén 0.85 m, Techo libre a 4.25 m = 3.40 m libres sobre el andén, Escaleras 0.17 m x 0.40 m)
  [-125, 115].forEach((sz) => {
    const platGeo = new THREE.BoxGeometry(5.2, 0.85, 30);
    applyWorldBoxUVs(platGeo, 5.2, 0.85, 30, 5, 1.5);
    const plat = new THREE.Mesh(platGeo, concreteMat);
    plat.position.set(0, 0.425, sz);
    plat.receiveShadow = true;
    scene.add(plat);

    // 5-step walkable entry stairs at North & South ends (17 cm riser, 40 cm tread)
    [-1, 1].forEach((endDir) => {
      for (let s = 0; s < 5; s++) {
        const stepH = (5 - s) * 0.17;
        const stepZ = sz + endDir * (15.2 + s * 0.40);
        const step = new THREE.Mesh(new THREE.BoxGeometry(5.2, stepH, 0.42), concreteMat);
        step.position.set(0, stepH * 0.5, stepZ);
        step.receiveShadow = true;
        scene.add(step);
      }
    });

    // Clear canopy at y = 4.45 m (underside 4.25 m -> 3.40 m / 340 cm headroom above 0.85 m platform!)
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.4, 34), metropolitanoBlueMat);
    canopy.position.set(0, 4.45, sz);
    canopy.castShadow = true;
    scene.add(canopy);

    const yellowStripe = new THREE.Mesh(
      new THREE.BoxGeometry(6.75, 0.22, 34.2),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    yellowStripe.position.set(0, 4.22, sz);
    scene.add(yellowStripe);

    // Central structural columns & turnstile pillars (with colliders)
    [-12, 0, 12].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 3.6, 10), poleMat);
      post.position.set(0, 0.85 + 1.8, sz + pz);
      post.castShadow = true;
      scene.add(post);
      addCollider(0, 0.85, sz + pz, 0.45, 3.6, 0.45, 'metropolitano_post');
    });

    // Boarding safety side rails at north/south halves (leaving center boarding bays open)
    [-2.45, 2.45].forEach((rx) => {
      [-9, 9].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 8.0), poleMat);
        rail.position.set(rx, 0.85 + 0.525, sz + rz);
        scene.add(rail);
        addCollider(rx, 0.85, sz + rz, 0.24, 1.1, 8.0, 'metropolitano_rail');
      });
    });
  });

  // B) Metro elevado Línea 1: viaducto longitudinal (x = 260, z: -480..280)
  const viaductGeo = new THREE.BoxGeometry(8.5, 1.8, 760);
  applyWorldBoxUVs(viaductGeo, 8.5, 1.8, 760, 12, 4);
  const viaductDeck = new THREE.Mesh(viaductGeo, concreteMat);
  viaductDeck.position.set(260, 14.2, -100);
  viaductDeck.castShadow = true;
  scene.add(viaductDeck);

  [-1, 1].forEach((side) => {
    const viaductRail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.9, 760), metro1GreenMat);
    viaductRail.position.set(260 + side * 4.55, 15.2, -100);
    scene.add(viaductRail);
  });

  for (let vz = -460; vz <= 260; vz += 45) {
    if (vz > -410 && vz < -350) continue;
    const pGeo = new THREE.BoxGeometry(2.4, 14.2, 2.8);
    applyWorldBoxUVs(pGeo, 2.4, 14.2, 2.8, 3, 4);
    const pier = new THREE.Mesh(pGeo, concreteMat);
    pier.position.set(260, 7.1, vz);
    pier.castShadow = true;
    scene.add(pier);
    addCollider(260, 0, vz, 2.5, 14.2, 2.9, 'metro_l1_pier');
  }

  // C) Tren urbano elevado y visible: corredor despejado, sin túnel ni rampas subterráneas.
  const metroSignMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.38, metalness: 0.35 });
  const metroGlassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.48 });
  const metroYellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.3 });
  const railDeck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.8, 760), concreteMat);
  railDeck.position.set(260, 15.5, -100);
  railDeck.receiveShadow = true;
  railDeck.castShadow = true;
  scene.add(railDeck);
  [-1.35, 1.35].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(260 + offset, 16.0, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(260, 15.93, z);
    scene.add(sleeper);
  }
  // Pórticos laterales: dejan libre el gálibo de la calzada y no añaden colisionadores.
  for (let x = 155; x <= 370; x += 43) {
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 0.9), concreteMat);
      pier.position.set(x, 3.15, -320 + side * 5.4);
      pier.castShadow = true;
      scene.add(pier);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.7, 0.9), concreteMat);
    crossBeam.position.set(x, 6.1, -320);
    scene.add(crossBeam);
  }
  // Estaciones de superficie compactas en los extremos del viaducto.
  [-430, 230].forEach((sz, idx) => {
    const platform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 8), concreteMat);
    platform.position.set(260, 0.14, sz);
    platform.receiveShadow = true;
    scene.add(platform);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(13, 0.32, 7), metroSignMat);
    canopy.position.set(260, 4.0, sz);
    scene.add(canopy);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.85, 0.16), metroYellowMat);
    sign.position.set(260, 4.75, sz + 3.65);
    scene.add(sign);
    const label = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.5, 0.12), metroSignMat);
    label.position.set(260 + (idx ? 6 : -6), 0.9, sz + 5.2);
    scene.add(label);
  });
  // Andén central de intercambio para facilitar el acceso a ambas líneas.
  const transferPlatform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.28, 10), concreteMat);
  transferPlatform.position.set(260, 0.14, -320);
  scene.add(transferPlatform);
  // Acceso central abierto: dos pilares y dintel, sin una pared sólida delante del jugador.
  const undergroundPillarGeometry = new THREE.BoxGeometry(1.1, 6.2, 1.1);
  [-5.4, 5.4].forEach((offset) => {
    const pillar = new THREE.Mesh(undergroundPillarGeometry, metroSignMat);
    pillar.position.set(130 + offset, 3.1, -320);
    pillar.castShadow = true;
    scene.add(pillar);
  });
  const undergroundHeader = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
  undergroundHeader.position.set(130, 6.0, -320);
  undergroundHeader.castShadow = true;
  scene.add(undergroundHeader);
  const undergroundBeacon = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 0.32, 0.16),
    new THREE.MeshBasicMaterial({ color: 0x5eead4 })
  );
  undergroundBeacon.position.set(130, 4.85, -319.35);
  scene.add(undergroundBeacon);
  // La interacción E activa el viaje; el marco permanece abierto y no bloquea el acceso.

  // Tren articulado: circula por encima del tráfico, sin atravesar edificios ni vehículos.
  const metroTrain = new THREE.Group();
  const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.42, roughness: 0.32 });
  const trainStripeMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.35, roughness: 0.3 });
  const trainBody = new THREE.Mesh(new THREE.BoxGeometry(21, 3.0, 3.65), trainBodyMat);
  trainBody.position.y = 1.65;
  trainBody.castShadow = true;
  metroTrain.add(trainBody);
  const trainStripe = new THREE.Mesh(new THREE.BoxGeometry(21.1, 0.52, 3.72), trainStripeMat);
  trainStripe.position.y = 1.05;
  metroTrain.add(trainStripe);
  for (const side of [-1, 1]) {
    for (let wx = -8; wx <= 8; wx += 4) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.05, 0.08), metroGlassMat);
      window.position.set(wx, 2.12, side * 1.86);
      metroTrain.add(window);
    }
    for (const dx of [-3.5, 3.5]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.15, 0.1), trainBodyMat);
      door.position.set(dx, 1.55, side * 1.88);
      metroTrain.add(door);
    }
  }
  const trainFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.7, 3.5), trainStripeMat);
  trainFront.position.set(10.55, 1.6, 0);
  metroTrain.add(trainFront);
  for (const z of [-1.05, 1.05]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    light.position.set(10.68, 1.15, z);
    metroTrain.add(light);
  }
  for (const x of [-7, 7]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 2.8), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.55 }));
    bogie.position.set(x, 0.22, 0);
    metroTrain.add(bogie);
  }
  metroTrain.position.set(260, 8.0, -320);
  metroTrain.rotation.y = Math.PI / 2;
  metroTrain.name = 'tren-urbano-elevado';
  scene.add(metroTrain);

  // E) Línea 2 subterránea: túnel, vía, estaciones y tren autónomo.
  const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x202a36, roughness: 0.96, side: THREE.BackSide });
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 760, 20, 1, true), tunnelMat);
  tunnel.rotation.x = Math.PI / 2;
  tunnel.position.set(130, -7.2, -100);
  scene.add(tunnel);
  const undergroundBed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.8, 760), concreteMat);
  undergroundBed.position.set(130, -12.1, -100);
  scene.add(undergroundBed);
  [-1.25, 1.25].forEach((offset) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 746), railMat);
    rail.position.set(130 + offset, -11.6, -100);
    scene.add(rail);
  });
  for (let z = -470; z <= 270; z += 3.2) {
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 0.34), concreteMat);
    sleeper.position.set(130, -11.72, z);
    scene.add(sleeper);
  }
  // Bocas de estación y escaleras de acceso desde la superficie.
  [-460, 260].forEach((sz) => {
    // Portales abiertos para que las entradas de estación se lean como accesos y no como muros.
    [-5.4, 5.4].forEach((offset) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7, 1.1), metroSignMat);
      post.position.set(130 + offset, 3.5, sz);
      post.castShadow = true;
      scene.add(post);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(12, 1.0, 1.2), metroSignMat);
    lintel.position.set(130, 6.7, sz);
    scene.add(lintel);
    const stair = new THREE.Mesh(new THREE.BoxGeometry(5, 0.22, 18), concreteMat);
    stair.position.set(130, -2.0, sz + (sz < 0 ? 10 : -10));
    stair.rotation.x = sz < 0 ? -0.42 : 0.42;
    scene.add(stair);
  });
  const metroUndergroundTrain = metroTrain.clone(true);
  metroUndergroundTrain.position.set(130, -11.45, -320);
  metroUndergroundTrain.rotation.y = Math.PI / 2;
  metroUndergroundTrain.name = 'tren-urbano-subterraneo';
  scene.add(metroUndergroundTrain);

  // D) Puerto del Callao (Grúas pórtico y contenedores) + Torre de Control Nuevo Jorge Chávez
  const craneOrangeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.5 });
  [-560, -640].forEach((cz) => {
    const leg1 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg1.position.set(-245, 17, cz - 7);
    scene.add(leg1);
    addCollider(-245, 0, cz - 7, 2.0, 34, 2.0, 'callao_crane');

    const leg2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 34, 1.8), craneOrangeMat);
    leg2.position.set(-245, 17, cz + 7);
    scene.add(leg2);
    addCollider(-245, 0, cz + 7, 2.0, 34, 2.0, 'callao_crane');

    const boom = new THREE.Mesh(new THREE.BoxGeometry(44, 2.2, 4.5), craneOrangeMat);
    boom.position.set(-262, 33, cz);
    scene.add(boom);
  });

  const atcTower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.4, 48, 12), concreteMat);
  atcTower.position.set(-238, 24, -805);
  atcTower.castShadow = true;
  scene.add(atcTower);
  addCollider(-238, 0, -805, 6.8, 48, 6.8, 'atc_tower');

  const atcCab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 4.0, 5.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.8 })
  );
  atcCab.position.set(-238, 49, -805);
  scene.add(atcCab);

  // Aeropuerto Jorge Chávez: pista despejada en el corredor libre entre manzanas del Callao.
  const runwayMat = new THREE.MeshStandardMaterial({ color: 0x343a40, roughness: 0.92, metalness: 0.02 });
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(34, 270), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(-130, 0.12, -850);
  runway.receiveShadow = true;
  scene.add(runway);
  const runwayEdgeMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.8 });
  for (const x of [-146, -114]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 264), runwayEdgeMat);
    edge.position.set(x, 0.16, -850);
    scene.add(edge);
  }
  const runwayDashMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });
  for (let z = -972; z <= -728; z += 18) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 8), runwayDashMat);
    dash.position.set(-130, 0.17, z);
    scene.add(dash);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(74, 36), concreteMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(-130, 0.1, -704);
  apron.receiveShadow = true;
  scene.add(apron);
  const terminalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72, metalness: 0.12 });
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(42, 10, 18), terminalMat);
  terminal.position.set(-130, 5, -675);
  terminal.castShadow = true;
  terminal.receiveShadow = true;
  scene.add(terminal);
  const terminalGlass = new THREE.Mesh(new THREE.BoxGeometry(42.2, 3.2, 0.22), metroGlassMat);
  terminalGlass.position.set(-130, 5.8, -665.85);
  scene.add(terminalGlass);
  const terminalRoof = new THREE.Mesh(new THREE.BoxGeometry(44, 0.65, 20), concreteMat);
  terminalRoof.position.set(-130, 10.3, -675);
  scene.add(terminalRoof);
  const terminalSign = new THREE.Mesh(new THREE.BoxGeometry(16, 1.7, 0.35), metroSignMat);
  terminalSign.position.set(-130, 8.5, -665.6);
  scene.add(terminalSign);
  // Luces de borde y aproximación de pista, fuera del área de rodaje.
  const runwayLightMat = new THREE.MeshBasicMaterial({ color: 0xbfdbfe });
  for (let z = -970; z <= -730; z += 24) {
    for (const x of [-149, -111]) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), runwayLightMat);
      light.position.set(x, 0.42, z);
      scene.add(light);
    }
  }

  // Aeronave estacionada, plataforma de embarque y zona de servicio del terminal.
  const airportPlane = new THREE.Group();
  const aircraftBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.32 });
  const aircraftAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42, metalness: 0.28 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 28, 14), aircraftBodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 2.15;
  airportPlane.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.14, 4.2, 14), aircraftBodyMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 2.15, 16.0);
  airportPlane.add(nose);
  const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.42, 5.2), aircraftBodyMat);
  wings.position.set(0, 1.95, -1.5);
  airportPlane.add(wings);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(12, 0.34, 3.2), aircraftAccentMat);
  tailWing.position.set(0, 3.0, -11.8);
  airportPlane.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.0, 4.2), aircraftAccentMat);
  fin.position.set(0, 3.6, -11.5);
  airportPlane.add(fin);
  const engineMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.72, roughness: 0.32 });
  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 3.2, 12), engineMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(side * 8.5, 1.35, -1.5);
    airportPlane.add(engine);
  }
  airportPlane.position.set(-112, 0.2, -704);
  airportPlane.rotation.y = Math.PI;
  airportPlane.name = 'avion-estacionado-aeropuerto-jorge-chavez';
  airportPlane.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  scene.add(airportPlane);

  const jetBridge = new THREE.Mesh(
    new THREE.BoxGeometry(24, 2.4, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.52 })
  );
  jetBridge.position.set(-121, 3.0, -680);
  jetBridge.rotation.y = -0.18;
  scene.add(jetBridge);

  // E) Se eliminan barreras transversales y rejas con colisión para mantener libres las calzadas.

  const wireMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (let z = -780; z <= 120; z += 130) {
    if (z > -415 && z < -345) continue;
    const wire1 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire1.position.set(180, 6.2, z);
    scene.add(wire1);
    const wire2 = new THREE.Mesh(new THREE.BoxGeometry(130, 0.06, 0.06), wireMat);
    wire2.position.set(50, 5.9, z + 3);
    scene.add(wire2);
  }

  // 12. Palm Trees (Malecón, Parque Kennedy & Parque Mayta Cápac SMP)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 });
  for (let z = -820; z <= 340; z += 45) {
    if (z > -410 && z < -350) continue;
    scene.add(createPalmTree(-288, 0, z, trunkMat, leafMat));
    if (Math.abs(z) < 35) {
      scene.add(createPalmTree(42, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(88, 0, z, trunkMat, leafMat));
    }
    if (Math.abs(z + 530) < 35) {
      scene.add(createPalmTree(30, 0, z, trunkMat, leafMat));
      scene.add(createPalmTree(100, 0, z, trunkMat, leafMat));
    }
  }

  // 13. Destructible Barrels & Props (metric 0.96 m height)
  const barrelCoords: Array<[number, number, boolean]> = [
    [-112, -50, true],
    [-115, -46, false],
    [15, -48, true],
    [118, 48, true],
    [-250, -55, true],
    [-250, 75, true],
    [245, -180, true],
    [145, 185, true],
    [-145, 205, true],
    [-320, -40, true],
    [420, -65, true],
    [-15, -480, true],
    [145, -605, true],
    [-115, -735, true],
  ];
  const props: DestructibleProp[] = barrelCoords.map(([bx, bz, explosive], idx) => {
    const by = groundHeightAt(bx, bz);
    const mesh = createBarrelModel(explosive);
    mesh.position.set(bx, by, bz);
    scene.add(mesh);
    return {
      id: idx + 1,
      mesh,
      x: bx,
      y: by,
      z: bz,
      radius: 0.45,
      hp: 35,
      explosive,
      respawnTimer: 0,
    };
  });

  // 14. Pickups
  const pickupDefs: Array<[number, number, PickupKind, string]> = [
    [45, -24, 'ammo', 'Munición Completa'],
    [85, 24, 'health', 'Botiquín +50 Salud'],
    [-130, -82, 'armor', 'Chaleco Táctico +50'],
    [-265, -20, 'weapon_shotgun', 'SPAS-86 + Cartuchos'],
    [-65, -195, 'weapon_rpg', 'Cohetes RPG-86'],
    [195, -195, 'cash', 'Botín S/ 500'],
    [-335, 10, 'armor', 'Chaleco Costa Verde'],
    [130, 130, 'ammo', 'Caja de Munición'],
    [0, 195, 'health', 'Botiquín +50 Salud'],
    [450, -68, 'weapon_rpg', 'Alijo Cerro RPG-86'],
    [65, -500, 'health', 'Botiquín Parque Mayta Cápac'],
    [-20, -595, 'cash', 'Botín Óvalo Habich S/ 500'],
    [-130, -725, 'weapon_shotgun', 'Escopeta Plaza Norte'],
    [130, -465, 'armor', 'Chaleco Av. Perú'],
  ];
  const pickups: PickupEntity[] = pickupDefs.map(([px, pz, kind, label], idx) => {
    const py = groundHeightAt(px, pz);
    const mesh = createPickupModel(kind);
    mesh.position.set(px, py, pz);
    scene.add(mesh);
    return {
      id: idx + 1,
      kind,
      label,
      mesh,
      x: px,
      y: py,
      z: pz,
      active: true,
      respawnTimer: 0,
    };
  });

  // 15. Seamless Walk-In Interiors (Human Metric 3.8 m – 4.2 m Ceilings, World-Aligned Walls, Clean Lighting)
  const interiorWallMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    map: textures.concrete,
    normalMap: textures.concreteNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.72,
    metalness: 0.06,
  });
  const interiorTileMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    normalMap: textures.concreteNormal,
    roughness: 0.48,
    metalness: 0.08,
  });
  const woodCounterMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65, metalness: 0.08 });
  const bankMarbleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.16 });

  INTERIOR_WALLS.forEach((w) => {
    const geo = new THREE.BoxGeometry(w.w, w.h, w.d);
    applyWorldBoxUVs(geo, w.w, w.h, w.d, 4, 4);
    const mesh = new THREE.Mesh(geo, interiorWallMat);
    mesh.position.set(w.x, w.y + w.h / 2, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  });

  const buildInteriorShell = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    accentHex: number,
    floorMat: THREE.Material
  ) => {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 0.5, 0.12, d - 0.5), floorMat);
    floor.position.set(cx, 0.06, cz);
    floor.receiveShadow = true;
    scene.add(floor);

    const roofGeo = new THREE.BoxGeometry(w + 0.6, 0.36, d + 0.6);
    applyWorldBoxUVs(roofGeo, w + 0.6, 0.36, d + 0.6, 6, 6);
    const roof = new THREE.Mesh(roofGeo, concreteRoofMat);
    roof.position.set(cx, h + 0.18, cz);
    roof.castShadow = true;
    scene.add(roof);

    const light = new THREE.PointLight(accentHex, isSoftwareGl ? 1.8 : 2.6, 26, 1.4);
    light.position.set(cx, h - 0.45, cz);
    scene.add(light);
    return light;
  };

  // A) Pollería & Bodega "Don Lucho" (1.05 m metric counter, h = 3.8 m)
  const bodegaLight = buildInteriorShell(24, -96, 20, 20, 3.8, 0xfef3c7, interiorTileMat);
  const bodegaCounter = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.05, 1.1), woodCounterMat);
  bodegaCounter.position.set(24, 0.525, -100);
  scene.add(bodegaCounter);
  addCollider(24, 0, -100, 9.2, 1.1, 1.1, 'interior_counter');
  const bodegaSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.55, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4 })
  );
  bodegaSign.position.set(24, 3.25, -85.6);
  scene.add(bodegaSign);


  // B) JATO de San Martín de Porres, zona Av. Habich / José Granda (h = 3.8 m)
  const refugioLight = buildInteriorShell(65, -621, 20, 20, 3.8, 0xe0f2fe, woodCounterMat);
  const refugioTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 3.6), bankMarbleMat);
  refugioTable.position.set(61, 0.425, -621);
  scene.add(refugioTable);
  addCollider(61, 0, -621, 2.2, 0.9, 3.6, 'interior_table');
  const refugioSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.55, 3.8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
  );
  refugioSign.position.set(75.4, 3.25, -621);
  scene.add(refugioSign);

  // C) Banco Metropolitano (Centro Histórico, h = 4.2 m)
  const bancoLight = buildInteriorShell(284, -163, 20, 26, 4.2, 0xf8fafc, bankMarbleMat);
  const bancoCounter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 12), woodCounterMat);
  bancoCounter.position.set(285, 0.55, -163);
  scene.add(bancoCounter);
  addCollider(285, 0, -163, 1.15, 1.15, 12, 'interior_counter');
  const bancoVault = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 2.6, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.9, roughness: 0.25 })
  );
  bancoVault.position.set(291.5, 1.3, -163);
  scene.add(bancoVault);
  addCollider(291.5, 0, -163, 2.3, 2.7, 2.9, 'bank_vault');
  const bancoSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.6, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.35 })
  );
  bancoSign.position.set(273.6, 3.55, -163);
  scene.add(bancoSign);

  // Dos viviendas con interiores completos y accesibles a pie.
  const casaMirafloresLight = buildInteriorShell(-115, 205, 16, 16, 3.8, 0xfef3c7, woodCounterMat);
  const casaMirafloresBed = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 2.3), bankMarbleMat);
  casaMirafloresBed.position.set(-119, 0.35, 201);
  scene.add(casaMirafloresBed);
  const casaMirafloresTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 1.4), woodCounterMat);
  casaMirafloresTable.position.set(-111, 0.39, 208);
  scene.add(casaMirafloresTable);

  const casaCentroLight = buildInteriorShell(130, 205, 16, 16, 3.8, 0xdbeafe, interiorTileMat);
  const casaCentroSofa = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.25), woodCounterMat);
  casaCentroSofa.position.set(134, 0.43, 201);
  scene.add(casaCentroSofa);
  const casaCentroTable = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.5), bankMarbleMat);
  casaCentroTable.position.set(126, 0.36, 208);
  scene.add(casaCentroTable);

  const interiorZones: InteriorZoneDef[] = [
    {
      id: 'bodega_lucho',
      name: 'Mercado Don Lucho · Bodega y Comidas',
      kind: 'bodega',
      minX: 14,
      maxX: 34,
      minZ: -106,
      maxZ: -86,
      roofY: 3.8,
      light: bodegaLight,
    },
    {
      id: 'refugio_smp',
      name: 'JATO · San Martín de Porres',
      kind: 'refugio',
      minX: 55,
      maxX: 75,
      minZ: -631,
      maxZ: -611,
      roofY: 3.8,
      light: refugioLight,
    },
    {
      id: 'banco_centro',
      name: 'Banco Metropolitano · Centro',
      kind: 'banco',
      minX: 274,
      maxX: 294,
      minZ: -176,
      maxZ: -150,
      roofY: 4.2,
      light: bancoLight,
    },
    {
      id: 'casa_miraflores',
      name: 'Casa Familiar · Miraflores',
      kind: 'bodega',
      minX: -123,
      maxX: -107,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaMirafloresLight,
    },
    {
      id: 'casa_centro',
      name: 'Casa Urbana · Lima Centro',
      kind: 'bodega',
      minX: 122,
      maxX: 138,
      minZ: 197,
      maxZ: 213,
      roofY: 3.8,
      light: casaCentroLight,
    },
  ];

  // Physical Hinged Swinging Doors (Metric 2.20 m x 2.55–2.65 m double doors)
  const doorDefs: InteractiveDoorDef[] = [
    {
      id: 'door_bodega',
      interiorId: 'bodega_lucho',
      hingeX: 22.9,
      hingeY: 0,
      hingeZ: -86,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0xd97706,
      glass: true,
    },
    {
      id: 'door_refugio',
      interiorId: 'refugio_smp',
      hingeX: 63.9,
      hingeY: 0,
      hingeZ: -611,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0284c7,
      glass: false,
    },
    {
      id: 'door_banco',
      interiorId: 'banco_centro',
      hingeX: 274,
      hingeY: 0,
      hingeZ: -164.1,
      baseAngle: -Math.PI / 2,
      width: 2.2,
      height: 2.65,
      thickness: 0.14,
      color: 0x16a34a,
      glass: true,
    },
    {
      id: 'door_casa_miraflores',
      interiorId: 'casa_miraflores',
      hingeX: -116.1,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x92400e,
      glass: false,
    },
    {
      id: 'door_casa_centro',
      interiorId: 'casa_centro',
      hingeX: 128.9,
      hingeY: 0,
      hingeZ: 213,
      baseAngle: 0,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0f766e,
      glass: false,
    },
  ];

  const interiorDoors: InteractiveDoorState[] = doorDefs.map((dd) => {
    const pivot = new THREE.Group();
    pivot.position.set(dd.hingeX, dd.hingeY, dd.hingeZ);
    pivot.rotation.y = dd.baseAngle;

    const leafMat = new THREE.MeshStandardMaterial({
      color: dd.color,
      roughness: dd.glass ? 0.18 : 0.6,
      metalness: dd.glass ? 0.35 : 0.15,
      transparent: !!dd.glass,
      opacity: dd.glass ? 0.68 : 1,
    });
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(dd.width, dd.height, dd.thickness),
      leafMat
    );
    leaf.position.set(dd.width / 2, dd.height / 2, 0);
    pivot.add(leaf);

    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.28, dd.thickness + 0.1),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    handle.position.set(dd.width - 0.26, 1.05, 0);
    pivot.add(handle);

    scene.add(pivot);
    return {
      ...dd,
      pivot,
      currentAngle: 0,
      targetAngle: 0,
      isOpen: false,
    };
  });

  const lootDefs: Array<Omit<InteriorLootSpot, 'cooldown' | 'markerMesh'>> = [
    {
      id: 'loot_bodega_register',
      interiorId: 'bodega_lucho',
      kind: 'register',
      label: '[E] Robar Caja Registradora (+S/ 420)',
      x: 24,
      y: 0,
      z: -98.5,
      rewardCash: 420,
      wantedIncrease: 1,
    },
    {
      id: 'loot_refugio_stash',
      interiorId: 'refugio_smp',
      kind: 'stash',
      label: '[E] JATO SMP: Guardar partida, depositar efectivo y curar',
      x: 65,
      y: 0,
      z: -621,
      rewardCash: 0,
      wantedIncrease: 0,
    },
    {
      id: 'loot_banco_vault',
      interiorId: 'banco_centro',
      kind: 'vault',
      label: '[E] Asaltar Bóveda del Banco (+S/ 1,600)',
      x: 288.5,
      y: 0,
      z: -163,
      rewardCash: 1600,
      wantedIncrease: 3,
    },
  ];

  const interiorLootSpots: InteriorLootSpot[] = lootDefs.map((ld) => {
    const markerColor = ld.kind === 'stash' ? 0x38bdf8 : 0xfacc15;
    const markerMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.95, 24),
      new THREE.MeshBasicMaterial({ color: markerColor, side: THREE.DoubleSide })
    );
    markerMesh.rotation.x = -Math.PI / 2;
    markerMesh.position.set(ld.x, ld.y + 0.18, ld.z);
    scene.add(markerMesh);
    return {
      ...ld,
      cooldown: 0,
      markerMesh,
    };
  });

  // Taller Lima: punto de servicio mecánico visible en el mapa y en el mundo.
  const garageX = 130;
  const garageZ = -300;
  const garageY = groundHeightAt(garageX, garageZ);
  const garageFloor = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.18, 13),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 })
  );
  garageFloor.position.set(garageX, garageY + 0.08, garageZ);
  garageFloor.receiveShadow = true;
  scene.add(garageFloor);
  const garageFrameMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.58, roughness: 0.38 });
  const garageRoof = new THREE.Mesh(new THREE.BoxGeometry(16, 0.55, 11), garageFrameMat);
  garageRoof.position.set(garageX, garageY + 5.2, garageZ);
  garageRoof.castShadow = true;
  scene.add(garageRoof);
  for (const dx of [-7.2, 7.2]) {
    for (const dz of [-4.7, 4.7]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.1, 0.55), garageFrameMat);
      pillar.position.set(garageX + dx, garageY + 2.55, garageZ + dz);
      pillar.castShadow = true;
      scene.add(pillar);
    }
  }
  const garageSign = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 1.35, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.7, metalness: 0.3 })
  );
  garageSign.position.set(garageX, garageY + 6.2, garageZ - 5.55);
  scene.add(garageSign);
  const garageMarker = new THREE.Mesh(
    new THREE.RingGeometry(5.2, 6.3, 40),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.88 })
  );
  garageMarker.rotation.x = -Math.PI / 2;
  garageMarker.position.set(garageX, garageY + 0.22, garageZ);
  scene.add(garageMarker);
  const garageIcon = new THREE.Group();
  const iconMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const iconBarA = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.32), iconMat);
  const iconBarB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.32), iconMat);
  iconBarA.position.set(garageX, garageY + 7.0, garageZ - 5.78);
  iconBarB.position.copy(iconBarA.position);
  garageIcon.add(iconBarA, iconBarB);
  scene.add(garageIcon);

  return {
    oceanMesh,
    oceanMat,
    oceanUniforms,
    skyMat,
    sunMesh,
    roadMaterials,
    lighthouseTop,
    cats,
    props,
    pickups,
    interiorZones,
    interiorDoors,
    interiorLootSpots,
    metroTrain,
    metroUndergroundTrain,
  };
}
