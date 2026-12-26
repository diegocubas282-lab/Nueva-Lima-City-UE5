import * as THREE from 'three';
import { getTreeKit } from './treeKit';
import { LIMA_BUILDINGS, WORLD_COLLIDERS, groundHeightAt } from './world';
import { X_ROADS, Z_ROADS, roadSegments } from './mapRouting';

/**
 * Capa de decoración urbana: árboles de calle (ficus, molle, jacarandá), setos, arbustos, bancas,
 * basureros, hidrantes, postes de calle, buzones y plazas con fuente en las manzanas vacías.
 * Todo con InstancedMesh por celdas de 220 m (culling). El mobiliario tiene colisión (ver `solid`).
 */

// ---------- utilidades ----------
let seed = 20261208;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 0x100000000; };
const range = (a: number, b: number) => a + rnd() * (b - a);

const URBAN = { x0: -283, x1: 452, z0: -850, z1: 372 };
// zonas con diseño propio (no decorar): río, mall, bajada Armendáriz, deshuesadero, aeropuerto
const EXCLUDE: Array<[number, number, number, number]> = [
  [-300, 460, -432, -332],     // río Rímac y puentes
  [-250, -144, -840, -742],    // Gran Mall
  [-365, -240, 40, 250],       // Bajada Armendáriz y su empalme
  [395, 520, -845, -725],      // deshuesadero
  [-300, 200, -900, -850],     // aeropuerto
];
// Semiancho REAL de la calzada (mismos valores que verticalWidth/horizontalWidth de newWorld.ts, /2).
const hwZ = (z: number) => (z === -855 ? 11 : z === -595 || z === -195 ? 9.5 : 7);
const hwX = (x: number) => (x === 0 ? 13 : x === -130 || x === 260 ? 9.5 : 7);
/** Distancia al borde de la calzada más cercana (negativa = sobre el asfalto). */
function edgeDist(x: number, z: number): number {
  let m = distToRoads(x, z) - 7;
  for (const rx of X_ROADS) m = Math.min(m, Math.abs(x - rx) - hwX(rx));
  for (const rz of Z_ROADS) m = Math.min(m, Math.abs(z - rz) - hwZ(rz));
  return m;
}

const segs = roadSegments();
function distToRoads(x: number, z: number): number {
  let m = 1e9;
  for (const [a, b] of segs) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
    m = Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return m;
}

