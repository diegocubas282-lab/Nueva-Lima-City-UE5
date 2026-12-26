import * as THREE from 'three';
import { InteriorKit, M } from './interiorDecor';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/**
 * Sala con marco base (rot 0..3) y kits laterales. `p(r, x, z)` convierte una posición del marco de la sala
 * (z + hacia la puerta) a las coordenadas locales del kit rotado r, donde el frente del mueble mira a +z local.
 * r=0 pared del fondo, r=1 pared oeste (mira al este), r=2 pared de la puerta, r=3 pared este (mira al oeste).
 */
class Room {
  private kits: InteriorKit[] = [];
  constructor(private scene: THREE.Scene, private add: AddCollider, private ox: number, private oy: number, private oz: number, private rot: number, private tag: string) {}
  k(r = 0) {
    const k = new InteriorKit(this.scene, this.add, { ox: this.ox, oy: this.oy, oz: this.oz, rot: (((this.rot + r) % 4) as 0 | 1 | 2 | 3) }, this.tag);
    this.kits.push(k);
    return k;
  }
  static p(r: number, x: number, z: number): [number, number] {
    return r === 0 ? [x, z] : r === 1 ? [-z, x] : r === 2 ? [-x, -z] : [z, -x];
  }
  flush() { this.kits.forEach((k) => k.flush()); }
}
const P = Room.p;

/** Pequeño helper: kit por rotación relativa, cacheado. */
const mk = (room: Room) => {
  const cache: InteriorKit[] = [];
  return (r: number) => (cache[r] ??= room.k(r));
};

export interface RoomSpec { scene: THREE.Scene; add: AddCollider; ox: number; oy: number; oz: number; rot?: 0 | 1 | 2 | 3; w: number; d: number; h: number; tag: string; color?: number }

// ─────────────── Bodega Don Lucho ───────────────
export const decorateBodega = (s: RoomSpec) => {
  const R = new Room(s.scene, s.add, s.ox, s.oy, s.oz, 0, s.tag); const K = mk(R);
  const k = K(0), W = K(1), E = K(3), F = K(2);
  k.baseboard(20, 20, M.woodDark(), 0.18);
  k.ceilingLights(20, 20, 3.8, 3, 3);
  k.rug(0, 6.2, 2.8, 3.4, 0x7c2d12, 0xf5d28a);
  // Estantería de fondo con abarrotes
  for (let i = 0; i < 7; i++) k.shelfUnit((i - 3) * 2.6, -9.45, 2.4, 0.5, 2.35, 0, true, i);
  // Mostrador: caja, balanza, vitrina de dulces y rotisserie
  k.box(M.steel(), 0.36, 0.05, 0.3, 1.6, 1.17, -4.0); k.box(M.dark(), 0.06, 0.28, 0.06, 1.6, 1.22, -4.1); k.box(M.white(), 0.32, 0.02, 0.26, 1.6, 1.5, -4.0);
  k.box(M.glass(), 1.6, 0.5, 0.5, -0.1, 1.17, -3.9);
  for (let i = 0; i < 6; i++) k.box(M.paint([0xdc2626, 0xfacc15, 0x16a34a, 0xf97316, 0x2563eb, 0xe879f9][i]), 0.18, 0.1, 0.18, -0.75 + i * 0.26, 1.19, -3.9);
  k.box(M.steel(), 1.6, 0.85, 0.7, 3.4, 1.17, -4.0, false); // rotisserie
  k.box(M.glass(), 1.45, 0.6, 0.04, 3.4, 1.27, -3.62);
  k.box(M.orange(), 1.3, 0.05, 0.4, 3.4, 1.22, -4.05);
  for (let i = 0; i < 4; i++) k.sph(M.fabric(0xb4651f), 0.17, 2.85 + i * 0.37, 1.67, -4.0, 0.8);
  k.label('POLLO A LA BRASA', '#fff', '#b91c1c', 2.2, 0.55, 3.4, 2.3, -4.9, 's');
  // Pared oeste: refrigeradoras de bebidas
  for (let i = 0; i < 5; i++) { const [x, z] = P(1, -9.4, -2.2 + i * 0.95); W.fridge(x, z, 0.9, 1.95, true); }
  { const [x, z] = P(1, -9.7, 2.6); W.label('GASEOSAS · HELADOS', '#fff', '#0369a1', 3.2, 0.5, x, 2.7, z, 's'); }
  // Pared este: góndolas, sacos y cajas de cerveza
  for (let i = 0; i < 4; i++) { const [x, z] = P(3, 9.35, -2 + i * 2.2); E.shelfUnit(x, z, 2.0, 0.5, 1.9, 0, true, i + 3); }
  for (let i = 0; i < 3; i++) { const [, z] = P(3, 9.0, 0); E.pallet(8.4 - 1.1 * i, z, 1.0, 1.0, 1 + (i % 2)); }
  // Góndola central doble
  k.shelfUnit(-4.0, 3.0, 2.2, 0.55, 1.5, 0, true, 5); F.shelfUnit(...P(2, -4.0, 2.4), 2.2, 0.55, 1.5, 0, true, 2);
  k.shelfUnit(4.0, 3.0, 2.2, 0.55, 1.5, 0, true, 1); F.shelfUnit(...P(2, 4.0, 2.4), 2.2, 0.55, 1.5, 0, true, 4);
  // Pared de la puerta: cartel y canastas de fruta
  { const [x, z] = P(2, -6.5, 9.7); F.label('SE ACEPTA YAPE / PLIN', '#fff', '#6d28d9', 3.4, 0.6, x, 2.4, z, 's'); }
  k.crate(-7.8, 7.8, 0.6, 0xc2410c); k.crate(-7.8, 6.9, 0.6, 0x65a30d); k.crate(-7.0, 7.8, 0.6, 0xfacc15); k.plant(8.2, 8.2, 1.2);
  k.pendants([[-6, 6], [6, 6], [0, -1]], 3.8);
  R.flush();
};

