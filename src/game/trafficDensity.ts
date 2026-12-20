import type { VehicleType } from './types';

/** Hora del día → multiplicador de tránsito (picos de la mañana y la tarde de Lima). */
const HOUR_KEYS: Array<[number, number]> = [
  [0, 0.22], [4, 0.18], [5.5, 0.4], [6.5, 1.1], [7.5, 1.75], [9, 1.6], [10.5, 1.05], [13, 1.15], [14.5, 1.0],
  [16.5, 1.3], [18, 1.95], [20, 1.75], [21.5, 0.95], [23, 0.5], [24, 0.22],
];

export function trafficTimeFactor(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  for (let i = 1; i < HOUR_KEYS.length; i++) {
    const [h1, v1] = HOUR_KEYS[i];
    if (h <= h1) {
      const [h0, v0] = HOUR_KEYS[i - 1];
      const t = (h - h0) / (h1 - h0 || 1);
      const e = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * e;
    }
  }
  return 0.22;
}

export type TrafficPhase = 'peak' | 'normal' | 'night';
export function trafficPhase(hour: number): TrafficPhase {
  const f = trafficTimeFactor(hour);
  return f >= 1.5 ? 'peak' : f >= 0.7 ? 'normal' : 'night';
}

/** Zona → densidad relativa (1 = calle residencial típica). */
export function trafficZoneFactor(x: number, z: number): number {
  if (x < -300) return 0.55;                       // Costa Verde
  if (x > 520) return 0.25;                        // sierra
  if (x > 405) return 0.4;                         // cerros
  if (z < -875) return 0.7;                        // aeropuerto
  if (Math.abs(x) < 22 && z > -250 && z < 262) return 1.85;   // Vía Expresa / Javier Prado
  if (z >= -420 && z <= -340) return 1.5;          // puentes del Rímac
  if (x > 195 && x < 345 && z > -110 && z < 210) return 1.9;  // Gamarra / La Victoria
  if (z < -404 && x < -140) return 0.95;           // puerto / zona logística
  if (z < -404) return 1.2;                        // S.M.P. / Habich / Evitamiento
  if (z > 20) return 1.35;                         // Miraflores / San Isidro
  return 1.5;                                      // Lima Centro
}

/** Tipos de vehículo según zona y hora (sin patrullas ni ambulancias). */
export function pickAmbientType(x: number, z: number, hour: number): VehicleType {
  const r = Math.random();
  const peak = trafficTimeFactor(hour) >= 1.5;
  const night = trafficTimeFactor(hour) < 0.7;
  const gamarra = x > 195 && x < 345 && z > -110 && z < 210;
  const smp = z < -404 && x > -140;
  if (night) return r < 0.5 ? 'taxi' : r < 0.78 ? 'sports' : r < 0.9 ? 'delivery' : 'moto';
  if (gamarra) return r < 0.34 ? 'combi' : r < 0.58 ? 'mototaxi' : r < 0.8 ? 'taxi' : r < 0.92 ? 'delivery' : 'sports';
  if (smp) return r < 0.28 ? 'mototaxi' : r < 0.52 ? 'combi' : r < 0.78 ? 'taxi' : r < 0.9 ? 'delivery' : 'sports';
  if (peak) return r < 0.34 ? 'combi' : r < 0.7 ? 'taxi' : r < 0.82 ? 'sports' : r < 0.92 ? 'delivery' : 'moto';
  return r < 0.4 ? 'taxi' : r < 0.58 ? 'combi' : r < 0.78 ? 'sports' : r < 0.9 ? 'delivery' : 'moto';
}
