import { inStuntPark, stuntHeightAt } from './stuntPark';
import * as THREE from 'three';
import { ARM, armendarizNearest } from './armendariz';
import { buildSierra, SIERRA_VILLAGES } from './sierra';
import { buildRiverSource } from './river';
import { buildHills, hillHeightAt, roadDistanceAt, HILL_VILLAGE_LINKS } from './terrain';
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
export function applyWorldBoxUVs(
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

export type MissionVenueStyle = 'mall' | 'workshop' | 'gallery' | 'textile' | 'restaurant' | 'warehouse' | 'hangar' | 'office' | 'apartment' | 'station' | 'sierraHome';
export interface MissionInteriorVenue {
  id: string; name: string; x: number; z: number; w: number; d: number; h: number;
  style: MissionVenueStyle; color: number;
}
export const MISSION_INTERIOR_VENUES: MissionInteriorVenue[] = [
    { id: 'gran_mall', name: 'Gran Mall Nueva Lima', x: -197.5, z: -790, w: 76, d: 54, h: 10, style: 'mall', color: 0xdb2777 },
    { id: 'taller_lima_interior', name: 'Taller Lima', x: 130, z: -300, w: 22, d: 18, h: 6, style: 'workshop', color: 0x7c3aed },
    { id: 'taller_chacal', name: 'Taller de Chacal · San Pedro', x: 1020, z: -420, w: 30, d: 22, h: 6, style: 'workshop', color: 0xb45309 },
    { id: 'cevicheria_muelle', name: 'Cevichería El Muelle · Isla Costa Verde', x: -760, z: -220, w: 26, d: 20, h: 5, style: 'restaurant', color: 0x0e7490 },
    { id: 'galerias_gamarra', name: 'Galerías Gamarra', x: 295, z: 112, w: 30, d: 24, h: 7, style: 'gallery', color: 0x9333ea },
    { id: 'taller_textil_gamarra', name: 'Taller Textil · Gamarra', x: 350, z: 150, w: 20, d: 18, h: 5, style: 'textile', color: 0x9a3412 },
    { id: 'almacen_puerto', name: 'Almacén Portuario · Callao', x: -195, z: -545, w: 30, d: 24, h: 11, style: 'warehouse', color: 0x475569 },
    { id: 'mercado_san_martin', name: 'Mercado San Martín', x: 65, z: -660, w: 54, d: 42, h: 6.4, style: 'gallery', color: 0x9f2727 },
    { id: 'almacen_santa_rosa', name: 'Depósito de Villa Santa Rosa', x: 1368, z: -278, w: 26, d: 22, h: 7, style: 'warehouse', color: 0x92400e },
    { id: 'hangar_privado', name: 'Hangar de Vuelos Privados · Jorge Chávez', x: -195, z: -982, w: 34, d: 26, h: 9, style: 'hangar', color: 0x1d4ed8 },
    { id: 'torre_javier_prado', name: 'Torre Corporativa y Financiera · Javier Prado', x: 0, z: -195, w: 34, d: 32, h: 72, style: 'office', color: 0x0369a1 },
    // Parcela residencial del Malecón, retirada del corredor vial de Costa Verde (eje x=-335).
    { id: 'departamento_malecon', name: 'Departamento · Malecón Cisneros', x: -235, z: -88, w: 24, d: 20, h: 5, style: 'apartment', color: 0x0f766e },
    { id: 'estacion_central', name: 'Metro L3 · Estación Central', x: 195, z: -260, w: 28, d: 22, h: 6, style: 'station', color: 0x1d4ed8 },
    { id: 'estacion_lima_este', name: 'Metro L3 · Lima Este', x: 402, z: -236, w: 26, d: 20, h: 5, style: 'station', color: 0x1d4ed8 },
    { id: 'estacion_san_pedro', name: 'Metro L3 · San Pedro', x: 1040, z: -345, w: 36, d: 28, h: 7, style: 'station', color: 0x1d4ed8 },
    { id: 'estacion_villa_santa_rosa', name: 'Metro L3 · Villa Santa Rosa', x: 1450, z: -45, w: 34, d: 26, h: 7, style: 'station', color: 0x1d4ed8 },
    { id: 'estacion_la_huerta', name: 'Metro L3 · Anexo La Huerta', x: 1260, z: -95, w: 34, d: 26, h: 6, style: 'station', color: 0x1d4ed8 },
    { id: 'casa_santa_rosa', name: 'Casa de Villa Santa Rosa', x: 1428, z: -214, w: 16, d: 14, h: 5, style: 'sierraHome', color: 0x92400e },
  ];

export const GAMARRA_SHOP_INTERIORS = [
  { id: 'gamarra_shop_1', name: 'Urban Lima Sport', x: 325, frontZ: 29.1, width: 10, depth: 8.5, color: 0x1d4ed8, shop: 'urbano' as const },
  { id: 'gamarra_shop_2', name: 'Textiles Gamarra', x: 325, frontZ: 159.1, width: 10, depth: 8.5, color: 0x9a3412, shop: 'barrio' as const },
  { id: 'gamarra_shop_3', name: 'Moda La Victoria', x: 195, frontZ: 28.1, width: 10, depth: 8.5, color: 0x0f766e, shop: 'elegante' as const },
];

export const LIMA_BUILDINGS: BuildingDef[] = [
  // Zona 2: Centro Histórico + Gamarra / La Victoria (Casonas Republicanas & Galerías Comerciales)
  // Estación Central se construye como interior transitable en missionVenues.
  { x: 195, z: -130, w: 62, d: 48, h: 16, color: 0xd8bd91, neon: 0xfef3c7, style: 'colonial' },
  { x: 325, z: -260, w: 54, d: 54, h: 16, color: 0xd8bd91, neon: 0xfacc15, style: 'colonial' },
  { x: 325, z: -130, w: 46, d: 56, h: 18, color: 0xb58a5a, neon: 0xf59e0b, style: 'gamarra' },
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
  { x: 65, z: -130, w: 46, d: 56, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },
  { x: 65, z: 130, w: 54, d: 54, h: 31, color: 0xc5c0b5, neon: 0xf59e0b, style: 'modern' },
  { x: 65, z: 260, w: 58, d: 52, h: 31, color: 0xc5c0b5, neon: 0xe2e8f0, style: 'modern' },
  { x: 195, z: 0, w: 56, d: 54, h: 18, color: 0xb58a5a, neon: 0xf59e0b, style: 'gamarra' },
  { x: 195, z: 130, w: 54, d: 52, h: 16, color: 0xd8bd91, neon: 0xfacc15, style: 'colonial' },
  { x: 195, z: 260, w: 58, d: 54, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },
  { x: 325, z: 130, w: 52, d: 56, h: 18, color: 0xb58a5a, neon: 0xf97316, style: 'gamarra' },
  { x: -195, z: -260, w: 60, d: 60, h: 31, color: 0xc5c0b5, neon: 0x38bdf8, style: 'modern' },

  // Zona 3b: Cerros y Laderas (Autoconstrucción progresiva de ladrillo y concreto)
  { x: 470, z: -228, w: 22, d: 24, h: 14, color: 0xa84e32, neon: 0xf59e0b, style: 'cerro', baseY: 5 },
  { x: 432, z: -120, w: 24, d: 26, h: 14, color: 0xa84e32, neon: 0x38bdf8, style: 'cerro', baseY: 5 },
  { x: 432, z: 20, w: 24, d: 24, h: 14, color: 0xa84e32, neon: 0xf59e0b, style: 'cerro', baseY: 5 },
  { x: 432, z: 150, w: 22, d: 26, h: 14, color: 0xa84e32, neon: 0xfacc15, style: 'cerro', baseY: 5 },
  { x: 472, z: -160, w: 26, d: 28, h: 14, color: 0xa84e32, neon: 0x38bdf8, style: 'cerro', baseY: 12 },
  { x: 472, z: -40, w: 26, d: 28, h: 14, color: 0xa84e32, neon: 0xf97316, style: 'cerro', baseY: 12 },
  { x: 472, z: 95, w: 26, d: 28, h: 14, color: 0xa84e32, neon: 0xfacc15, style: 'cerro', baseY: 12 },
  { x: 432, z: -540, w: 24, d: 24, h: 14, color: 0xa84e32, neon: 0xf59e0b, style: 'cerro', baseY: 5 },
  { x: 432, z: -690, w: 24, d: 26, h: 14, color: 0xa84e32, neon: 0x38bdf8, style: 'cerro', baseY: 5 },

  // Zona 4: Callao Puerto & Nuevo Terminal Jorge Chávez (Noroeste)
  // Retirado: este pabellón portuario azul se superponía al almacén principal.
  { x: -195, z: -660, w: 58, d: 52, h: 14, color: 0x9ca7ad, neon: 0x38bdf8, style: 'port' },

  // Hospital Metropolitano de Lima Norte: manzana libre entre las avenidas del sector.
    // Zona 3: Lima Norte / S.M.P. / Independencia (Av. Perú, Habich, Tomás Valle y Plaza Norte)
  { x: -65, z: -530, w: 56, d: 52, h: 13, color: 0xc7b79b, neon: 0x38bdf8, style: 'smp' },
  // Hospital Metropolitano: cuerpo principal (el resto lo construye missionLandmarks.ts).
  { x: 195, z: -535, w: 76, d: 24, h: 15, color: 0xf1f5f9, neon: 0xdc2626, style: 'modern' },
  { x: 325, z: -530, w: 52, d: 52, h: 14, color: 0xa84e32, neon: 0xfacc15, style: 'cerro' },

  // Corredor Av. José Granda / Habich
  { x: -65, z: -660, w: 54, d: 52, h: 13, color: 0xc7b79b, neon: 0xf97316, style: 'smp' },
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
  { x: -141, y: 0, z: -90, w: 0.9, h: 1.32, d: 10.5 },
  { x: 141, y: 0, z: 95, w: 0.9, h: 1.32, d: 10.5 },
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
  { x: -107, y: 0, z: 214, w: 16, h: 3.8, d: 0.45 },
  { x: -115, y: 0, z: 222, w: 0.45, h: 3.8, d: 16 },
  { x: -99, y: 0, z: 222, w: 0.45, h: 3.8, d: 16 },
  { x: -112.5, y: 0, z: 230, w: 9, h: 3.8, d: 0.45 },
  { x: -101.5, y: 0, z: 230, w: 9, h: 3.8, d: 0.45 },
  { x: -107, y: 2.55, z: 230, w: 2.2, h: 1.25, d: 0.45 },

  // 5. Casa urbana Lima Centro: segundo interior residencial explorable.
  { x: 215, y: 0, z: 214, w: 16, h: 3.8, d: 0.45 },
  { x: 207, y: 0, z: 222, w: 0.45, h: 3.8, d: 16 },
  { x: 223, y: 0, z: 222, w: 0.45, h: 3.8, d: 16 },
  { x: 210.5, y: 0, z: 230, w: 7, h: 3.8, d: 0.45 },
  { x: 219.5, y: 0, z: 230, w: 7, h: 3.8, d: 0.45 },
  { x: 215, y: 2.55, z: 230, w: 2.2, h: 1.25, d: 0.45 },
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
  { x: 65, z: -660, name: 'Mercado San Martín', type: 'market', symbol: 'M', color: '#f59e0b' },
  { x: 130, z: -300, name: 'Taller Lima · Reparación', type: 'workshop', symbol: 'T', color: '#a78bfa' },
  { x: 274, z: -163, name: 'Banco Metropolitano', type: 'bank', symbol: '$', color: '#34d399' },
  { x: -107, z: 230, name: 'Casa Familiar · Miraflores', type: 'home', symbol: 'H', color: '#38bdf8' },
  { x: 215, z: 230, name: 'Casa Urbana · Lima Centro', type: 'home', symbol: 'H', color: '#38bdf8' },
  { x: -197.5, z: -790, name: 'Gran Mall Nueva Lima', type: 'market', symbol: 'C', color: '#f472b6' },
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
  // El tablero del puente mide 34 m de ancho (±17 m desde el eje).
  // La exclusión de agua y el suelo deben cubrir todo el tablero, no solo 32 m.
  return RIMAC_BRIDGE_XS.some((bx) => Math.abs(x - bx) < 17);
}

export function waterSurfaceAt(x: number, z: number): number | null {
  if (x < -386) {
    return -24.6;
  }
  // Superficie real del cauce urbano: coincide con la malla del río (-0.10 m).
  // La zona de desembocadura al oeste conserva su caída escalonada anterior.
  if (x >= -337 && x <= 405 && z >= -409 && z <= -351 && !isOnBridge(x, z)) {
    return -0.1;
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
/**
 * Superficies caminables de las estaciones de metro (escalones y andenes).
 * Se seleccionan por altura y huella: toleran una caída corta para recuperar el andén,
 * pero nunca elevan a un peatón que sigue caminando por la avenida.
 */
export function metroFloorAt(x: number, z: number, y: number): number | null {
  // Escalera interior de la terminal central L3: 70 peldaños entre z=-279 y z=-260.
  if (Math.abs(x - 201) <= 2.9 && z >= -279 && z <= -260 && y <= 1.4 && y >= -20.2) {
    const step = Math.min(69, Math.max(0, Math.floor((z + 279) / (19 / 70))));
    return -12.15 * ((step + 1) / 70);
  }
  for (const x0 of [260, 130]) {
    const elevated = x0 === 260;
    for (const sz of [-430, -320, 230]) {
      const dz = Math.abs(z - sz);
      const stairDz = Math.abs(z - (sz === -320 ? -337 : sz));
      let best: number | null = null;
      if (stairDz <= 2.4 && x >= x0 + 17 && x <= x0 + 36) {
        if (elevated) {
          const step = Math.min(13, Math.max(0, Math.floor((x - (x0 + 17)) / (19 / 14))));
          best = 15.4 * (1 - step / 13);
        } else {
          // 70 peldaños regulares: 17.4 cm de contrahuella y huella de 27 cm.
          const step = Math.min(69, Math.max(0, Math.floor((x - (x0 + 17)) / (19 / 70))));
          best = -12.15 + 12.15 * ((step + 1) / 70);
        }
      } else if (!elevated && stairDz <= 2.4 && x > x0 + 36 && x <= x0 + 43 && y <= 1.4 && y >= -8) {
        // Descansillo superior: une el último peldaño L2 con la entrada de superficie (x≈172).
        best = 0;
      } else if (elevated && Math.abs(x - x0) <= 17 && (dz <= 17 || (sz === -320 && z >= -343 && z <= -337))) {
        best = 15.8;
      } else if (!elevated && Math.abs(x - x0) <= 17 && (dz <= 17 || (sz === -320 && z >= -343 && z <= -337))) {
        // Andén continuo (a la cota visible del andén nuevo): sin huecos entre la escalera y el andén.
        best = -12.15;
      }
      if (best !== null && y <= best + 1.4 && y >= best - 8) return best;
    }
  }
  return null;
}

/**
 * Plataformas niveladas bajo los locales construidos en ladera (estaciones del metro, talleres, depósitos y casas
 * serranas): el terreno se aplana bajo la huella y se funde suavemente con la ladera, de modo que el edificio
 * nunca queda flotando sobre un lado ni enterrado en el otro, y la puerta queda a ras del suelo.
 */
interface VenuePad { x0: number; x1: number; z0: number; z1: number; y: number }
const PAD_MARGIN_X = 3; const PAD_MARGIN_Z = 4; const PAD_BLEND = 12;
let venuePads: VenuePad[] | null = null;
function getVenuePads(): VenuePad[] {
  if (venuePads) return venuePads;
  venuePads = [];
  for (const v of MISSION_INTERIOR_VENUES) {
    if (v.x < 380 || v.id === 'estacion_central') continue;
    // Los pueblos de la sierra construyen su plaza, calles y casas sobre el relieve original: no se toca su entorno.
    if (SIERRA_VILLAGES.some((vl) => Math.hypot(vl.x - v.x, vl.z - v.z) < 100)) continue;
    let mn = Infinity; let mx = -Infinity;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const h = groundHeightBase(v.x - v.w / 2 + (v.w * i) / 4, v.z - v.d / 2 + (v.d * j) / 4);
      mn = Math.min(mn, h); mx = Math.max(mx, h);
    }
    if (mx - mn < 0.35) continue;
    const y = groundHeightBase(v.x, v.z + v.d / 2 + 1.5);
    venuePads.push({ x0: v.x - v.w / 2 - PAD_MARGIN_X, x1: v.x + v.w / 2 + PAD_MARGIN_X, z0: v.z - v.d / 2 - PAD_MARGIN_Z, z1: v.z + v.d / 2 + PAD_MARGIN_Z + 2, y });
  }
  return venuePads;
}
export function groundHeightAt(x: number, z: number): number {
  const base = groundHeightBase(x, z);
  if (x < 380 || x > 1700) return base;
  for (const pad of getVenuePads()) {
    const dx = Math.max(pad.x0 - x, 0, x - pad.x1);
    const dz = Math.max(pad.z0 - z, 0, z - pad.z1);
    const d = Math.hypot(dx, dz);
    if (d >= PAD_BLEND) continue;
    const t = d / PAD_BLEND;
    const w = 1 - t * t * (3 - 2 * t);
    return base + (pad.y - base) * w;
  }
  return base;
}

/** Parques con lomas suaves: [cx, cz, ancho, fondo]. Los senderos (cruz) y el borde quedan planos. */
export const RELIEF_PARKS: Array<[number, number, number, number]> = [[65, 0, 92, 82], [65, -530, 96, 76]];
const smooth01 = (e0: number, e1: number, v: number) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
/** Altura del relieve de parque (0 fuera de los parques). */
export function parkReliefAt(x: number, z: number): number {
  for (const [cx, cz, w, d] of RELIEF_PARKS) {
    const dx = x - cx, dz = z - cz;
    if (Math.abs(dx) >= w / 2 || Math.abs(dz) >= d / 2) continue;
    const edge = Math.min(w / 2 - Math.abs(dx), d / 2 - Math.abs(dz));
    // distancia a los dos senderos: horizontal (|dz|<1.4) y vertical (|dx|<1.2, |dz|<w*0.28)
    const hPath = Math.abs(dz) - 1.4;
    const vPath = Math.hypot(Math.max(Math.abs(dx) - 1.2, 0), Math.max(Math.abs(dz) - w * 0.28, 0));
    const mask = smooth01(3, 9, edge) * smooth01(1.5, 7, hPath) * smooth01(1.5, 7, vPath);
    if (mask <= 0) return 0;
    // Sin lomas junto a edificios ni a otros objetos sólidos del parque.
    let bd = 99;
    for (const b of LIMA_BUILDINGS) {
      const ex = Math.max(Math.abs(x - b.x) - b.w / 2, 0), ez = Math.max(Math.abs(z - b.z) - b.d / 2, 0);
      const dd = Math.hypot(ex, ez);
      if (dd < bd) bd = dd;
      if (bd < 1) return 0;
    }
    const mask2 = mask * smooth01(4, 12, bd);
    if (mask2 <= 0) return 0;
    const u = x * 0.085, v = z * 0.07;
    const n = 0.55 * (Math.sin(u + 1.3) * Math.sin(v + 0.4) * 0.5 + 0.5) + 0.3 * (Math.sin(u * 2.3 + z * 0.05) * Math.cos(v * 2.1 - x * 0.04) * 0.5 + 0.5) + 0.15 * (Math.sin(u * 4.1) * Math.sin(v * 3.7) * 0.5 + 0.5);
    return 2.4 * mask2 * n;
  }
  return 0;
}

function groundHeightBase(x: number, z: number): number {
  if (inStuntPark(x, z)) return stuntHeightAt(x, z);
  if (x > 15 && x < 115 && ((z > -45 && z < 45) || (z > -572 && z < -488))) { const r = parkReliefAt(x, z); if (r > 0) return r; }
  // Muelles transitables e isla nueva: alturas coherentes con sus mallas visibles.
  if (x >= -428 && x <= -386 && z >= -225 && z <= -215) return -22.9;
  if (x >= -662 && x <= -638 && z >= -225 && z <= -215) return -22.9;
  const islandBeachR = Math.hypot((x + 760) / 100, (z + 220) / 66);
  if (islandBeachR <= 1) {
    const islandHillR = Math.hypot((x + 760) / 72, (z + 220) / 50);
    return islandHillR < 1 ? -22.9 + 4.2 * Math.sqrt(Math.max(0, 1 - islandHillR * islandHillR)) : -22.9;
  }
  // Lecho sumergido del Rímac. La altura queda por debajo de la lámina
  // de agua para activar natación, salvo en los puentes transitables.
  if (x >= -337 && x <= 405 && z >= -409 && z <= -351 && !isOnBridge(x, z)) return -5.2;

  // Corredor de la Bajada Armendáriz: se conserva por encima del suelo de playa
  // para que la rampa conecte exactamente con sus dos vías de acceso.
  // Calzada curva de la bajada: la cota sigue la misma curva que la malla.
  const arm = armendarizNearest(x, z, ARM.halfRoad + 0.4);
  if (arm) return arm.y;

  // La malla de arena ocupa x=-398..-310 y z=-880..440. Mantener la misma
  // cota en la colisión evita que el jugador caiga al lecho marino bajo la playa.
  if (x >= -398 && x <= -310 && z >= -880 && z <= 440) return -23.8;

  // Fondo marino únicamente fuera de la plataforma de arena transitable.
  if (x < -386) {
    const seaT = THREE.MathUtils.clamp((-386 - x) / 60, 0, 1);
    return -24 - seaT * 8;
  }
  if (x < -290) return -24;
  if (x > 490) return hillHeightAt(x, z);
  if (x > 405) {
    const t = THREE.MathUtils.clamp((x - 405) / 85, 0, 1);
    return t * 14;
  }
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

const ROAD_GRID_X = [-265, -130, 0, 130, 260, 390];
const ROAD_GRID_Z = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];
const roadVW = (x: number) => (x === 0 ? 26 : x === -130 || x === 260 ? 19 : 14);
const roadHW = (z: number) => (z === -855 ? 22 : z === -595 || z === -195 ? 19 : 14);
/**
 * Altura a la que realmente queda la superficie de las calles de la cuadrícula sobre el suelo lógico (y=0):
 * asfalto 0.26 m, vereda 0.185 m, rotonda de la torre y tableros de los puentes con su propia cota.
 * Los vehículos la suman a groundHeightAt para que las ruedas apoyen en el asfalto y no queden hundidas.
 */
export function roadSurfaceLift(x: number, z: number): number {
  if (x < -278 || x > 402 || z < -868 || z > 338) return 0;
  const rr = Math.hypot(x, z + 195);
  if (rr < 48.5) return rr >= 32.5 ? 0.225 : rr >= 24.5 ? 0.19 : 0;
  const side = 3.5;
  let lift = 0;
  const inBridgeBand = z > -425 && z < -335;
  for (const xr of ROAD_GRID_X) {
    const d = Math.abs(x - xr), hw = roadVW(xr) / 2;
    if (d >= hw + side) continue;
    if (inBridgeBand) { if (d < hw && xr !== -265 && xr !== 390) return 0.05; continue; }
    if (d < hw) return 0.26;
    lift = 0.185;
  }
  if (inBridgeBand) return lift;
  for (const zr of ROAD_GRID_Z) {
    const d = Math.abs(z - zr), hw = roadHW(zr) / 2;
    if (d >= hw + side) continue;
    if (d < hw) return 0.26;
    lift = 0.185;
  }
  return lift;
}
/** Altura de apoyo de un vehículo: terreno + superficie real de la calle. */
export function vehicleGroundAt(x: number, z: number): number {
  const g = groundHeightAt(x, z);
  return Math.abs(g) < 0.01 ? roadSurfaceLift(x, z) : g;
}

export function getDistrictName(x: number, z: number): string {
  if (inStuntPark(x, z)) return 'Moto Park · Zona de Trucos';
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
    if (z < -875 && x < 195) return 'Aeropuerto Jorge Chávez · Callao';
    if (Math.abs(x + 197.5) < 52 && Math.abs(z + 790) < 46) return 'Gran Mall Nueva Lima · Callao';
    if (x < -140 && z < -695) return 'Av. Faucett · Callao';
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
  cityLodObjects?: THREE.LOD[];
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
  updateAirport?: (elapsed: number) => void;
  sierraMetroTrain?: THREE.Group;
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
  const frondGeo = new THREE.CylinderGeometry(0.06, 0.55, 4.4, 20, 5);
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
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 16), mat);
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
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.05, 20), bollardMat);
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
    // Todas las superficies de la malla urbana usan el mismo sesgo de profundidad.
    // Diferentes offsets en cruces coplanares provocaban z-fighting/parpadeo.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    depthWrite: true,
  });
  roadMaterials.push(vRoadMat);

  roadXCoords.forEach((rx) => {
    const isBridgeAxis = RIMAC_BRIDGE_XS.includes(rx);
    if (isBridgeAxis) {
      const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 1320), vRoadMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.set(rx, 0.12, -240);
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
      southPart.position.set(rx, 0.12, 34);
      southPart.receiveShadow = true;
      scene.add(southPart);

      const northPart = new THREE.Mesh(new THREE.PlaneGeometry(26, 480), vRoadMat);
      northPart.rotation.x = -Math.PI / 2;
      northPart.position.set(rx, 0.12, -654);
      northPart.receiveShadow = true;
      scene.add(northPart);
    }
  });

  const hRoadTex = textures.road.clone();
  hRoadTex.needsUpdate = true;
  hRoadTex.repeat.set(1, 24);
  const hRoadNorm = textures.roadNormal.clone();
  hRoadNorm.needsUpdate = true;
  hRoadNorm.repeat.set(1, 24);
  const hRoadRough = textures.roadRoughness.clone();
  hRoadRough.needsUpdate = true;
  hRoadRough.repeat.set(1, 24);
  const hRoadMat = new THREE.MeshStandardMaterial({
    map: hRoadTex,
    normalMap: hRoadNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: hRoadRough,
    roughness: 0.55,
    metalness: 0.25,
    // Mantener exactamente el mismo depth bias que las avenidas longitudinales.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    depthWrite: true,
  });
  roadMaterials.push(hRoadMat);

  roadZCoords.forEach((rz) => {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 760), hRoadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.rotation.z = Math.PI / 2;
    // La malla horizontal cruza las verticales: una diferencia mínima de altura
    // evita dos superficies coplanares compitiendo en el depth buffer (z-fighting).
    rMesh.position.set(80, 0.135, rz);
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
    depthWrite: true,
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
    const bump = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.35, 24, 20), bumpMat);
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
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.20, 6.2, 20), poleMat);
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
    new THREE.CylinderGeometry(2.0, 2.7, 2.6, 20),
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
    new THREE.CylinderGeometry(1.3, 2.0, 11.5, 20),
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
    new THREE.CylinderGeometry(3.2, 4.4, 24, 20),
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, normalMap: textures.concreteNormal, roughness: 0.45 })
  );
  lhBase.position.y = 12;
  lhBase.castShadow = true;
  lighthouseGroup.add(lhBase);

  const lhStripe = new THREE.Mesh(
    new THREE.CylinderGeometry(3.55, 3.9, 7, 20),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 })
  );
  lhStripe.position.y = 12;
  lighthouseGroup.add(lhStripe);

  const lighthouseTop = new THREE.Group();
  lighthouseTop.position.y = 25.8;
  const lhBulb = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 3.6, 20),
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

    const isMaytaLocal = b.style === 'smp' && b.x === 65 && b.z === -660;
    if (isMaytaLocal) {
      // Fachada con vano peatonal: se construye como cuatro muros en lugar de una caja maciza.
      const wall = new THREE.MeshStandardMaterial({ map: textures.smpBuilding, normalMap: textures.concreteNormal, roughness: 0.76 });
      const y = baseY + b.h / 2;
      const frontZ = b.z + facadeD / 2;
      const backZ = b.z - facadeD / 2;
      const sideW = 1.1;
      const doorW = 3.4;
      const sideSpan = (facadeW - doorW) / 2;
      const pieces: Array<[number,number,number,number,number,number,string]> = [
        [sideSpan, b.h, 1.1, b.x - (doorW + sideSpan) / 2, y, frontZ, 'mayta_front_left'],
        [sideSpan, b.h, 1.1, b.x + (doorW + sideSpan) / 2, y, frontZ, 'mayta_front_right'],
        [doorW, b.h - 2.8, 1.1, b.x, baseY + (b.h - 2.8) / 2 + 2.8, frontZ, 'mayta_front_header'],
        [1.1, b.h, facadeD, b.x - facadeW / 2 + 0.55, y, b.z, 'mayta_west'],
        [1.1, b.h, facadeD, b.x + facadeW / 2 - 0.55, y, b.z, 'mayta_east'],
        [facadeW, b.h, 1.1, b.x, y, backZ, 'mayta_rear'],
      ];
      for (const [ww,hh,dd,xx,yy,zz,tag] of pieces) {
        const part = new THREE.Mesh(new THREE.BoxGeometry(ww,hh,dd), wall);
        part.position.set(xx,yy,zz);
        part.castShadow = true;
        part.receiveShadow = true;
        scene.add(part);
        addCollider(xx, baseY, zz, ww, hh, dd, tag);
      }
      const floor = new THREE.Mesh(new THREE.BoxGeometry(facadeW - 2.2, 0.22, facadeD - 2.2), concreteRoofMat);
      floor.position.set(b.x, baseY + 0.05, b.z);
      floor.receiveShadow = true;
      scene.add(floor);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(facadeW + 0.12, 0.7, facadeD + 0.12), parapetMat);
      roof.position.set(b.x, baseY + b.h - 0.25, b.z);
      roof.receiveShadow = true;
      scene.add(roof);
      const sign = new THREE.Mesh(new THREE.BoxGeometry(15, 1.6, 0.24), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 }));
      sign.position.set(b.x, baseY + b.h - 2.4, frontZ + 0.62);
      scene.add(sign);
      const light = new THREE.PointLight(0xffe4b5, 14, 28, 2);
      light.position.set(b.x, 3.1, b.z);
      scene.add(light);
      const localCounterMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.68 });
      const counter = new THREE.Mesh(new THREE.BoxGeometry(12, 1.05, 2.2), localCounterMat);
      counter.position.set(b.x + 9, 0.65, b.z - 9);
      scene.add(counter);
      addCollider(b.x + 9, 0, b.z - 9, 12, 1.1, 2.2, 'mayta_counter');
      const shelfMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 });
      for (const z of [b.z - 15, b.z + 5]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.6, 13), shelfMat);
        shelf.position.set(b.x - 18, 1.3, z);
        scene.add(shelf);
        addCollider(b.x - 18, 0, z, 2.1, 2.7, 13, 'mayta_shelf');
      }
      const seats = new THREE.Mesh(new THREE.BoxGeometry(8, 0.55, 2.2), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }));
      seats.position.set(b.x - 5, 0.5, b.z + 10);
      scene.add(seats);
      addCollider(b.x - 5, 0, b.z + 10, 8, 0.7, 2.2, 'mayta_seats');
    } else {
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
    }


    if (b.style === 'cerro' || b.style === 'smp') {
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 1.85, 20),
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
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 14, 20), hvacMat);
        spire.position.set(b.x + b.w * 0.2, baseY + b.h + 7, b.z - b.d * 0.18);
        scene.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.5, 24, 16),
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
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 3.6, 20), poleMat);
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
  trainBody.name = 'metro-exterior-body';
  trainBody.position.y = 1.65;
  trainBody.castShadow = true;
  metroTrain.add(trainBody);
  const trainStripe = new THREE.Mesh(new THREE.BoxGeometry(21.1, 0.52, 3.72), trainStripeMat);
  trainStripe.name = 'metro-exterior-stripe';
  trainStripe.position.y = 1.05;
  metroTrain.add(trainStripe);
  const metroInterior = new THREE.Group();
  metroInterior.name = 'metro-interior-fittings';
  const interiorSeatMat = new THREE.MeshStandardMaterial({color:0x087e86,roughness:0.72});
  const interiorMetalMat = new THREE.MeshStandardMaterial({color:0x64748b,metalness:0.72,roughness:0.35});
  for (const sx of [-7,-3,1,5,8]) {
    for (const side of [-1,1]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4,0.22,0.72),interiorSeatMat);
      seat.position.set(sx,0.72,side*1.12);
      seat.castShadow=true;
      metroInterior.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.4,0.82,0.16),interiorSeatMat);
      back.position.set(sx,1.16,side*1.48);
      metroInterior.add(back);
    }
  }
  for (const sx of [-8,-4,0,4,8]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,1.9,10),interiorMetalMat);
    pole.position.set(sx,1.42,0);
    metroInterior.add(pole);
  }
  const interiorRoof = new THREE.Mesh(new THREE.BoxGeometry(20.4,0.12,3.15),new THREE.MeshStandardMaterial({color:0xd5dde5,roughness:0.62}));
  interiorRoof.position.y=2.92;
  metroInterior.add(interiorRoof);
  const interiorLightMat = new THREE.MeshBasicMaterial({color:0xffedc2});
  for (const sx of [-7,-2,3,7]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.8,0.05,0.65),interiorLightMat);
    lamp.position.set(sx,2.82,0);
    metroInterior.add(lamp);
  }
  metroTrain.add(metroInterior);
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
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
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
  // Andenes amplios y despejados de la Línea 2: dos laterales, fuera del gálibo del tren.
  const l2SeatSpots = (scene.userData.metroSeatSpots ??= []) as Array<{ line: 1 | 2 | 3; x:number; y:number; z:number; yaw:number; station:number }>;
  const l2WallMat = new THREE.MeshStandardMaterial({ color: 0x344454, roughness: 0.82 });
  const l2PanelMat = new THREE.MeshStandardMaterial({ color: 0x1b8790, metalness: 0.25, roughness: 0.5 });
  const l2LightMat = new THREE.MeshBasicMaterial({ color: 0xffe7ae });
  const l2ScreenMat = new THREE.MeshBasicMaterial({ color: 0x102c3a });
  for (const [stationIndex, sz] of [-430, -320, 230].entries()) {
    for (const side of [-1, 1]) {
      const platform = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.42, 38), concreteMat);
      platform.position.set(130 + side * 5.1, -10.86, sz);
      platform.receiveShadow = true;
      platform.name = 'metro-l2-andén-transitable';
      scene.add(platform);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 36), metroYellowMat);
      edge.position.set(130 + side * 2.65, -10.60, sz);
      scene.add(edge);
      for (const dz of [-12, 12]) {
        const bx=130+side*5.6, bz=sz+dz;
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 0.62), metroSignMat);
        bench.position.set(bx, -10.34, bz); bench.castShadow=true; scene.add(bench);
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.0,0.72,0.14),metroSignMat);
        back.position.set(bx,-9.91,bz-side*0.36); back.castShadow=true; scene.add(back);
        for(const lx of [-0.78,0.78]) {
          const leg=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.48,0.12),l2WallMat);
          leg.position.set(bx+lx,-10.40,bz); scene.add(leg);
        }
        l2SeatSpots.push({line:2,x:bx,y:-10.64,z:bz,yaw:side>0?Math.PI/2:-Math.PI/2,station:stationIndex});
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 16), metroSignMat);
      canopy.position.set(130 + side * 5.1, -7.2, sz - 7);
      scene.add(canopy);
      if (side < 0) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.28,5.9,37),l2WallMat);
        wall.position.set(130+side*8.85,-7.55,sz); wall.receiveShadow=true; scene.add(wall);
        addCollider(130+side*8.85,-10.5,sz,0.28,5.9,37,'metro_l2_platform_side_wall');
      } else {
        // El muro oriental queda interrumpido en el vano de acceso a la escalera.
        for (const end of [-1,1]) {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(0.28,5.9,14),l2WallMat);
          wall.position.set(130+side*8.85,-7.55,sz+end*11.5);
          wall.receiveShadow=true; scene.add(wall);
          addCollider(130+side*8.85,-10.5,sz+end*11.5,0.28,5.9,14,'metro_l2_platform_side_wall');
        }
      }
      for(const dz of [-15,-5,5,15]) {
        const panel=new THREE.Mesh(new THREE.BoxGeometry(0.12,1.15,3.4),l2PanelMat);
        panel.position.set(130+side*8.68,-7.65,sz+dz); scene.add(panel);
      }
      const led=new THREE.Mesh(new THREE.BoxGeometry(0.18,0.12,35),l2LightMat);
      led.position.set(130+side*8.55,-4.45,sz); scene.add(led);
      const screen=new THREE.Mesh(new THREE.BoxGeometry(0.16,1.65,2.6),l2ScreenMat);
      screen.position.set(130+side*8.55,-6.2,sz-2); scene.add(screen);
      const screenGlow=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.08,2.1),l2LightMat);
      screenGlow.position.set(130+side*8.43,-5.72,sz-2); scene.add(screenGlow);
    }
    // Cierres de los extremos del recinto subterráneo: evitan salir del andén
    // hacia el túnel o atravesar la estación por fuera de sus muros.
    for (const end of [-1, 1]) {
      const endWall = new THREE.Mesh(new THREE.BoxGeometry(18.2, 5.9, 0.3), l2WallMat);
      endWall.position.set(130, -7.55, sz + end * 18.7);
      scene.add(endWall);
      addCollider(130, -10.5, sz + end * 18.7, 18.2, 5.9, 0.3, 'metro_l2_platform_end_wall');
    }
    // Escalera física de 70 peldaños desde el vestíbulo hasta superficie.
    const stairMat = new THREE.MeshStandardMaterial({ color: 0x8b9295, roughness: 0.88 });
    const stairX0 = 147;
    const stairLength = 19;
    const stairRise = 12.15 / 70;
    for (let step = 0; step < 70; step++) {
      const topY = -12.15 + stairRise * (step + 1);
      const tread = new THREE.Mesh(new THREE.BoxGeometry(stairLength / 70 + 0.035, stairRise, 5.2), stairMat);
      tread.position.set(stairX0 + (step + 0.5) * stairLength / 70, topY - stairRise / 2, sz);
      tread.receiveShadow = true;
      scene.add(tread);
      const nosing = new THREE.Mesh(new THREE.BoxGeometry(stairLength / 70 + 0.025, 0.035, 5.12), metroYellowMat);
      nosing.position.set(tread.position.x, topY - 0.012, sz);
      scene.add(nosing);
    }
    // Pasamanos dobles y balizas lineales para una bajada legible y segura.
    const stairRailMat = new THREE.MeshStandardMaterial({ color: 0x9aa8ad, metalness: 0.78, roughness: 0.28 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.14, 0.14), stairRailMat);
      rail.position.set(156.5, -5.35, sz + side * 2.25);
      rail.rotation.z = Math.atan2(12.15, 19.2);
      rail.castShadow = true;
      scene.add(rail);
      for (let post = 0; post <= 8; post++) {
        const px = 147.1 + post * 2.35;
        const py = -12.15 + 12.15 * ((px - 147) / 19);
        const support = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.0, 0.09), stairRailMat);
        support.position.set(px, py + 0.5, sz + side * 2.25);
        scene.add(support);
      }
      const guideLight = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.07, 0.08), l2LightMat);
      guideLight.position.set(156.5, -6.0, sz + side * 2.55);
      guideLight.rotation.z = Math.atan2(12.15, 19.2);
      scene.add(guideLight);
    }
    for (const side of [-1, 1]) {
      const stairWall = new THREE.Mesh(new THREE.BoxGeometry(19.2, 12.6, 0.35), l2WallMat);
      stairWall.position.set(156.5, -5.85, sz + side * 2.85);
      scene.add(stairWall);
      addCollider(156.5, -12.15, sz + side * 2.85, 19.2, 12.6, 0.35, 'metro_l2_stair_side_wall');
    }
    // Vestíbulo central amplio: conexión peatonal libre entre ambos andenes.
    const concourse = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 36), concreteMat);
    concourse.position.set(130, -10.92, sz);
    concourse.receiveShadow = true;
    scene.add(concourse);
    const ceiling=new THREE.Mesh(new THREE.BoxGeometry(18.2,0.42,39),l2WallMat);
    ceiling.position.set(130,-2.45,sz); scene.add(ceiling);
    for(const dz of [-14,-7,0,7,14]) {
      const light=new THREE.Mesh(new THREE.BoxGeometry(1.4,0.08,2.8),l2LightMat);
      light.position.set(130,-2.18,sz+dz); scene.add(light);
    }
    const signCanvas=document.createElement('canvas'); signCanvas.width=512; signCanvas.height=128;
    const signCtx=signCanvas.getContext('2d')!;
    signCtx.fillStyle='#087e86'; signCtx.fillRect(0,0,512,128);
    signCtx.fillStyle='#ffffff'; signCtx.font='bold 34px sans-serif'; signCtx.textAlign='center'; signCtx.textBaseline='middle';
    const stationLabel=stationIndex===1?'ESTACIÓN CENTRAL · L2':(stationIndex===0?'METRO L2 · ESTACIÓN NORTE':'METRO L2 · ESTACIÓN SUR');
    signCtx.fillText(stationLabel,256,48);
    signCtx.font='22px sans-serif'; signCtx.fillText('SALIDA  ·  ANDÉN  ·  CONEXIONES',256,91);
    const signTexture=new THREE.CanvasTexture(signCanvas); signTexture.colorSpace=THREE.SRGBColorSpace;
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(8.4,2.1),new THREE.MeshBasicMaterial({map:signTexture,side:THREE.DoubleSide}));
    sign.position.set(130,-4.25,sz-18.45); scene.add(sign);
  }
  // Estación Central: vestíbulo L2/L3 ampliado, continuo y sin pilares en el eje de paso.
  const centralHallFloor = new THREE.Mesh(new THREE.BoxGeometry(66, 0.36, 24), concreteMat);
  centralHallFloor.position.set(169, -10.92, -320);
  centralHallFloor.receiveShadow = true;
  centralHallFloor.name = 'estacion-central-vestibulo-caminable';
  scene.add(centralHallFloor);
  for (const x of [143, 195]) {
    for (const z of [-328, -312]) {
      const column = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.4, 0.65), metroSignMat);
      column.position.set(x, -8.55, z);
      column.castShadow = true;
      scene.add(column);
    }
  }
  const centralWayfinding = new THREE.Mesh(new THREE.BoxGeometry(10, 0.45, 0.16), metroYellowMat);
  centralWayfinding.position.set(169, -7.8, -308.2);
  scene.add(centralWayfinding);
  const centralWallMat=new THREE.MeshStandardMaterial({color:0x263746,roughness:0.86});
  const centralAccentMat=new THREE.MeshStandardMaterial({color:0x0f8790,metalness:0.25,roughness:0.5});
  for(const x of [139,199]) {
    const wall=new THREE.Mesh(new THREE.BoxGeometry(0.28,5.5,23),centralWallMat);
    wall.position.set(x,-7.95,-320); scene.add(wall);
    for(const z of [-328,-320,-312]) {
      const panel=new THREE.Mesh(new THREE.BoxGeometry(0.12,1.3,2.4),centralAccentMat);
      panel.position.set(x+(x<169?0.18:-0.18),-7.65,z); scene.add(panel);
    }
  }
  const centralCeiling=new THREE.Mesh(new THREE.BoxGeometry(60,0.4,22),centralWallMat);
  centralCeiling.position.set(169,-2.25,-320); scene.add(centralCeiling);
  for(const x of [148,158,169,180,190]) {
    const light=new THREE.Mesh(new THREE.BoxGeometry(2.4,0.08,1.3),l2LightMat);
    light.position.set(x,-2.02,-320); scene.add(light);
  }
  const mapBoard=new THREE.Mesh(new THREE.BoxGeometry(0.18,2.7,5.8),l2ScreenMat);
  mapBoard.position.set(139.5,-6.3,-320); scene.add(mapBoard);
  const mapLine=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.08,4.6),metroYellowMat);
  mapLine.position.set(139.38,-5.55,-320); scene.add(mapLine);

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

  const atcTower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.4, 48, 20), concreteMat);
  atcTower.position.set(-238, 24, -805);
  atcTower.castShadow = true;
  scene.add(atcTower);
  addCollider(-238, 0, -805, 6.8, 48, 6.8, 'atc_tower');

  const atcCab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.2, 4.0, 5.2, 20),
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
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), runwayLightMat);
      light.position.set(x, 0.42, z);
      scene.add(light);
    }
  }

  // Aeronave estacionada, plataforma de embarque y zona de servicio del terminal.
  const airportPlane = new THREE.Group();
  const aircraftBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.32 });
  const aircraftAccentMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42, metalness: 0.28 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 28, 20), aircraftBodyMat);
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
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 3.2, 20), engineMat);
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

  // Techo residencial a dos aguas: faldones inclinados, alero y cumbrera visibles desde la calle.
  const buildResidentialRoof = (cx: number, cz: number, wallHeight: number) => {
    const tileMat = new THREE.MeshStandardMaterial({ color: 0x9b4b32, roughness: 0.86, metalness: 0.02 });
    const roofWidth = 8.8;
    const roofDepth = 17.1;
    const pitch = 0.24;
    for (const side of [-1, 1]) {
      const panelGeo = new THREE.BoxGeometry(roofWidth, 0.22, roofDepth);
      applyWorldBoxUVs(panelGeo, roofWidth, 0.22, roofDepth, 5, 8);
      const panel = new THREE.Mesh(panelGeo, tileMat);
      panel.position.set(cx + side * 4.25, wallHeight + 1.05, cz);
      panel.rotation.z = side === -1 ? pitch : -pitch;
      panel.castShadow = true;
      panel.receiveShadow = true;
      scene.add(panel);
    }
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.3, roofDepth + 0.35),
      new THREE.MeshStandardMaterial({ color: 0x71351f, roughness: 0.78 })
    );
    ridge.position.set(cx, wallHeight + 2.1, cz);
    ridge.castShadow = true;
    scene.add(ridge);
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
  const casaMirafloresLight = buildInteriorShell(-107, 222, 16, 16, 3.8, 0xfef3c7, woodCounterMat);
  buildResidentialRoof(-107, 222, 3.8);
  const casaMirafloresBed = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.55, 2.3), bankMarbleMat);
  casaMirafloresBed.position.set(-111, 0.35, 218);
  scene.add(casaMirafloresBed);
  const casaMirafloresTable = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 1.4), woodCounterMat);
  casaMirafloresTable.position.set(-103, 0.39, 225);
  scene.add(casaMirafloresTable);

  const casaCentroLight = buildInteriorShell(215, 222, 16, 16, 3.8, 0xdbeafe, interiorTileMat);
  buildResidentialRoof(215, 222, 3.8);
  const casaCentroSofa = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.85, 1.25), woodCounterMat);
  casaCentroSofa.position.set(219, 0.43, 218);
  scene.add(casaCentroSofa);
  const casaCentroTable = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.72, 1.5), bankMarbleMat);
  casaCentroTable.position.set(211, 0.36, 225);
  scene.add(casaCentroTable);

  const maytaLocalLight = new THREE.PointLight(0xffe4b5, 12, 30, 2);
  maytaLocalLight.position.set(65, 3.1, -660);
  scene.add(maytaLocalLight);

  // Interiores de campaña: espacios transitables para los escenarios citados en las 100 misiones.
  // Cada local tiene suelo, techo, muros con acceso, colisiones, iluminación y mobiliario.
  const missionVenues = MISSION_INTERIOR_VENUES;

  // Validación de implantación: los interiores no deben quedar montados
  // encima de edificios del mapa ni invadir el volumen de otro interior.
  // Se comprueba en planta (X/Z), antes de crear geometría y colisiones.
  const venueBounds = (v: { x: number; z: number; w: number; d: number }) => ({
    minX: v.x - v.w / 2,
    maxX: v.x + v.w / 2,
    minZ: v.z - v.d / 2,
    maxZ: v.z + v.d / 2,
  });
  const overlapsBounds = (
    a: ReturnType<typeof venueBounds>,
    b: { x: number; z: number; w: number; d: number }
  ) => {
    const bb = venueBounds(b);
    return a.minX < bb.maxX && a.maxX > bb.minX && a.minZ < bb.maxZ && a.maxZ > bb.minZ;
  };
  for (const station of missionVenues.filter((v) => v.style === 'station' && v.x > 380)) {
    // Revisar centro y perímetro: una estación puede tener el centro libre
    // mientras la marquesina o las esquinas de su huella invaden la calzada.
    const samples: Array<[number, number]> = [
      [0, 0],
      [-station.w / 2, -station.d / 2], [station.w / 2, -station.d / 2],
      [-station.w / 2, station.d / 2], [station.w / 2, station.d / 2],
      [0, -station.d / 2], [0, station.d / 2], [-station.w / 2, 0], [station.w / 2, 0],
    ];
    const clearance = Math.min(...samples.map(([dx, dz]) => roadDistanceAt(station.x + dx, station.z + dz)));
    if (clearance < 12) console.warn('[World placement] Sierra station footprint too close to road:', station.id, clearance);
  }
  for (let i = 0; i < missionVenues.length; i++) {
    const venue = missionVenues[i];
    const bounds = venueBounds(venue);
    for (const building of LIMA_BUILDINGS) {
      if (overlapsBounds(bounds, building)) {
        console.warn('[World placement] Interior intersects city building:', venue.id, building);
      }
    }
    for (let j = i + 1; j < missionVenues.length; j++) {
      if (overlapsBounds(bounds, missionVenues[j])) {
        console.warn('[World placement] Interior intersects another interior:', venue.id, missionVenues[j].id);
      }
    }
  }

  const missionVenueZones: InteriorZoneDef[] = [];
  const venueWallMat = new THREE.MeshStandardMaterial({ map: textures.concrete, normalMap: textures.concreteNormal, roughness: 0.78 });
  const venueFloorMat = new THREE.MeshStandardMaterial({ map: textures.concrete, normalMap: textures.concreteNormal, roughness: 0.62 });
  const venueRoofMat = new THREE.MeshStandardMaterial({ map: textures.concrete, roughness: 0.88 });
  const venueFurnitureMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
  for (const venue of missionVenues) {
    const baseY = groundHeightAt(venue.x, venue.z);
    const frontZ = venue.z + venue.d / 2;
    const wallT = 0.48;
    const doorW = venue.style === 'mall' || venue.style === 'station' || venue.style === 'hangar' || venue.id === 'mercado_san_martin' ? 3.2 : 2.4;
    const sideW = (venue.w - doorW) / 2;
    const wallParts: Array<[number, number, number, number, number, number, string]> = [
      [wallT, venue.h, venue.d, venue.x - venue.w / 2 + wallT / 2, baseY + venue.h / 2, venue.z, venue.id + '_west'],
      [wallT, venue.h, venue.d, venue.x + venue.w / 2 - wallT / 2, baseY + venue.h / 2, venue.z, venue.id + '_east'],
      [venue.w, venue.h, wallT, venue.x, baseY + venue.h / 2, venue.z - venue.d / 2 + wallT / 2, venue.id + '_rear'],
      [sideW, venue.h, wallT, venue.x - (doorW + sideW) / 2, baseY + venue.h / 2, frontZ - wallT / 2, venue.id + '_front_left'],
      [sideW, venue.h, wallT, venue.x + (doorW + sideW) / 2, baseY + venue.h / 2, frontZ - wallT / 2, venue.id + '_front_right'],
      [doorW, venue.h - 2.65, wallT, venue.x, baseY + (venue.h + 2.65) / 2, frontZ - wallT / 2, venue.id + '_front_header'],
    ];
    for (const [ww, hh, dd, xx, yy, zz, tag] of wallParts) {
      if (venue.id === 'taller_lima_interior' && tag.includes('_front_')) continue;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, hh, dd), venueWallMat);
      mesh.position.set(xx, yy, zz);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      scene.add(mesh);
      addCollider(xx, yy, zz, ww, hh, dd, tag);
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(venue.w - 0.9, 0.16, venue.d - 0.9), venueFloorMat);
    floor.position.set(venue.x, baseY + 0.04, venue.z);
    floor.receiveShadow = true;
    scene.add(floor);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(venue.w + 0.5, 0.42, venue.d + 0.5), venueRoofMat);
    roof.position.set(venue.x, baseY + venue.h + 0.21, venue.z);
    roof.castShadow = false;
    roof.receiveShadow = false;
    scene.add(roof);
    const light = new THREE.PointLight(0xffe8c7, isSoftwareGl ? 1.6 : 2.2, Math.max(16, venue.w * 0.85), 1.8);
    light.position.set(venue.x, baseY + venue.h - 0.65, venue.z);
    scene.add(light);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(venue.w * 0.68, 13), 0.85, 0.18),
      new THREE.MeshStandardMaterial({ color: venue.color, emissive: venue.color, emissiveIntensity: 0.12, roughness: 0.42 })
    );
    sign.position.set(venue.x, baseY + venue.h - 1.15, frontZ + 0.15);
    scene.add(sign);
    // Mobiliario básico por función, siempre dejando libre el eje central de acceso.
    const counter = new THREE.Mesh(new THREE.BoxGeometry(Math.min(venue.w * 0.34, 7), 0.95, 1.25), venueFurnitureMat);
    counter.position.set(venue.x + venue.w * 0.22, baseY + 0.52, venue.z - venue.d * 0.22);
    scene.add(counter);
    addCollider(counter.position.x, baseY + 0.52, counter.position.z, Math.min(venue.w * 0.34, 7), 1.0, 1.25, venue.id + '_counter');
    if (venue.style === 'mall' || venue.style === 'gallery' || venue.style === 'textile') {
      for (const dx of [-venue.w * 0.28, venue.w * 0.28]) {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.1, venue.d * 0.42), venueFurnitureMat);
        rack.position.set(venue.x + dx, baseY + 1.1, venue.z - 1.5);
        scene.add(rack);
        addCollider(rack.position.x, baseY + 1.1, rack.position.z, 1.25, 2.2, venue.d * 0.42, venue.id + '_rack');
      }
    } else if (venue.style === 'station') {
      // Vestíbulo ferroviario urbano: taquilla, bancas y acceso central despejado.
      for (const dx of [-venue.w * 0.28, venue.w * 0.28]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.48, 1.25), venueFurnitureMat);
        bench.position.set(venue.x + dx, baseY + 0.42, venue.z - 2.5);
        scene.add(bench);
        addCollider(bench.position.x, baseY + 0.42, bench.position.z, 5.8, 0.55, 1.25, venue.id + '_bench');
      }
      const ticket = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.05, 1.25), venueFurnitureMat);
      ticket.position.set(venue.x - venue.w * 0.25, baseY + 0.55, venue.z - venue.d * 0.25);
      scene.add(ticket);
      addCollider(ticket.position.x, baseY + 0.55, ticket.position.z, 5.2, 1.1, 1.25, venue.id + '_ticket');
      // Lenguaje visual inspirado en terminales ferroviarias de Nueva York:
      // marquesina metálica, pórticos repetidos, paños acristalados y reloj.
      const stationSteel = new THREE.MeshStandardMaterial({ color: 0x263746, metalness: 0.72, roughness: 0.32 });
      const stationGlass = new THREE.MeshStandardMaterial({ color: 0x8dd8ee, metalness: 0.16, roughness: 0.18, transparent: true, opacity: 0.42 });
      const stationStone = new THREE.MeshStandardMaterial({ color: 0xc7bba5, roughness: 0.86 });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(venue.w + 5, 0.42, 4.8), stationSteel);
      canopy.position.set(venue.x, baseY + venue.h + 0.62, frontZ + 1.35);
      canopy.castShadow = true; scene.add(canopy);
      for (const dx of [-venue.w * 0.42, -venue.w * 0.14, venue.w * 0.14, venue.w * 0.42]) {
        const column = new THREE.Mesh(new THREE.BoxGeometry(0.42, venue.h + 0.2, 0.42), stationSteel);
        column.position.set(venue.x + dx, baseY + (venue.h + 0.2) / 2, frontZ + 3.35);
        column.castShadow = true; scene.add(column);
        addCollider(column.position.x, column.position.y, column.position.z, 0.48, venue.h + 0.25, 0.48, venue.id + '_canopy_column');
      }
      const glazedFront = new THREE.Mesh(new THREE.BoxGeometry(venue.w - 5, 2.6, 0.12), stationGlass);
      glazedFront.position.set(venue.x, baseY + 2.55, venue.z + venue.d / 2 - 0.72);
      scene.add(glazedFront);
      const clockHousing = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 0.22), stationStone);
      clockHousing.position.set(venue.x, baseY + venue.h - 1.25, frontZ + 0.22);
      scene.add(clockHousing);
      const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), new THREE.MeshStandardMaterial({color:0xf8fafc,emissive:0x64748b,emissiveIntensity:0.12}));
      clockFace.position.set(venue.x, baseY + venue.h - 1.25, frontZ + 0.35);
      scene.add(clockFace);
      const entranceSteps = new THREE.Mesh(new THREE.BoxGeometry(venue.w * 0.52, 0.28, 2.6), stationStone);
      entranceSteps.position.set(venue.x, baseY + 0.14, frontZ + 2.4);
      scene.add(entranceSteps);
      const stationNamePlate = new THREE.Mesh(new THREE.BoxGeometry(venue.w * 0.62, 0.72, 0.16), venueFurnitureMat);
      stationNamePlate.position.set(venue.x, baseY + venue.h - 0.45, frontZ + 0.32);
      scene.add(stationNamePlate);
    } else if (venue.style === 'workshop' || venue.style === 'hangar' || venue.style === 'warehouse') {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(Math.min(venue.w * 0.48, 10), 0.9, 2.2), venueFurnitureMat);
      bench.position.set(venue.x, baseY + 0.5, venue.z - venue.d * 0.22);
      scene.add(bench);
      addCollider(bench.position.x, baseY + 0.5, bench.position.z, Math.min(venue.w * 0.48, 10), 1.0, 2.2, venue.id + '_workbench');
      for (const dx of [-venue.w * 0.28, venue.w * 0.28]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, venue.d * 0.48), venueFurnitureMat);
        shelf.position.set(venue.x + dx, baseY + 1.2, venue.z);
        scene.add(shelf);
        addCollider(shelf.position.x, baseY + 1.2, shelf.position.z, 1.2, 2.5, venue.d * 0.48, venue.id + '_shelf');
      }
    }
    // Acabados arquitectónicos compartidos: zócalos, vigas, luminarias y señalética.
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2d8c8, roughness: 0.7 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x263746, metalness: 0.62, roughness: 0.38 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x8bc9df, roughness: 0.2, metalness: 0.12, transparent: true, opacity: 0.38 });
    const warmLightMat = new THREE.MeshStandardMaterial({ color: 0xffe7b0, emissive: 0xffd78a, emissiveIntensity: 0.65, roughness: 0.35 });
    const accentMat = new THREE.MeshStandardMaterial({ color: venue.color, roughness: 0.52 });
    const addProp = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, collider?: [number, number, number]) => {
      const prop = new THREE.Mesh(geometry, material);
      prop.position.set(x, y, z);
      prop.scale.set(sx, sy, sz);
      prop.castShadow = false;
      prop.receiveShadow = false;
      scene.add(prop);
      if (collider) addCollider(x, y, z, collider[0], collider[1], collider[2], venue.id + '_detail_' + Math.round(x * 10) + '_' + Math.round(z * 10));
      return prop;
    };
    // Zócalos perimetrales y luminarias lineales: aportan escala y evitan paredes vacías.
    for (const side of [-1, 1]) {
      const skirting = new THREE.Mesh(new THREE.BoxGeometry(venue.w - 1.2, 0.22, 0.16), darkMetalMat);
      skirting.position.set(venue.x, baseY + 0.22, venue.z + side * (venue.d / 2 - 0.55));
      scene.add(skirting);
      const ceilingStrip = new THREE.Mesh(new THREE.BoxGeometry(Math.max(3, venue.w * 0.52), 0.12, 0.34), warmLightMat);
      ceilingStrip.position.set(venue.x, baseY + venue.h - 0.48, venue.z + side * 3.1);
      scene.add(ceilingStrip);
    }
    // Señal de orientación interior, visible desde la entrada.
    const wayfinding = new THREE.Mesh(new THREE.BoxGeometry(Math.min(venue.w * 0.48, 8), 0.62, 0.12), accentMat);
    wayfinding.position.set(venue.x, baseY + venue.h - 1.9, venue.z - venue.d * 0.28);
    scene.add(wayfinding);
    // Marcos de ventanas altas y paneles de vidrio según el uso del local.
    if (venue.style === 'office' || venue.style === 'apartment' || venue.style === 'restaurant' || venue.style === 'mall') {
      for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.65, 3.4), darkMetalMat);
        frame.position.set(venue.x + side * (venue.w / 2 - 0.3), baseY + 3.1, venue.z - venue.d * 0.12);
        scene.add(frame);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.38, 3.05), glassMat);
        pane.position.set(frame.position.x, frame.position.y, frame.position.z);
        scene.add(pane);
      }
    }
    if (venue.style === 'restaurant') {
      // Mesas y sillas funcionales: no bloquean el paso y registran un punto de asiento.
      const sitSpots = (scene.userData.sittableSeats ??= []) as Array<{ x:number; y:number; z:number; yaw:number; venueId:string; label:string }>;
      for (const dx of [-venue.w * 0.25, venue.w * 0.25]) {
        for (const dz of [-venue.d * 0.18, venue.d * 0.22]) {
          addProp(new THREE.BoxGeometry(2.7, 0.16, 1.8), venueFurnitureMat, venue.x + dx, baseY + 0.92, venue.z + dz, 1, 1, 1, [2.8, 1.0, 1.9]);
          for (const chairX of [-2.25, 2.25]) {
            const sx=venue.x+dx+chairX, sz=venue.z+dz;
            const seat=new THREE.Mesh(new THREE.BoxGeometry(0.78,0.14,0.78),accentMat);
            seat.position.set(sx,baseY+0.48,sz); seat.castShadow=true; scene.add(seat);
            const back=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.82,0.78),accentMat);
            back.position.set(sx+(chairX<0?-0.31:0.31),baseY+0.91,sz); back.castShadow=true; scene.add(back);
            for(const lx of [-0.29,0.29]) for(const lz of [-0.29,0.29]) {
              const leg=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.46,0.09),darkMetalMat);
              leg.position.set(sx+lx,baseY+0.23,sz+lz); scene.add(leg);
            }
            sitSpots.push({x:sx,y:baseY,z:sz,yaw:chairX<0?Math.PI/2:-Math.PI/2,venueId:venue.id,label:'Cevichería · Mesa'});
          }
        }
      }
      const foodCounter=new THREE.Mesh(new THREE.BoxGeometry(2.4,1.05,0.85),venueFurnitureMat);
      foodCounter.position.set(venue.x+venue.w*0.22,baseY+0.52,venue.z-venue.d*0.22);
      foodCounter.castShadow=true; scene.add(foodCounter);
      addCollider(foodCounter.position.x,baseY+0.52,foodCounter.position.z,2.45,1.1,0.9,venue.id+'_food_counter');
      addProp(new THREE.BoxGeometry(3.8,0.12,0.08),trimMat,venue.x,baseY+3.15,venue.z-venue.d/2+0.7);
    } else if (venue.style === 'office') {
      // Recepción ejecutiva, escritorios y monitores.
      for (const dx of [-venue.w * 0.24, venue.w * 0.24]) {
        addProp(new THREE.BoxGeometry(4.2, 0.18, 1.8), darkMetalMat, venue.x + dx, baseY + 0.95, venue.z - 2.5, 1, 1, 1, [4.25, 1.0, 1.85]);
        addProp(new THREE.BoxGeometry(1.05, 0.72, 0.12), darkMetalMat, venue.x + dx, baseY + 1.42, venue.z - 2.9);
        addProp(new THREE.BoxGeometry(0.72, 0.46, 0.08), glassMat, venue.x + dx, baseY + 1.44, venue.z - 2.82);
      }
      addProp(new THREE.BoxGeometry(5.2, 1.15, 1.1), accentMat, venue.x, baseY + 0.58, venue.z + venue.d * 0.28, 1, 1, 1, [5.25, 1.2, 1.15]);
    } else if (venue.style === 'apartment' || venue.style === 'sierraHome') {
      // Sala doméstica: sofá, mesa baja, alfombra y cama compacta.
      addProp(new THREE.BoxGeometry(4.6, 0.72, 1.55), accentMat, venue.x - venue.w * 0.22, baseY + 0.48, venue.z - 2.6, 1, 1, 1, [4.65, 0.8, 1.6]);
      addProp(new THREE.BoxGeometry(2.6, 0.22, 1.25), venueFurnitureMat, venue.x - venue.w * 0.2, baseY + 0.55, venue.z + 1.0, 1, 1, 1, [2.65, 0.65, 1.3]);
      addProp(new THREE.BoxGeometry(3.8, 0.48, 2.3), trimMat, venue.x + venue.w * 0.22, baseY + 0.32, venue.z + venue.d * 0.22, 1, 1, 1, [3.85, 0.55, 2.35]);
      addProp(new THREE.BoxGeometry(2.1, 1.3, 0.12), venueFurnitureMat, venue.x, baseY + 2.25, venue.z - venue.d / 2 + 0.6);
    } else if (venue.style === 'warehouse' || venue.style === 'hangar') {
      // Estanterías metálicas, pallets y cajas de carga con pasillo central despejado.
      for (const side of [-1, 1]) {
        const rackX = venue.x + side * venue.w * 0.34;
        addProp(new THREE.BoxGeometry(0.22, 3.4, venue.d * 0.56), darkMetalMat, rackX, baseY + 1.7, venue.z - 1.2, 1, 1, 1, [0.28, 3.5, venue.d * 0.56]);
        for (const level of [0.85, 1.9, 2.95]) {
          addProp(new THREE.BoxGeometry(1.1, 0.16, venue.d * 0.54), accentMat, rackX, baseY + level, venue.z - 1.2);
        }
        addProp(new THREE.BoxGeometry(1.7, 1.5, 1.5), venueFurnitureMat, rackX - side * 1.1, baseY + 0.78, venue.z + venue.d * 0.22, 1, 1, 1, [1.75, 1.55, 1.55]);
      }
      for (const dx of [-2.4, 0, 2.4]) {
        addProp(new THREE.BoxGeometry(1.8, 0.22, 1.5), venueFurnitureMat, venue.x + dx, baseY + 0.18, venue.z + venue.d * 0.32, 1, 1, 1, [1.85, 0.28, 1.55]);
      }
    } else if (venue.style === 'workshop') {
      // Panel de herramientas, neumáticos y elevador visual para el área mecánica.
      addProp(new THREE.BoxGeometry(5.8, 2.1, 0.16), darkMetalMat, venue.x, baseY + 2.2, venue.z - venue.d / 2 + 0.65);
      for (const dx of [-2, -0.7, 0.7, 2]) {
        addProp(new THREE.BoxGeometry(0.28, 1.0, 0.2), accentMat, venue.x + dx, baseY + 2.2, venue.z - venue.d / 2 + 0.52);
      }
      for (const dx of [-venue.w * 0.3, venue.w * 0.3]) {
        addProp(new THREE.CylinderGeometry(0.72, 0.72, 0.28, 16), darkMetalMat, venue.x + dx, baseY + 0.75, venue.z + venue.d * 0.2, 1, 1, 1, [1.5, 1.5, 1.5]);
      }
      addProp(new THREE.BoxGeometry(6.5, 0.16, 2.2), accentMat, venue.x, baseY + 0.15, venue.z + venue.d * 0.28);
    } else if (venue.style === 'textile') {
      // Mesas de corte, máquinas de coser y rollos de tela.
      for (const dx of [-venue.w * 0.27, venue.w * 0.27]) {
        addProp(new THREE.BoxGeometry(4.4, 0.22, 1.8), venueFurnitureMat, venue.x + dx, baseY + 0.92, venue.z - 1.8, 1, 1, 1, [4.45, 1.0, 1.85]);
        addProp(new THREE.BoxGeometry(1.0, 0.75, 0.75), darkMetalMat, venue.x + dx, baseY + 1.38, venue.z - 1.8);
        addProp(new THREE.CylinderGeometry(0.22, 0.22, 1.4, 12), accentMat, venue.x + dx, baseY + 1.65, venue.z + 3.2);
      }
    } else if (venue.style === 'gallery' || venue.style === 'mall') {
      // Mostradores de tienda, maniquíes estilizados y jardineras en zonas laterales.
      for (const dx of [-venue.w * 0.34, venue.w * 0.34]) {
        addProp(new THREE.BoxGeometry(2.8, 1.0, 1.2), accentMat, venue.x + dx, baseY + 0.55, venue.z + venue.d * 0.27, 1, 1, 1, [2.85, 1.05, 1.25]);
        addProp(new THREE.CylinderGeometry(0.34, 0.48, 1.55, 10), trimMat, venue.x + dx, baseY + 1.45, venue.z - venue.d * 0.24);
        addProp(new THREE.SphereGeometry(0.28, 10, 8), trimMat, venue.x + dx, baseY + 2.35, venue.z - venue.d * 0.24);
      }
    } else if (venue.style === 'station') {
      // Panel de rutas y postes de señalización en andenes.
      const routeBoard = addProp(new THREE.BoxGeometry(5.2, 1.7, 0.14), darkMetalMat, venue.x, baseY + 3.2, venue.z - venue.d / 2 + 0.55);
      addProp(new THREE.BoxGeometry(4.7, 1.25, 0.08), glassMat, routeBoard.position.x, routeBoard.position.y, routeBoard.position.z + 0.1);
      for (const dx of [-venue.w * 0.36, venue.w * 0.36]) {
        addProp(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 8), accentMat, venue.x + dx, baseY + 1.3, venue.z + venue.d * 0.22);
      }
    }
    if (venue.id === 'estacion_central') continue; // La estación queda despejada del cruce; el Metro conserva su lógica de embarque.
    missionVenueZones.push({
      id: venue.id,
      name: venue.name,
      kind: venue.style === 'office' ? 'banco' : venue.style === 'apartment' || venue.style === 'sierraHome' ? 'home' : 'bodega',
      minX: venue.x - venue.w / 2 + 0.65,
      maxX: venue.x + venue.w / 2 - 0.65,
      minZ: venue.z - venue.d / 2 + 0.65,
      maxZ: venue.z + venue.d / 2 - 0.65,
      roofY: baseY + venue.h,
      light,
    });
  }

  const airportTerminalInteriorLight = new THREE.PointLight(0xffe8cf, isSoftwareGl ? 4.5 : 7.5, 92, 1.5);
  airportTerminalInteriorLight.position.set(-195, 9.2, -935);
  scene.add(airportTerminalInteriorLight);

  const gamarraShopLights = GAMARRA_SHOP_INTERIORS.map((shop) => {
    const light = new THREE.PointLight(0xffe6c2, 2.4, 18, 1.8);
    light.position.set(shop.x, 4.8, shop.frontZ + shop.depth * 0.5);
    scene.add(light);
    return light;
  });
  const sierraChapelZones: InteriorZoneDef[] = SIERRA_VILLAGES.map((village, index) => {
    const light = new THREE.PointLight(0xffe7bd, 1.9, 20, 1.8);
    const floorY = hillHeightAt(village.x, village.z);
    light.position.set(village.x, floorY + 6.4, village.z);
    scene.add(light);
    return {
      id: 'sierra_chapel_' + index,
      name: 'Capilla de ' + village.name,
      kind: 'home' as const,
      minX: village.x - 3.55, maxX: village.x + 3.55,
      minZ: village.z - 5.45, maxZ: village.z + 5.45,
      roofY: floorY + 9.1,
      light,
    };
  });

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
      id: 'local_mayta_capac',
      name: 'Local Vecinal Mayta Cápac',
      kind: 'bodega',
      minX: 39,
      maxX: 91,
      minZ: -680,
      maxZ: -640,
      roofY: 13,
      light: maytaLocalLight,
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
      kind: 'home',
      minX: -115,
      maxX: -99,
      minZ: 214,
      maxZ: 230,
      roofY: 3.8,
      light: casaMirafloresLight,
    },
    {
      id: 'casa_centro',
      name: 'Casa Urbana · Lima Centro',
      kind: 'home',
      minX: 207,
      maxX: 223,
      minZ: 214,
      maxZ: 230,
      roofY: 3.8,
      light: casaCentroLight,
    },
    {
      id: 'airport_terminal',
      name: 'Terminal Internacional Jorge Chávez',
      kind: 'bodega',
      minX: -235,
      maxX: -155,
      minZ: -947,
      maxZ: -923,
      roofY: 12,
      light: airportTerminalInteriorLight,
    },
    ...missionVenueZones,
    ...GAMARRA_SHOP_INTERIORS.map((shop, index) => ({
      id: shop.id, name: shop.name, kind: 'bodega' as const,
      minX: shop.x - shop.width / 2 + 0.35, maxX: shop.x + shop.width / 2 - 0.35,
      minZ: shop.frontZ + 0.25, maxZ: shop.frontZ + shop.depth - 0.25,
      roofY: 5.8, light: gamarraShopLights[index],
    })),
    ...sierraChapelZones,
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
      id: 'door_mayta_local',
      interiorId: 'local_mayta_capac',
      hingeX: 63.3,
      hingeY: 0,
      hingeZ: -639,
      baseAngle: 0,
      width: 3.4,
      height: 2.8,
      thickness: 0.16,
      color: 0x0284c7,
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
      // Entrada al sur: coincide con el porche y mira a la calle transversal z=195.
      hingeX: -108.1,
      hingeY: 0,
      hingeZ: 214,
      baseAngle: Math.PI,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x92400e,
      glass: false,
    },
    {
      id: 'door_casa_centro',
      interiorId: 'casa_centro',
      // Entrada al sur: coincide con el porche y mira a la calle transversal z=195.
      hingeX: 213.9,
      hingeY: 0,
      hingeZ: 214,
      baseAngle: Math.PI,
      width: 2.2,
      height: 2.55,
      thickness: 0.12,
      color: 0x0f766e,
      glass: false,
    },
    {
      id: 'door_airport_terminal',
      interiorId: 'airport_terminal',
      hingeX: -196.6,
      hingeY: 0,
      hingeZ: -922,
      baseAngle: 0,
      width: 3.2,
      height: 2.8,
      thickness: 0.14,
      color: 0x3f6f8a,
      glass: true,
    },
    ...MISSION_INTERIOR_VENUES.filter((venue) => venue.id !== 'gran_mall' && venue.id !== 'taller_lima_interior' && venue.id !== 'mercado_san_martin' && venue.style !== 'station').map((venue) => {
      const width = venue.style === 'mall' || venue.style === 'station' || venue.style === 'hangar' ? 3.2 : 2.4;
      return {
        id: 'door_' + venue.id, interiorId: venue.id,
        hingeX: venue.x - width / 2, hingeY: groundHeightAt(venue.x, venue.z),
        hingeZ: venue.z + venue.d / 2 - 0.24, baseAngle: 0,
        width, height: 2.65, thickness: 0.14,
        color: venue.color, glass: true,
      };
    }),
    ...GAMARRA_SHOP_INTERIORS.map((shop) => ({
      id: 'door_' + shop.id, interiorId: shop.id,
      // Alinear la hoja con el centro del vano; dejar la zona de activación accesible desde la vereda.
      hingeX: shop.x + 1.1, hingeY: 0, hingeZ: shop.frontZ + 0.17,
      baseAngle: Math.PI, width: 2.2, height: 2.55, thickness: 0.12,
      color: shop.color, glass: true,
    })),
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
      id: 'loot_casa_familiar',
      interiorId: 'casa_miraflores',
      kind: 'home',
      label: '[E] Casa Familiar: descansar, recuperar salud y guardar partida',
      x: -103,
      y: 0,
      z: 222,
      rewardCash: 0,
      wantedIncrease: 0,
    },
    {
      id: 'loot_casa_centro',
      interiorId: 'casa_centro',
      kind: 'home',
      label: '[E] Casa Urbana: descansar, recuperar salud y guardar partida',
      x: 219,
      y: 0,
      z: 222,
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

  // Todas las tiendas/locales comerciales con interior reciben un punto de caja
  // apuntable. Se excluyen viviendas, talleres, estaciones, almacenes y oficinas.
  const commercialVenueLoot: Array<Omit<InteriorLootSpot, 'cooldown' | 'markerMesh'>> =
    MISSION_INTERIOR_VENUES
      .filter((venue) =>
        venue.id !== 'gran_mall' &&
        (venue.style === 'gallery' || venue.style === 'textile' || venue.style === 'restaurant')
      )
      .map((venue) => ({
        id: 'loot_' + venue.id + '_register',
        interiorId: venue.id,
        kind: 'register' as const,
        label: '[Apuntar] Robar caja de ' + venue.name,
        x: venue.x + venue.w * 0.22,
        y: 0,
        z: venue.z - venue.d * 0.22,
        rewardCash: venue.id === 'mercado_san_martin' ? 650 : 500,
        wantedIncrease: 1,
      }));

  const gamarraShopLoot: Array<Omit<InteriorLootSpot, 'cooldown' | 'markerMesh'>> =
    GAMARRA_SHOP_INTERIORS.map((shop) => ({
      id: 'loot_' + shop.id + '_register',
      interiorId: shop.id,
      kind: 'register' as const,
      label: '[Apuntar] Robar caja de ' + shop.name,
      x: shop.x,
      y: 0,
      z: shop.frontZ + shop.depth - 1.1,
      rewardCash: 480,
      wantedIncrease: 1,
    }));

  lootDefs.push(...commercialVenueLoot, ...gamarraShopLoot);

  const interiorLootSpots: InteriorLootSpot[] = lootDefs.map((ld) => {
    const markerColor = ld.kind === 'stash' || ld.kind === 'home' ? 0x38bdf8 : 0xfacc15;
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

/** Rotonda de la Torre Javier Prado (centro de ambas avenidas): anillo de 32.5 a 48.5 m. */
export const TOWER_ROUNDABOUT = { x: 0, z: -195, r: 40.5, width: 16, inner: 32.5 } as const;