// ─────────────── Refugio / JATO ───────────────
export const decorateJato = (s: RoomSpec) => {
  const R = new Room(s.scene, s.add, s.ox, s.oy, s.oz, 0, s.tag); const K = mk(R);
  const k = K(0), W = K(1), E = K(3);
  k.baseboard(20, 20, M.dark(), 0.16);
  k.ceilingLights(20, 20, 3.8, 3, 3);
  k.rug(0, 6.5, 4.0, 3.0, 0x1e3a5f, 0x93c5fd);
  // Mesa de planificación (existente en x=-4,z=0) → sillas y mapa
  for (const dz of [-1.4, 0, 1.4]) { k.chair(-6.0, dz, M.dark(), Math.PI / 2); k.chair(-2.0, dz, M.dark(), -Math.PI / 2); }
  k.box(M.paint(0xe7d9b0), 1.8, 0.01, 3.2, -4, 0.86, 0); k.box(M.red(), 0.12, 0.12, 0.12, -4.2, 0.87, -0.5); k.box(M.blue(), 0.12, 0.12, 0.12, -3.7, 0.87, 0.6);
  k.lamp(-4, -2.4, 1.3);
  // Pared del fondo: tablero de operaciones, mapa de Lima y laptops
  k.art(1, 0, 2.5, -9.7, 's', 4.8, 1.5);
  k.label('JATO · SAN MARTÍN DE PORRES', '#e0f2fe', '#075985', 5.2, 0.7, 0, 3.3, -9.75, 's', 'Refugio operativo');
  for (let i = 0; i < 3; i++) { const x = -3 + i * 3; k.desk(x, -8.2, 2.2, 0.8); k.monitor(x - 0.45, -8.3); k.monitor(x + 0.45, -8.3); k.officeChair(x, -7.2); }
  // Pared oeste: literas, casilleros y armería ficticia (estante con cajas)
  for (let i = 0; i < 3; i++) { const [x, z] = P(1, -8.7, -4 + i * 3.3); W.bed(x, z, [0x3f6212, 0x1e3a8a, 0x7f1d1d][i], 0, 1.0, 2.0); }
  for (let i = 0; i < 5; i++) { const [x, z] = P(3, 9.35, -6 + i * 1.0); E.box(M.metal(), 0.8, 1.9, 0.5, x, 0, z, true); E.box(M.dark(), 0.02, 1.7, 0.02, x, 0.1, z + 0.26); }
  { const [x, z] = P(3, 9.7, 0); E.label('CASILLEROS', '#fff', '#0f172a', 2.0, 0.45, x, 2.3, z, 's'); }
  // Esquina: cocineta + mesa de comedor
  { const [x, z] = P(3, 9.3, 5.8); E.kitchen(x, z, 2.4); }
  k.diningSet(5.8, 5.0, 1.8, 0.9, 2, 0);
  k.fridge(7.2, -9.0, 0.9, 1.9);
  for (let i = 0; i < 3; i++) k.crate(4.3 + i * 0.7, -9.1, 0.65, 0x4d5b3c);
  k.sofa(-7.5, 7.5, 2.0, 0x3f3f46, Math.PI / 2);
  k.plant(8.5, 8.6, 1.1);
  k.pendants([[-4, 0], [5.8, 5.0]], 3.8);
  R.flush();
};