function inExclude(x: number, z: number): boolean {
  if (x < URBAN.x0 || x > URBAN.x1 || z < URBAN.z0 || z > URBAN.z1) return true;
  return EXCLUDE.some(([x0, x1, z0, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
}

function hitsSolid(x: number, z: number, margin: number): boolean {
  for (const b of LIMA_BUILDINGS) {
    if (Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin) return true;
  }
  for (const c of WORLD_COLLIDERS) {
    if (c.h < 0.4 || c.y - c.h / 2 > 3 || c.y + c.h / 2 < 0) continue;
    if (Math.abs(x - c.x) < c.w / 2 + margin && Math.abs(z - c.z) < c.d / 2 + margin) return true;
  }
  return false;
}

const flat = (x: number, z: number) => Math.abs(groundHeightAt(x, z)) < 0.06;

// ---------- instanciado por celdas ----------
const CELL = 110;
/** Celdas instanciadas con su centro, para ocultarlas por distancia desde el motor. */
export const STREETSCAPE_CELLS: Array<{ mesh: THREE.Object3D; cx: number; cz: number }> = [];
type Item = { m: THREE.Matrix4; c?: THREE.Color };
class Batch {
  private cells = new Map<string, Item[]>();
  constructor(private geo: THREE.BufferGeometry, private mat: THREE.Material, private name: string, private colored = false, private shadow = false) {}
  add(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, color?: number) {
    const o = new THREE.Object3D();
    o.position.set(x, y, z); o.rotation.y = ry; o.scale.set(sx, sy, sz); o.updateMatrix();
    const key = `${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`;
    const arr = this.cells.get(key) ?? [];
    arr.push({ m: o.matrix.clone(), c: color !== undefined ? new THREE.Color(color) : undefined });
    this.cells.set(key, arr);
  }
  flush(scene: THREE.Scene) {
    for (const [key, items] of this.cells) {
      const mesh = new THREE.InstancedMesh(this.geo, this.mat, items.length);
      items.forEach((it, i) => {
        mesh.setMatrixAt(i, it.m);
        if (this.colored) mesh.setColorAt(i, it.c ?? new THREE.Color(0xffffff));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.castShadow = this.shadow;
      mesh.name = `streetscape-${this.name}-${key}`;
      mesh.computeBoundingSphere();
      scene.add(mesh);
      const [kx, kz] = key.split('_').map(Number);
      STREETSCAPE_CELLS.push({ mesh, cx: (kx + 0.5) * CELL, cz: (kz + 0.5) * CELL });
    }
  }
}

export function buildStreetscape(scene: THREE.Scene): void {
  seed = 20261208;
  STREETSCAPE_CELLS.length = 0;
  const std = (color: number, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const white = std(0xffffff, 0.9);

  const kit = getTreeKit();
  const trunks = new Batch(kit.trunk, kit.barkMat, 'trunk', false, true);
  const crownBatches = kit.crowns.map((g, i) => new Batch(g, kit.leafMat, `crown${i}`, true, true));
  const cones = new Batch(kit.cypress, kit.leafMat, 'cypress', true, true);
  const shrubs = new Batch(kit.shrub, kit.leafMat, 'shrub', true);
  const palmTrunks = new Batch(kit.palmTrunk, kit.palmBarkMat, 'palm-trunk', false, true);
  const palmFronds = new Batch(kit.fronds, kit.frondMat, 'palm-fronds', true, true);
  const hedges = new Batch(new THREE.BoxGeometry(1, 1, 1), std(0x1c3f22, 0.95), 'hedge');
  const benchSeat = new Batch(new THREE.BoxGeometry(1.8, 0.1, 0.5), std(0x8b5a2b, 0.8), 'bench-seat');
  const benchBack = new Batch(new THREE.BoxGeometry(1.8, 0.45, 0.07), std(0x8b5a2b, 0.8), 'bench-back');
  const benchLeg = new Batch(new THREE.BoxGeometry(0.1, 0.45, 0.45), std(0x2b2f36, 0.5, 0.6), 'bench-leg');
  const binBody = new Batch(new THREE.CylinderGeometry(0.28, 0.24, 0.8, 12), std(0x2f6f4f, 0.6, 0.2), 'bin');
  const hydrant = new Batch(new THREE.CylinderGeometry(0.15, 0.18, 0.7, 10), std(0xc62828, 0.55, 0.2), 'hydrant');
  const hydrantCap = new Batch(new THREE.SphereGeometry(0.16, 10, 8), std(0xc62828, 0.55, 0.2), 'hydrant-cap');
  const mailbox = new Batch(new THREE.BoxGeometry(0.5, 0.9, 0.4), std(0x1d4ed8, 0.5, 0.3), 'mailbox');
  const poleMat = std(0x3a3f47, 0.5, 0.6);
  const poles = new Batch(new THREE.CylinderGeometry(0.045, 0.055, 3.2, 8), poleMat, 'signpole');
  const plateA = new Batch(new THREE.BoxGeometry(0.9, 0.22, 0.04), std(0x1d4ed8, 0.6), 'plate-a');
  const plateB = new Batch(new THREE.BoxGeometry(0.22, 0.9, 0.04), std(0x0f766e, 0.6), 'plate-b');
  const pot = new Batch(new THREE.CylinderGeometry(0.4, 0.3, 0.55, 12), std(0xb45309, 0.9), 'pot');
  const paving = new Batch(new THREE.BoxGeometry(1, 0.05, 1), std(0xcfc8b8, 0.95), 'paving');
  const flowers = new Batch(new THREE.IcosahedronGeometry(1, 0), white, 'flowers', true);
  const rim = new Batch(new THREE.CylinderGeometry(1, 1, 0.5, 28), std(0xb9b4a8, 0.9), 'fountain-rim');
  const water = new Batch(new THREE.CylinderGeometry(0.92, 0.92, 0.45, 28), new THREE.MeshStandardMaterial({ color: 0x3aa0c8, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 }), 'fountain-water');
  const pillar = new Batch(new THREE.CylinderGeometry(0.2, 0.3, 1, 12), std(0xd6d0c2, 0.85), 'fountain-pillar');

  // Colisiones del mobiliario urbano: se acumulan y se publican al final para no alterar la colocación.
  const pending: Array<{ x: number; y: number; z: number; w: number; h: number; d: number; tag: string }> = [];
  const solid = (x: number, z: number, w: number, d: number, h: number, tag: string) => {
    pending.push({ x, y: groundHeightAt(x, z) - 0.05, z, w, h, d, tag });
  };

  const GREENS = [0x2f7d3a, 0x3a8f43, 0x28683a, 0x4a9a3f, 0x35803c];
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

  const tree = (x: number, z: number, scale = 1) => {
    const kind = rnd();
    if (kind < 0.13) {
      // palmera
      const h = range(6, 9.5) * scale;
      palmTrunks.add(x, 0, z, scale, h, scale, rnd() * 6);
      solid(x, z, 0.5, 0.5, 4, 'street_palm');
      palmFronds.add(x, h, z, scale, scale, scale, rnd() * 6, pick([0x5c9b45, 0x4f8c3c, 0x6aa24a]));
    } else if (kind < 0.28) {
      // ciprés esbelto
      const h = range(4.5, 6.5) * scale;
      trunks.add(x, 0, z, 0.35, 0.6 * scale, 0.35);
      solid(x, z, 0.45, 0.45, 3, 'street_tree');
      cones.add(x, 0.4 + h / 2, z, 1.0 * scale, h / 2, 1.0 * scale, rnd() * 6, pick([0x2e6b3a, 0x275d34, 0x336f3c]));
    } else {
      const jac = kind < 0.4; // jacarandá
      const th = range(2.4, 3.2) * scale;
      const r = range(2.1, 2.9) * scale;
      trunks.add(x, 0, z, scale, th, scale, rnd() * 6);
      solid(x, z, 0.6 * scale, 0.6 * scale, th, 'street_tree');
      const col = jac ? pick([0xa07ad4, 0xb48be0, 0x9468c8]) : pick(GREENS);
      const cb = pick(crownBatches);
      cb.add(x, th + r * 0.5, z, r, r, r, rnd() * 6, col);
      if (rnd() < 0.5) pick(crownBatches).add(x + range(-0.9, 0.9) * scale, th + r * 0.05, z + range(-0.9, 0.9) * scale, r * 0.7, r * 0.7, r * 0.7, rnd() * 6, jac ? 0x9468c8 : pick(GREENS));
    }
  };
  const shrub = (x: number, z: number, s = 1) => {
    const bloom = rnd() < 0.22;
    shrubs.add(x, 0.4 * s, z, 0.85 * s, 0.55 * s, 0.85 * s, rnd() * 3, bloom ? pick([0xd946a6, 0xe11d74, 0xf59e0b]) : pick(GREENS));
  };
  const bench = (x: number, z: number, faceX: number, faceZ: number) => {
    const ry = Math.atan2(faceX, faceZ);
    const side = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
    benchSeat.add(x, 0.5, z, 1, 1, 1, ry);
    solid(x, z, Math.abs(Math.cos(ry)) * 1.9 + Math.abs(Math.sin(ry)) * 0.6, Math.abs(Math.sin(ry)) * 1.9 + Math.abs(Math.cos(ry)) * 0.6, 0.9, 'street_bench');
    benchBack.add(x - faceX * 0.22, 0.78, z - faceZ * 0.22, 1, 1, 1, ry);
    for (const sgn of [-0.8, 0.8]) benchLeg.add(x + side.x * sgn, 0.25, z + side.z * sgn, 1, 1, 1, ry);
  };

  // --- 1) árboles y mobiliario en veredas de la cuadrícula ---
  const sidewalkOk = (x: number, z: number, m = 1.6) => !inExclude(x, z) && flat(x, z) && !hitsSolid(x, z, m);
  const treeLine = (isX: boolean, c: number, hw: number, from: number, to: number, crossings: number[], crossHw: (v: number) => number) => {
    for (const side of [-1, 1]) {
      const off = c + side * (hw + 1.9);
      for (let t = from; t < to; t += 17) {
        const tt = t + range(-1.4, 1.4);
        if (crossings.some((cv) => Math.abs(tt - cv) < crossHw(cv) + 6)) continue;
        const x = isX ? off : tt, z = isX ? tt : off;
        if (!sidewalkOk(x, z, 1.8)) continue;
        tree(x, z, range(0.9, 1.15));
        // bancos, basureros y buzones entre árboles (nunca sobre una calle transversal)
        const ex = (d: number, o: number) => (isX ? off + side * o : tt + d);
        const ez = (d: number, o: number) => (isX ? tt + d : off + side * o);
        if (rnd() < 0.18) { if (edgeDist(ex(8.5, 0.6), ez(8.5, 0.6)) > 1.2) bench(ex(8.5, 0.6), ez(8.5, 0.6), isX ? -side : 0, isX ? 0 : -side); }
        else if (rnd() < 0.22) { if (edgeDist(ex(8, 0.4), ez(8, 0.4)) > 1.2) { binBody.add(ex(8, 0.4), 0.4, ez(8, 0.4), 1, 1, 1); solid(ex(8, 0.4), ez(8, 0.4), 0.55, 0.55, 0.8, 'street_bin'); } }
        else if (rnd() < 0.12) { if (edgeDist(ex(7, 0.5), ez(7, 0.5)) > 1.2) { mailbox.add(ex(7, 0.5), 0.45, ez(7, 0.5), 1, 1, 1); solid(ex(7, 0.5), ez(7, 0.5), 0.5, 0.5, 1.1, 'street_mailbox'); } }
      }
    }
  };
  for (const x of X_ROADS) treeLine(true, x, hwX(x), URBAN.z0 + 10, URBAN.z1 - 10, Z_ROADS, hwZ);
  for (const z of Z_ROADS) treeLine(false, z, hwZ(z), URBAN.x0 + 10, URBAN.x1 - 10, X_ROADS, hwX);

  // --- 2) esquinas: poste con nombre de calle, hidrante y macetas ---
  for (const x of X_ROADS) {
    for (const z of Z_ROADS) {
      const ox = hwX(x) + 2.6, oz = hwZ(z) + 2.6;
      const corners: Array<[number, number]> = [[x + ox, z + oz], [x - ox, z + oz], [x + ox, z - oz], [x - ox, z - oz]];
      corners.forEach(([cx, cz], i) => {
        if (!sidewalkOk(cx, cz, 0.8)) return;
        if (i === 0) {
          poles.add(cx, 1.6, cz, 1, 1, 1);
          solid(cx, cz, 0.3, 0.3, 3.2, 'street_pole');
          plateA.add(cx, 3.05, cz, 1, 1, 1, 0);
          plateB.add(cx, 2.65, cz, 1, 1, 1, Math.PI / 2);
        } else if (i === 1) {
          hydrant.add(cx, 0.35, cz, 1, 1, 1);
          solid(cx, cz, 0.4, 0.4, 0.8, 'street_hydrant');
          hydrantCap.add(cx, 0.76, cz, 1, 1, 1);
        } else if (i === 2) {
          pot.add(cx, 0.28, cz, 1, 1, 1);
          solid(cx, cz, 0.6, 0.6, 0.56, 'street_pot');
          shrub(cx, cz, 0.55);
          shrubs.add(cx, 0.78, cz, 0.45, 0.4, 0.45, 0, 0xe11d74);
        }
      });
    }
  }

  // --- 3) arbustos de fachada alrededor de los edificios (pegados a la pared, sin tapar entradas) ---
  for (const b of LIMA_BUILDINGS) {
    if (inExclude(b.x, b.z)) continue;
    for (let t = -b.w / 2 + 2; t <= b.w / 2 - 2; t += range(5, 7)) {
      for (const zs of [-1, 1]) {
        const x = b.x + t, z = b.z + zs * (b.d / 2 + 1.1);
        if (rnd() < 0.55 && edgeDist(x, z) > 5 && flat(x, z) && !hitsSolid(x, z, -0.2 + 0.0)) shrub(x, z, range(0.7, 1.0));
      }
    }
    for (let t = -b.d / 2 + 2; t <= b.d / 2 - 2; t += range(5, 7)) {
      for (const xs of [-1, 1]) {
        const x = b.x + xs * (b.w / 2 + 1.1), z = b.z + t;
        if (rnd() < 0.5 && edgeDist(x, z) > 5 && flat(x, z) && !hitsSolid(x, z, -0.2)) shrub(x, z, range(0.7, 1.0));
      }
    }
  }

  // --- 4) manzanas: setos perimetrales y árboles de jardín; manzanas vacías → plaza con fuente ---
  const plazas: Array<[number, number]> = [];
  for (let i = 0; i < X_ROADS.length - 1; i++) {
    for (let j = 0; j < Z_ROADS.length - 1; j++) {
      const x0 = X_ROADS[i] + hwX(X_ROADS[i]) + 4.6, x1 = X_ROADS[i + 1] - hwX(X_ROADS[i + 1]) - 4.6;
      const z0 = Z_ROADS[j] + hwZ(Z_ROADS[j]) + 4.6, z1 = Z_ROADS[j + 1] - hwZ(Z_ROADS[j + 1]) - 4.6;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (inExclude(cx, cz) || inExclude(x0, z0) || inExclude(x1, z1)) continue;
      const busy = hitsSolid(cx, cz, 14);
      // seto perimetral (tramos de 6 m con huecos en esquinas y donde haya edificios)
      const hedgeAt = (x: number, z: number, alongX: boolean) => {
        if (!flat(x, z) || hitsSolid(x, z, 1.2) || edgeDist(x, z) < 4.5) return;
        hedges.add(x, 0.35, z, alongX ? 8.6 : 0.8, 0.7, alongX ? 0.8 : 8.6, 0);
      };
      for (let x = x0 + 9; x < x1 - 9; x += 9) { hedgeAt(x, z0, true); hedgeAt(x, z1, true); }
      for (let z = z0 + 9; z < z1 - 9; z += 9) { hedgeAt(x0, z, false); hedgeAt(x1, z, false); }
      // árboles de jardín dentro de la manzana
      const n = busy ? 6 : 16;
      for (let k = 0; k < n; k++) {
        const x = range(x0 + 6, x1 - 6), z = range(z0 + 6, z1 - 6);
        if (!flat(x, z) || hitsSolid(x, z, busy ? 4 : 3) || edgeDist(x, z) < 5) continue;
        tree(x, z, range(0.9, 1.25));
        if (rnd() < 0.5) shrub(x + range(-2, 2), z + range(-2, 2), range(0.8, 1.1));
      }
      if (!busy) plazas.push([cx, cz]);
    }
  }

  // plazas con fuente, senderos y bancas (máx. 8 manzanas vacías)
  plazas.slice(0, 8).forEach(([px, pz]) => {
    // senderos en cruz
    for (let t = -26; t <= 26; t += 4) {
      if (Math.abs(t) < 7) continue;
      paving.add(px + t, 0.03, pz, 4, 1, 3.2);
      paving.add(px, 0.03, pz + t, 3.2, 1, 4);
    }
    // plaza circular central
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      paving.add(px + Math.cos(ang) * 5.6, 0.035, pz + Math.sin(ang) * 5.6, 4.2, 1, 4.2);
      paving.add(px + Math.cos(ang + 0.2) * 3.4, 0.035, pz + Math.sin(ang + 0.2) * 3.4, 4.2, 1, 4.2);
    }
    paving.add(px, 0.035, pz, 6, 1, 6);
    rim.add(px, 0.25, pz, 3.4, 1, 3.4);
    water.add(px, 0.3, pz, 3.4, 1, 3.4);
    pillar.add(px, 1.1, pz, 1, 2.2, 1);
    solid(px, pz, 3.4, 3.4, 0.5, 'street_fountain');
    solid(px, pz, 1, 1, 2.3, 'street_fountain_pillar');
    rim.add(px, 2.3, pz, 0.7, 0.3, 0.7);
    // bancas orientadas a la fuente y macetas con flores
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2 + 0.3;
      const bx = px + Math.cos(ang) * 8.6, bz = pz + Math.sin(ang) * 8.6;
      bench(bx, bz, -Math.cos(ang), -Math.sin(ang));
      const fx = px + Math.cos(ang + 0.5) * 8.8, fz = pz + Math.sin(ang + 0.5) * 8.8;
      pot.add(fx, 0.28, fz, 1, 1, 1);
      flowers.add(fx, 0.75, fz, 0.42, 0.34, 0.42, 0, pick([0xe11d74, 0xf59e0b, 0xfacc15, 0xdb2777]));
    }
    // parterres de flores en las esquinas
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      for (let k = 0; k < 6; k++) flowers.add(px + sx * range(14, 21), 0.3, pz + sz * range(14, 21), range(0.5, 0.9), 0.35, range(0.5, 0.9), 0, pick([0xe11d74, 0xf59e0b, 0xfacc15, 0xa855f7, 0xef4444]));
    }
  });

  for (const c of pending) WORLD_COLLIDERS.push(c);
  for (const b of [trunks, ...crownBatches, palmTrunks, palmFronds, cones, shrubs, hedges, benchSeat, benchBack, benchLeg, binBody, hydrant, hydrantCap, mailbox, poles, plateA, plateB, pot, paving, flowers, rim, water, pillar]) {
    b.flush(scene);
  }
}
