import { GAMARRA_SHOP_INTERIORS, INTERIOR_MARKER_LOCATIONS, MISSION_INTERIOR_VENUES, WORLD_COLLIDERS } from './world';

export interface MapFootprint { x: number; z: number; w: number; d: number; color: string; kind: 'house' | 'building' | 'venue' | 'landmark'; }

let cache: MapFootprint[] | null = null;

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * Huellas de todo lo construido (casas, edificios, locales con interior, hospital, patio
 * portuario, deshuesadero...) tomadas del mundo ya generado, para que el minimapa y el
 * mapa de pausa muestren lo mismo que se ve en 3D. Se calcula una sola vez.
 */
export function getMapFootprints(): MapFootprint[] {
  if (cache) return cache;
  if (WORLD_COLLIDERS.length === 0) return [];
  const list: MapFootprint[] = [];
  for (const c of WORLD_COLLIDERS) {
    if (c.tag === 'new_residential_building') list.push({ x: c.x, z: c.z, w: c.w, d: c.d, color: '#a8957b', kind: 'house' });
    else if (c.tag === 'new_building') list.push({ x: c.x, z: c.z, w: c.w, d: c.d, color: c.h > 20 ? '#7c878c' : '#8f8f86', kind: 'building' });
  }
  for (const v of MISSION_INTERIOR_VENUES) list.push({ x: v.x, z: v.z, w: v.w, d: v.d, color: hex(v.color), kind: 'venue' });
  for (const s of GAMARRA_SHOP_INTERIORS) list.push({ x: s.x, z: s.frontZ + s.depth / 2, w: s.width, d: s.depth, color: hex(s.color), kind: 'venue' });
  // Negocios y viviendas con marcador: su parcela completa va coloreada con el color del marcador.
  const parcels: Record<string, [number, number, number, number]> = {
    'Mercado Don Lucho': [24, -96, 34, 34],
    'JATO · San Martín de Porres': [65, -621, 34, 34],
    'Mercado San Martín': [65, -660, 54, 42],
    'Taller Lima · Reparación': [130, -300, 22, 18],
    'Banco Metropolitano': [284, -163, 34, 38],
    'Casa Familiar · Miraflores': [-107, 222, 26, 26],
    'Casa Urbana · Lima Centro': [215, 222, 26, 26],
  };
  for (const poi of INTERIOR_MARKER_LOCATIONS) {
    const q = parcels[poi.name];
    if (q) list.push({ x: q[0], z: q[1], w: q[2], d: q[3], color: poi.color, kind: 'venue' });
  }
  list.push({ x: 190, z: -97, w: 40, d: 20, color: '#2f6b4f', kind: 'venue' });             // Comisaría
  list.push({ x: 195, z: -518, w: 22, d: 10, color: '#f1f5f9', kind: 'landmark' });           // Emergencia
  list.push({ x: -198, z: -620.5, w: 104, d: 21, color: '#5b6f86', kind: 'landmark' });       // Patio portuario
  list.push({ x: 455, z: -785, w: 78, d: 74, color: '#756b5b', kind: 'landmark' });           // Deshuesadero
  list.push({ x: -28, z: -616, w: 18, d: 18, color: '#b8b2a4', kind: 'landmark' });           // Óvalo Habich
  cache = list;
  return list;
}

/** Íconos fijos de servicios (se dibujan sobre su figura en ambos mapas). */
export const SERVICE_ICONS = [
  { x: 190, z: -97, name: 'Comisaría PNP Lima Centro', symbol: '★', color: '#2f6b4f' },
];