// ─────────────── Banco Metropolitano (puerta al oeste; marco rot 3 → z local + = oeste) ───────────────
export const decorateBanco = (s: RoomSpec) => {
  // Marco: local +z apunta a -x (hacia la puerta oeste). Local x = world z. Sala 26 (x) × 20 (z).
  const R = new Room(s.scene, s.add, s.ox, s.oy, s.oz, 3, s.tag); const K = mk(R);
  const k = K(0), L = K(1), Rt = K(3), F = K(2);
  k.baseboard(26, 20, M.woodDark(), 0.2);
  k.ceilingLights(26, 20, 4.2, 4, 3);
  k.rug(0, 6.5, 3.2, 5.0, 0x14532d, 0xe8d9a8);
  for (let i = 0; i < 3; i++) k.officeChair(-4 + i * 4, -2.2); // asientos de cajeros tras el mostrador
  // Zona de espera con sillones y cordones de fila
  k.sofa(-6, 6.5, 2.4, 0x14532d, Math.PI); k.sofa(6, 6.5, 2.4, 0x14532d, Math.PI);
  k.table(-6, 4.8, 1.0, 0.6, 0.45, M.woodDark()); k.table(6, 4.8, 1.0, 0.6, 0.45, M.woodDark());
  // Pared oeste (puerta) cajeros y pared este (bóveda): se coloca decoración en la pared del fondo
  for (let i = 0; i < 3; i++) k.atm(-10.5 + i * 1.2, -9.4);
  k.label('CAJEROS 24H', '#bbf7d0', '#14532d', 3.2, 0.5, -9.0, 2.5, -9.7, 's');
  // Oficinas de gerencia al fondo derecho
  k.desk(8.5, -8.0, 2.2, 1.0); k.monitor(8.5, -8.1); k.officeChair(8.5, -6.8); k.plant(11.5, -9.0, 1.2); k.plant(-11.7, 8.9, 1.1);
  k.art(2, 3.2, 2.5, -9.7, 's', 2.0, 1.4); k.art(0, 6.2, 2.5, -9.7, 's', 1.6, 1.1);
  // Columnas decorativas
  for (const x of [-8, 8]) for (const z of [3.5, -5]) k.column(x, z, 4.2, 0.6);
  // Reloj y logo
  k.label('BANCO METROPOLITANO', '#bbf7d0', '#052e16', 6.0, 0.9, 0, 3.8, -9.7, 's');
  k.pendants([[-6, 6.5], [6, 6.5]], 4.2);
  void L; void Rt; void F;
  R.flush();
};

// ─────────────── Casas ───────────────
export const decorateCasa = (s: RoomSpec & { variant: 'miraflores' | 'centro' }) => {
  const R = new Room(s.scene, s.add, s.ox, s.oy, s.oz, 0, s.tag); const K = mk(R);
  const k = K(0), W = K(1), E = K(3), F = K(2);
  const mir = s.variant === 'miraflores';
  k.baseboard(16, 16, M.white(), 0.16);
  k.ceilingLights(16, 16, 3.8, 2, 2);
  // Tabique de baño (esquina SE) y dormitorio (NO) se sugieren con muebles; sala al frente.
  // SALA (frente)
  k.rug(-2.2, 4.2, 3.6, 2.8, mir ? 0x7f1d1d : 0x1e3a5f, 0xe8d9a8);
  k.sofa(-2.2, 6.2, 2.4, mir ? 0x6b4f3a : 0x475569, Math.PI);
  k.sofa(-5.6, 3.8, 2.0, mir ? 0x6b4f3a : 0x475569, Math.PI / 2);
  k.table(-2.2, 4.2, 1.2, 0.7, 0.42, M.woodDark());
  k.tv(-2.2, 0.6, 0);
  k.lamp(-6.8, 6.2, 1.6); k.plant(-0.2, 6.9, 1.2);
  { const [x, z] = P(1, -7.7, 4.0); W.art(mir ? 1 : 3, x, 2.0, z, 's', 1.5, 1.0); }
  // COMEDOR + COCINA (rincón este)
  k.diningSet(4.0, 4.8, 1.8, 0.95, 2, 0);
  { const [x, z] = P(3, 7.3, 3.0); E.kitchen(x, z, 3.2); }
  { const [x, z] = P(3, 7.4, 0.2); E.fridge(x, z, 0.9, 1.9); }
  // DORMITORIO (fondo oeste)
  k.bed(-5.2, -5.9, mir ? 0x2563a8 : 0x9f1239, 0, 1.6, 2.0);
  k.nightstand(-3.7, -7.4); k.nightstand(-6.7, -7.4);
  k.wardrobe(-1.6, -7.4, 1.8, 0.6, 2.3);
  k.rug(-5.2, -3.9, 2.4, 1.4, 0x3f6212, 0xe8d9a8);
  // ESCRITORIO / ESTUDIO y BAÑO (fondo este)
  k.desk(2.2, -7.4, 1.5, 0.7); k.monitor(2.2, -7.5); k.officeChair(2.2, -6.4);
  k.box(M.paint(0xcbd5e1), 3.4, 2.7, 0.12, 5.8, 0, -3.0, true); // tabique de baño (lado norte)
  k.box(M.paint(0xcbd5e1), 0.12, 2.7, 3.3, 4.1, 0, -6.1, true);
  k.box(M.tile(), 3.4, 0.02, 4.4, 5.8, 0.02, -5.8);
  k.toilet(6.8, -7.5); k.sink(5.0, -7.5);
  k.box(M.white(), 0.9, 0.25, 0.9, 7.1, 0, -5.3); // ducha
  k.art(mir ? 2 : 0, 4.6, 2.0, -7.75, 's', 0.9, 0.7);
  k.label(mir ? 'HOGAR DULCE HOGAR' : 'BIENVENIDOS', '#fef3c7', '#7c2d12', 1.5, 0.45, -4.8, 2.3, 7.7, 'n');
  k.pendants([[-2.2, 4.2], [4.0, 4.8]], 3.8);
  void F;
  R.flush();
};

// ─────────────── Locales de misión (generic por estilo) ───────────────
export const decorateVenue = (s: RoomSpec & { style: string; name: string }) => {
  const R = new Room(s.scene, s.add, s.ox, s.oy, s.oz, 0, s.tag); const K = mk(R);
  const k = K(0), W = K(1), E = K(3);
  const { w, d, h, style } = s; const hw = w / 2, hd = d / 2;
  const accent = s.color ?? 0x888888; const hex = '#' + accent.toString(16).padStart(6, '0');
  k.baseboard(w - 0.6, d - 0.6, M.dark(), 0.2);
  k.ceilingBeams(w, d, h, Math.max(3.5, w / 7), M.dark());
  k.box(M.paint(accent), 3.2, 0.02, d * 0.35, 0, 0.012, hd - d * 0.18); // franja de color desde la puerta
  // Pilastras adosadas al muro (sin colisión) para romper la planitud de las paredes.
  const nCol = Math.max(2, Math.floor(d / 7));
  for (let i = 0; i <= nCol; i++) { const z = -hd + 3 + i * ((d - 6) / nCol); for (const sx of [-1, 1]) k.box(M.cream(), 0.5, h - 0.3, 0.4, sx * (hw - 0.7), 0, z); }
  k.label(s.name.split('·')[0].trim().toUpperCase(), '#fff', hex, Math.min(w * 0.5, 9), 0.8, 0, Math.min(h - 0.9, 3.6), -hd + 0.58, 's');

  const wo = -0.42; // distancia del eje del mueble a la pared
  const wallShelves = (n: number, mkr: (kk: InteriorKit, x: number, z: number, i: number) => void) => {
    for (let i = 0; i < n; i++) { const z = -hd + 3 + (i + 0.5) * ((d - 6) / n); { const [x, zz] = P(1, -hw + 0.9, z); mkr(W, x, zz, i); } { const [x, zz] = P(3, hw - 0.9, z); mkr(E, x, zz, i); } }
  };

  switch (style) {
    case 'workshop': {
      for (let i = 0; i < 3; i++) k.tires(-hw + 2.2 + i * 1.0, hd - 2.2, 3 + (i % 2));
      wallShelves(Math.max(2, Math.floor(d / 6)), (kk, x, z, i) => { kk.shelfUnit(x, z, 2.4, 0.55, 2.2, 0, true, i); });
      k.box(M.red(), 1.2, 1.5, 0.7, hw - 2.2, 0, -hd + 1.0, true); // caja de herramientas
      for (let i = 0; i < 4; i++) k.box(M.red(), 1.2, 0.18, 0.7, hw - 2.2, 0.35 + i * 0.35, -hd + 1.0 + 0.36);
      k.cyl(M.dark(), 0.35, 1.0, -hw + 2, 0, -hd + 1.2, true, 14); // tambor
      k.cyl(M.orange(), 0.35, 1.0, -hw + 3, 0, -hd + 1.2, true, 14);
      // puente elevador
      k.box(M.yellow(), 0.3, 2.6, 0.3, -3.2, 0, 2); k.box(M.yellow(), 0.3, 2.6, 0.3, 3.2, 0, 2); k.box(M.dark(), 7.2, 0.2, 0.7, 0, 0.1, 2);
      k.pendants([[-4, -2], [4, -2], [0, 4]], h);
      break;
    }
    case 'restaurant': {
      k.label('CEVICHE · TIRADITO · CHICHARRÓN', '#fff', '#0e7490', 7, 0.7, 0, 3.0, -hd + 0.6, 's');
      k.rug(0, 0, 4, 6, 0x0e7490, 0xfde68a);
      const barZ = -hd + 2.2;
      k.counter(0, barZ, Math.min(w * 0.5, 10), 1.0, M.woodLight(), M.dark());
      for (let i = 0; i < 6; i++) k.cyl(M.woodDark(), 0.22, 0.7, -3.3 + i * 1.3, 0, barZ + 1.0, true, 10);
      for (let i = 0; i < 12; i++) k.cyl(M.glass(), 0.05, 0.28, -4 + i * 0.7, 1.06, barZ);
      k.pendants([[-4, 0], [4, 0], [-4, 4], [4, 4]], h);
      for (const x of [-hw + 2.6, hw - 2.6]) for (const z of [hd - 3, hd - 6.5]) k.diningSet(x, z, 1.6, 0.9, 1, 0);
      // Acuario con peces, red de pesca y salvavidas
      k.box(M.dark(), 2.2, 0.7, 0.8, hw - 1.5, 0, -hd + 1.2, true); k.box(M.glass(), 2.0, 0.9, 0.7, hw - 1.5, 0.7, -hd + 1.2);
      for (let i = 0; i < 5; i++) k.sph(M.orange(), 0.07, hw - 2.1 + i * 0.3, 1.1 + (i % 2) * 0.2, -hd + 1.2, 0.7);
      wallShelves(2, (kk, x, z, i) => { kk.art(i + 1, x, 2.2, z + wo, 's', 1.4, 1.0); });
      break;
    }
    case 'office': {
      k.rug(0, hd - 5, 5, 3, 0x1e293b, 0x94a3b8);
      for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) { const x = sx * (hw - 4.5 - i * 0.2); const z = -hd + 3.5 + i * 3.4; k.desk(x, z, 1.8, 0.8); k.monitor(x, z - 0.1); k.officeChair(x, z + 1.0); k.box(M.paint(0xcbd5e1), 1.8, 0.9, 0.05, x, 0.76, z - 0.5); }
      for (const sx of [-4.5, 4.5]) { k.sofa(sx, hd - 1.8, 2.4, 0x1e293b, Math.PI); k.table(sx, hd - 3.3, 1.4, 0.7, 0.45, M.glass()); }
      wallShelves(3, (kk, x, z) => { kk.shelfUnit(x, z, 2.0, 0.4, 2.2, 0, false); kk.box(M.paint(0x1e3a8a), 1.8, 0.28, 0.3, x, 0.5, z + 0.1); kk.box(M.paint(0x7f1d1d), 1.6, 0.3, 0.3, x, 1.1, z + 0.1); kk.box(M.paint(0x14532d), 1.7, 0.3, 0.3, x, 1.7, z + 0.1); });
      k.plant(-hw + 1.5, hd - 1.5, 1.3); k.plant(hw - 1.5, hd - 1.5, 1.3);
      k.box(M.glass(), 0.06, 2.6, 4.5, -hw + 6, 0, -hd + 5, true); // sala de reuniones vidriada
      k.table(-hw + 3.2, -hd + 5, 1.2, 2.2); for (let i = 0; i < 3; i++) { k.chair(-hw + 2.2, -hd + 4 + i * 0.9, M.black(), Math.PI / 2); }
      break;
    }
    case 'apartment': case 'sierraHome': {
      const sierra = style === 'sierraHome';
      k.rug(-hw * 0.35, hd * 0.1, 4, 3, sierra ? 0x92400e : 0x0f766e, 0xe8d9a8);
      k.sofa(-hw * 0.35, hd * 0.5, 2.6, sierra ? 0x7c2d12 : 0x475569, Math.PI);
      k.table(-hw * 0.35, hd * 0.18, 1.3, 0.7, 0.42, M.woodDark()); k.tv(-hw * 0.35, -hd * 0.25, 0);
      k.bed(hw * 0.4, -hd * 0.3, sierra ? 0xb45309 : 0x0f766e, 0, 1.8, 2.0); k.nightstand(hw * 0.4 - 1.5, -hd + 0.8); k.nightstand(hw * 0.4 + 1.5, -hd + 0.8);
      k.wardrobe(hw * 0.4 + 3.4, -hd + 0.8, 1.6, 0.6, 2.2);
      k.diningSet(hw * 0.35, hd * 0.35, 1.8, 0.9, 2, 0);
      { const [x, z] = P(3, hw - 0.75, 0); E.kitchen(x, z, 3.4); }
      k.lamp(-hw + 1.2, hd - 1.2); k.plant(-hw + 1.2, -hd + 1.2, 1.4);
      { const [x, z] = P(1, -hw + 0.1, -2); W.window(x, 2.1, z, 's', 2.2, 1.3); }
      k.art(sierra ? 3 : 1, hw * 0.4, 2.2, -hd + 0.5, 's', 1.5, 1.0);
      break;
    }
    case 'warehouse': case 'hangar': {
      const hangar = style === 'hangar';
      if (hangar) {
        // Avioneta / jet privado
        const body = new THREE.CylinderGeometry(0.9, 0.7, 12, 14); body.rotateZ(Math.PI / 2);
        const jetMat = M.white();
        k.mesh(jetMat, body, 0, 1.9, 2.5);
        k.box(M.white(), 1.0, 0.1, 9.5, 0.4, 1.6, 2.5); k.box(M.white(), 0.6, 0.08, 3.2, -5.3, 2.2, 2.5); k.box(M.white(), 0.1, 1.6, 0.9, -5.4, 2.6, 2.5);
        k.box(M.blue(), 6, 0.12, 0.06, 0, 1.9, 3.38); k.box(M.dark(), 1.4, 0.35, 0.05, 3.3, 2.2, 3.35);
        for (const sz of [-1, 1]) k.cyl(M.steel(), 0.3, 1.4, 0.8, 1.3, 2.5 + sz * 2.6, false, 10);
        k.cyl(M.rubber(), 0.3, 0.2, 0, 0, 2.5, false, 12); k.cyl(M.rubber(), 0.3, 0.2, 2.2, 0, 1.2, false, 12); k.cyl(M.rubber(), 0.3, 0.2, 2.2, 0, 3.8, false, 12);
        k.collide(0, 2.5, 12.5, 1.9, 1.6); k.collide(0.4, 2.5, 2, 0.5, 9.8, 1.3);
      }
      wallShelves(Math.max(3, Math.floor(d / 4.5)), (kk, x, z, i) => { kk.box(M.metal(), 1.1, 3.2, 0.4, x, 0, z, true); for (const l of [0.8, 1.7, 2.6]) { kk.box(M.paint(0x475569), 1.15, 0.05, 0.45, x, l, z); kk.crate(x, z, 0.55, [0x9a6b3a, 0xb08968, 0x2563eb, 0xdc2626][(i + Math.round(l * 3)) % 4]); } });
      for (let i = 0; i < 4; i++) k.pallet(-hw * 0.45 + i * (hw * 0.3), hd - 3.2, 1.3, 1.1, 1 + (i % 3));
      for (let i = 0; i < 3; i++) k.cyl(i % 2 ? M.red() : M.blue(), 0.34, 1.0, hw * 0.45 - i * 0.8, 0, -hd + 1.2, true, 12);
      k.box(M.yellow(), 1.0, 1.6, 2.0, -hw * 0.45, 0, -hd + 2, true); k.box(M.dark(), 0.12, 2.2, 0.12, -hw * 0.45 + 0.5, 0, -hd + 3.0); // montacargas
      k.pendants([[-5, 0], [5, 0], [0, -5], [0, 5]], h);
      break;
    }
    case 'station': {
      k.box(M.yellow(), w - 2, 0.01, 0.4, 0, 0.012, -hd * 0.4); // franja táctil
      for (let i = 0; i < 4; i++) k.box(M.dark(), 0.1, 1.0, 0.9, -hw * 0.3 + i * 1.6, 0, hd * 0.2, true); // torniquetes
      for (let i = 0; i < 4; i++) k.box(M.black(), 0.25, 0.14, 0.4, -hw * 0.3 + i * 1.6, 1.0, hd * 0.2);
      k.vending(hw - 1.2, -hd + 1.2); k.vending(hw - 2.3, -hd + 1.2, 0x1d4ed8); k.atm(-hw + 1.2, -hd + 1.0);
      for (let i = 0; i < 3; i++) k.bench(-hw * 0.5 + i * 3, -hd + 3.2, 2.2);
      wallShelves(3, (kk, x, z, i) => { kk.label('L3 · ' + ['NORTE', 'CENTRO', 'SUR'][i], '#fff', '#1d4ed8', 2.4, 0.55, x, 2.9, z + wo, 's'); kk.art(i + 2, x, 1.7, z + wo, 's', 1.6, 1.0); });
      for (const sx of [-1, 1]) k.box(M.glass(), 0.06, 2.4, 4, sx * (hw - 4), 0, -hd + 3, false);
      k.pendants([[-6, 0], [6, 0]], h);
      break;
    }
    case 'textile': {
      k.fabricRolls(-hw + 2.2, hd - 1.5, 6, 1); k.fabricRolls(hw - 2.2, hd - 1.5, 6, 3);
      for (let i = 0; i < 3; i++) for (const sx of [-1, 1]) { k.sewing(sx * (hw * 0.28), -hd + 2.5 + i * 2.2); k.officeChair(sx * (hw * 0.28), -hd + 3.2 + i * 2.2); }
      wallShelves(3, (kk, x, z, i) => { kk.shelfUnit(x, z, 2.0, 0.5, 2.2, 0, false); for (let l = 0; l < 4; l++) kk.folded(x, 0.2 + l * 0.5, z + 0.05, 0.8, 0.5, i + l); });
      k.clothesRail(0, hd - 2.4, 3.0, 0, 2); k.mannequin(-1.6, -hd + 2.0, 0xd9d4c8, 0x7c3aed); k.mannequin(1.6, -hd + 2.0, 0xd9d4c8, 0x16a34a);
      k.pendants([[-4, 0], [4, 0]], h);
      break;
    }
    case 'gallery': case 'mall': {
      k.rug(0, 2, 5, 4, accent, 0xe8d9a8);
      for (let i = 0; i < 2; i++) for (const sx of [-1, 1]) { k.mannequin(sx * (hw * 0.55), -hd + 3 + i * 4.5, 0xd9d4c8, [0x2563eb, 0xdc2626, 0xfacc15, 0x16a34a][(i + (sx > 0 ? 1 : 0)) % 4]); }
      wallShelves(Math.max(2, Math.floor(d / 5)), (kk, x, z, i) => { kk.shelfUnit(x, z, 2.2, 0.5, 2.2, 0, false); kk.clothesRail(x, z + 0.6, 2.0, 0, i); });
      k.plant(-hw + 1.4, hd - 1.4, 1.4); k.plant(hw - 1.4, hd - 1.4, 1.4);
      k.bench(0, 0, 2.4); k.bench(0, -3, 2.4);
      k.pendants([[-4, 0], [4, 0], [0, 4]], h);
      break;
    }
    default: break;
  }
  R.flush();
};

// ─────────────── Tiendas de Gamarra ───────────────
export const decorateGamarraShop = (s: RoomSpec & { theme: 'urbano' | 'barrio' | 'elegante' }) => {
  // rot 2: local +z = hacia la puerta (z mundo menor). Sala 10 × 8.5, h 5.8. Existen racks laterales y mostrador al fondo.
  const R = new Room(s.scene, s.add, s.ox, s.oy, s.oz, 2, s.tag); const K = mk(R);
  const k = K(0), W = K(1), E = K(3);
  const hd = 4.25;
  k.baseboard(9.4, 8.1, M.dark(), 0.18);
  k.ceilingLights(10, 8.5, 5.8, 2, 2);
  const th = s.theme;
  const accent = s.color ?? 0x1d4ed8; const hex = '#' + accent.toString(16).padStart(6, '0');
  k.rug(0, 0.8, 2.6, 3.6, accent, 0xe8d9a8);
  k.label(th === 'urbano' ? 'URBAN LIMA SPORT' : th === 'barrio' ? 'TEXTILES GAMARRA' : 'MODA LA VICTORIA', '#fff', hex, 4.4, 0.8, 0, 3.7, -hd + 0.25, 's');
  // Detrás del mostrador: caja, vitrina, espejo grande y bolsas
  k.register(1.4, -hd + 1.1); k.box(M.glass(), 1.5, 0.35, 0.5, -1.0, 1.0, -hd + 1.1);
  k.box(M.glass(), 1.4, 2.2, 0.06, -3.0, 0.3, -hd + 0.25); k.box(M.steel(), 1.5, 2.3, 0.04, -3.0, 0.25, -hd + 0.22);
  for (let i = 0; i < 4; i++) k.box(M.paint([accent, 0xf8fafc, 0x111827, 0xfacc15][i]), 0.28, 0.4, 0.14, 1.0 + i * 0.35, 1.02 - 0.0, -hd + 0.6);
  // Probadores (esquina) con cortinas
  for (let i = 0; i < 2; i++) { const [x, z] = P(3, 4.4, 2.2 + i * 1.3); const kk = E; kk.box(M.paint(0xcbd5e1), 1.1, 2.3, 0.06, x, 0, z - 0.6, true); kk.box(M.fabric(i ? 0x7c3aed : 0xdc2626), 1.0, 2.0, 0.04, x, 0.1, z + 0.5); kk.box(M.steel(), 0.5, 1.5, 0.03, x, 0.5, z - 0.55); }
  { const [x, z] = P(3, 4.7, 3.0); E.label('PROBADORES', '#fff', '#111827', 1.5, 0.35, x, 2.55, z, 's'); }
  // Mesas de exhibición centrales + maniquíes
  const colors = th === 'urbano' ? [0x1d4ed8, 0xf8fafc, 0x111827, 0xdc2626] : th === 'barrio' ? [0x9a3412, 0xfacc15, 0x16a34a, 0x7c3aed] : [0x111827, 0xf5f5f4, 0x7f1d1d, 0x0f766e];
  k.table(-1.7, 0.0, 1.2, 0.8, 0.8, M.woodLight()); k.folded(-2.0, 0.8, 0, 0.5, 0.4, 0); k.folded(-1.45, 0.8, 0, 0.5, 0.4, 2);
  k.table(1.7, 0.4, 1.2, 0.8, 0.8, M.woodLight()); k.folded(1.45, 0.8, 0.4, 0.5, 0.4, 1); k.folded(2.0, 0.8, 0.4, 0.5, 0.4, 3);
  k.mannequin(-3.9, 2.8, 0xd9d4c8, colors[0]); k.mannequin(3.9, -1.2, 0xd9d4c8, colors[2]);
  k.mannequin(-3.9, 3.9, 0xd9d4c8, colors[3]);
  // Tallas en la pared + perchas + estantes extra
  { const [x, z] = P(1, -4.8, 0); W.label(th === 'urbano' ? 'POLOS · CASACAS' : th === 'barrio' ? 'TELAS Y RETAZOS' : 'VESTIDOS · TERNOS', '#fff', hex, 2.8, 0.5, x, 3.0, z, 's'); }
  { const [x, z] = P(3, 4.8, 0); E.label(th === 'urbano' ? 'ZAPATILLAS · GORRAS' : th === 'barrio' ? 'ENCAJES · BOTONES' : 'ACCESORIOS', '#fff', hex, 2.8, 0.5, x, 3.0, z, 's'); }
  k.art(1, 3.0, 2.4, -hd + 0.2, 's', 1.2, 0.9);
  if (th === 'urbano') { k.box(M.white(), 0.9, 0.4, 0.5, 2.5, 0, 2.8, true); k.box(M.red(), 0.9, 0.2, 0.5, 2.5, 0.4, 2.8); } // cajas de zapatillas
  if (th === 'barrio') k.fabricRolls(2.2, 3.4, 5, 2);
  k.plant(-4.3, hd - 0.7, 1.0);
  k.pendants([[0, 0.5]], 5.8);
  R.flush();
};
