import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/** Línea 3 · Metro Subterráneo: conecta Lima con los pueblos de la sierra por un túnel profundo. */
export const SIERRA_METRO_STATIONS = [
  { name: 'Estación Central', x: 195, z: -260 },
  { name: 'Lima Este', x: 402, z: -236 },
  { name: 'San Pedro de los Cerros', x: 912, z: -472 },
  { name: 'Villa Santa Rosa', x: 1530, z: -196 },
  { name: 'Anexo La Huerta', x: 1190, z: 38 },
];

// 0 Central · 1 Lima Este · 2 San Pedro · 3 Santa Rosa · 4 La Huerta
/** Si la superficie está a más de esto sobre el andén, no hay escalera caminable: se usa ascensor. */
const DEEP_LIMIT = 20;
const deepFlags: boolean[] = [];
const LIFT_OFFSET: Record<number, [number, number]> = { 3: [-6, 12] };
export const sierraStationIsDeep = (i: number) => !!deepFlags[i];
/** Punto de entrada peatonal en superficie (y cabina del ascensor en el andén) de la estación i. */
export const sierraEntrance = (i: number) => {
  const st = SIERRA_METRO_STATIONS[i];
  if (deepFlags[i]) {
    const off = LIFT_OFFSET[i] ?? [-6, -16]; // se aleja de caminos y aldeas
    return { x: st.x + off[0], z: st.z + off[1] };
  }
  return { x: st.x + 5.8, z: st.z - 19 };
};

const SEQUENCE = [0, 1, 2, 3, 4, 3, 2, 1];
const DWELL = 7;
const SPEED = 70;

/**
 * Trazado real: cada andén es largo en Z, así que el tren entra y sale de cada estación alineado con Z y,
 * entre estaciones, describe una curva suave (Bézier cúbica con tangentes paralelas a los andenes). El túnel
 * se dibuja sobre la misma curva y el rumbo del tren sale de su tangente: ya no hay giros bruscos en sitio.
 */
const DOCK_DIR = [1, -1, 1, 1, 1]; // sentido (±Z) de marcha de ida en el andén de cada estación
interface Curve { pts: Array<[number, number]>; cum: number[]; length: number }
const buildCurve = (i: number): Curve => {
  const a = SIERRA_METRO_STATIONS[i];
  const b = SIERRA_METRO_STATIONS[i + 1];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const k = Math.min(200, Math.max(40, len * 0.55));
  const p1: [number, number] = [a.x, a.z + DOCK_DIR[i] * k];
  const p2: [number, number] = [b.x, b.z - DOCK_DIR[i + 1] * k];
  const pts: Array<[number, number]> = [];
  const N = 240;
  for (let n = 0; n <= N; n++) {
    const t = n / N; const u = 1 - t;
    pts.push([
      u * u * u * a.x + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * b.x,
      u * u * u * a.z + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * b.z,
    ]);
  }
  const cum = [0];
  for (let n = 1; n < pts.length; n++) cum.push(cum[n - 1] + Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]));
  return { pts, cum, length: cum[cum.length - 1] };
};
const CURVES: Curve[] = [0, 1, 2, 3].map(buildCurve);
/** Punto y rumbo (dx, dz) a una distancia s del inicio de la curva. */
const curveAt = (c: Curve, s: number) => {
  const d = Math.min(c.length, Math.max(0, s));
  let lo = 0; let hi = c.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c.cum[mid] <= d) lo = mid; else hi = mid; }
  const span = c.cum[hi] - c.cum[lo] || 1;
  const f = (d - c.cum[lo]) / span;
  const [x0, z0] = c.pts[lo]; const [x1, z1] = c.pts[hi];
  return { x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, dx: x1 - x0, dz: z1 - z0 };
};
const headingYaw = (dx: number, dz: number) => Math.atan2(-dz, dx);
const legs = SEQUENCE.map((from, i) => {
  const to = SEQUENCE[(i + 1) % SEQUENCE.length];
  const forward = to > from;
  const curve = CURVES[forward ? from : to];
  return { from, to, forward, curve, time: curve.length / SPEED };
});
/** Posición y rumbo sobre una etapa a distancia s desde su estación de salida. */
const legAt = (leg: (typeof legs)[number], s: number) => {
  if (leg.forward) {
    const p = curveAt(leg.curve, s);
    return { x: p.x, z: p.z, yaw: headingYaw(p.dx, p.dz) };
  }
  const p = curveAt(leg.curve, leg.curve.length - s);
  return { x: p.x, z: p.z, yaw: headingYaw(-p.dx, -p.dz) };
};
const lerpAngle = (a: number, b: number, k: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
};
void lerpAngle;
const PERIOD = legs.reduce((sum, l) => sum + DWELL + l.time, 0);

export interface SierraTrainState {
  x: number;
  z: number;
  yaw: number;
  /** Estación donde está detenido, o -1 si va en marcha. */
  station: number;
  next: number;
}

/** Pasillo de combinación L2 ↔ L3 (Estación Central), a la cota de los andenes. */
export const CENTRAL_HUB = { x0: 146, x1: 192, zA: -305, halfA: 3.2, zB0: -303, zB1: -276, xB: 192, halfB: 3.2 };

/** Altura transitable de las escaleras y andenes de la Línea 3. */
export function sierraMetroFloorAt(
  x: number,
  z: number,
  y: number,
  heightAt: (x: number, z: number) => number
): number | null {
  if (Math.abs(y + 12.15) <= 1.5) {
    const h = CENTRAL_HUB;
    if (x >= h.x0 && x <= h.x1 + h.halfB && Math.abs(z - h.zA) <= h.halfA) return -12.15;
    if (Math.abs(x - h.xB) <= h.halfB && z >= h.zB0 - 6 && z <= h.zB1 + 1) return -12.15;
  }
  for (const station of SIERRA_METRO_STATIONS) {
    const stairX = station.x + 5.8;
    const startZ = station.z - 15.5;
    const run = 31;
    const count = 22;
    const platformY = -12.15;
    if (station !== SIERRA_METRO_STATIONS[0] && heightAt(station.x, startZ) <= DEEP_LIMIT && Math.abs(x - stairX) <= 2.5 && z >= startZ && z <= startZ + run) {
      const index = Math.min(count - 1, Math.max(0, Math.floor((z - startZ) / (run / count))));
      const surfaceY = heightAt(station.x, startZ);
      const stepY = surfaceY - ((surfaceY - platformY) / count) * (index + 1);
      if (Math.abs(y - stepY) <= 1.5) return stepY;
    }
    if (Math.abs(x - station.x) <= 9 && Math.abs(z - station.z) <= 17 && Math.abs(y - platformY) <= 1.5) {
      return platformY;
    }
  }
  return null;
}

/** Instante (dentro del ciclo) en que el tren llega a la estación i por primera vez. */
export function sierraDwellStart(i: number): number {
  let t = 0;
  for (const leg of legs) {
    if (leg.from === i) return t;
    t += DWELL + leg.time;
  }
  return 0;
}

export function sierraMetroState(time: number): SierraTrainState {
  let t = ((time % PERIOD) + PERIOD) % PERIOD;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (t < DWELL) {
      // Detenido: en los extremos de la línea el tren invierte su marcha a mitad de la parada.
      const prev = legs[(i + legs.length - 1) % legs.length];
      const arrival = legAt(prev, prev.curve.length);
      const departure = legAt(leg, 0);
      const yaw = t < DWELL * 0.5 ? arrival.yaw : departure.yaw;
      return { x: departure.x, z: departure.z, yaw, station: leg.from, next: leg.to };
    }
    t -= DWELL;
    if (t < leg.time) {
      const k = t / leg.time;
      const e = k * k * (3 - 2 * k);
      const p = legAt(leg, e * leg.curve.length);
      return { x: p.x, z: p.z, yaw: p.yaw, station: -1, next: leg.to };
    }
    t -= leg.time;
  }
  const p = legAt(legs[0], 0);
  return { x: p.x, z: p.z, yaw: p.yaw, station: 0, next: 1 };
}

/** Segundos hasta que el tren llegue (y abra puertas) en la estación i. 0 si ya está. */
export function sierraSecondsUntilDock(time: number, i: number): number {
  for (let dt = 0; dt < PERIOD; dt += 0.5) if (sierraMetroState(time + dt).station === i) return dt;
  return PERIOD;
}

export function buildSierraMetro(
  scene: THREE.Scene,
  addCollider: AddCollider,
  templateTrain: THREE.Group,
  heightAt: (x: number, z: number) => number
): THREE.Group {
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8a8d8b, roughness: 0.86 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.3, roughness: 0.45 });
  const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x1f2a36, side: THREE.BackSide, roughness: 0.95 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff1c2 });

  // Túnel y vía entre estaciones consecutivas, siguiendo la curva del trazado
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 2.2), glow, 400);
  const dummy = new THREE.Object3D();
  let stripCount = 0;
  const tunnelGeos: THREE.BufferGeometry[] = [];
  const bedGeos: THREE.BufferGeometry[] = [];
  const SEG = 10;
  for (const curve of CURVES) {
    let nextStrip = 20;
    for (let d = 0; d < curve.length; d += SEG) {
      const p0 = curveAt(curve, d);
      const p1 = curveAt(curve, Math.min(curve.length, d + SEG));
      const sx = p1.x - p0.x; const sz = p1.z - p0.z;
      const segLen = Math.hypot(sx, sz);
      if (segLen < 0.01) continue;
      const yaw = Math.atan2(sx, sz);
      const mx = (p0.x + p1.x) / 2; const mz = (p0.z + p1.z) / 2;
      const tg = new THREE.CylinderGeometry(5.2, 5.2, segLen * 1.12, 20, 1, true).rotateX(Math.PI / 2).rotateY(yaw).translate(mx, -7.2, mz);
      tunnelGeos.push(tg);
      const bg = new THREE.BoxGeometry(7.2, 0.8, segLen * 1.12).rotateY(yaw).translate(mx, -12.1, mz);
      bedGeos.push(bg);
      if (d >= nextStrip && stripCount < 400) {
        nextStrip += 28;
        dummy.position.set(mx, -2.6, mz);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        strips.setMatrixAt(stripCount++, dummy.matrix);
      }
    }
  }
  const tunnelMesh = new THREE.Mesh(mergeGeometries(tunnelGeos, false)!, tunnelMat);
  scene.add(tunnelMesh);
  const bedMesh = new THREE.Mesh(mergeGeometries(bedGeos, false)!, concrete);
  scene.add(bedMesh);
  strips.count = stripCount;
  scene.add(strips);

  // Estaciones: andén subterráneo y pabellón de acceso en superficie
  SIERRA_METRO_STATIONS.forEach((st, index) => {
    const platform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 34), concrete);
    platform.position.set(st.x, -12.45, st.z);
    scene.add(platform);
    for (const dz of [-14, 14]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2, 0.3, 2), glow);
      lamp.position.set(st.x, -2.4, st.z + dz);
      scene.add(lamp);
    }
    if (index === 0) {
      // Estación Central: sin pabellón propio (hay una manzana encima); se entra por las escaleras de la L2.
      const c = document.createElement('canvas');
      c.width = 512; c.height = 96;
      const g = c.getContext('2d')!;
      g.fillStyle = '#0f766e'; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ESTACIÓN CENTRAL · L3', 256, 50, 490);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
      sg.position.set(st.x, -9.4, st.z - 16.6);
      scene.add(sg);
      // Techo y muros del andén Central (la manzana de arriba queda aislada); el este queda abierto al túnel.
      const shell = new THREE.MeshStandardMaterial({ color: 0x3d4a58, roughness: 0.9 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 34), shell);
      slab.position.set(st.x, -8.6, st.z);
      scene.add(slab);
      const wall = (cx: number, cz: number, w: number, d: number, visible: boolean) => {
        if (visible) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), shell);
          m.position.set(cx, -10.4, cz);
          scene.add(m);
        }
        addCollider(cx, -10.4, cz, w, 3.6, d, 'metro_hub_wall');
      };
      wall(st.x - 9.2, st.z, 0.4, 34, true);
      wall(st.x + 9.2, st.z, 0.4, 34, false);
      wall(st.x, st.z + 17.2, 18.8, 0.4, true);
      wall(st.x + 4.6, st.z - 17.2, 8.8, 0.4, true);
      wall(st.x - 7.6, st.z - 17.2, 2.8, 0.4, true);
      return;
    }
    const y = heightAt(st.x, st.z - 15.5);
    deepFlags[index] = y > DEEP_LIMIT;
    if (deepFlags[index]) {
      // Estación profunda: pozo de ascensor acristalado + quiosco en superficie + cabina en el andén.
      const en = sierraEntrance(index);
      const sx = en.x;
      const sz = en.z;
      const gy = heightAt(sx, sz);
      const glass = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.3, roughness: 0.1 });
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(4, gy + 12.4, 4), glass);
      shaft.position.set(sx, (gy - 12.4) / 2, sz);
      scene.add(shaft);
      const kiosk = new THREE.Mesh(new THREE.BoxGeometry(6, 3.6, 6), teal);
      kiosk.position.set(sx, gy + 1.8, sz);
      kiosk.castShadow = true;
      scene.add(kiosk);
      addCollider(sx, gy + 1.8, sz - 3.6, 6, 3.6, 1.2, 'metro_sierra_kiosk');
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 3.4), glass);
      cabin.position.set(sx, -10.4, sz);
      scene.add(cabin);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.6, 0.2), teal);
      frame.position.set(sx, -10.4, sz + 1.8);
      scene.add(frame);
      const c2 = document.createElement('canvas');
      c2.width = 512; c2.height = 96;
      const g2 = c2.getContext('2d')!;
      g2.fillStyle = '#0f766e'; g2.fillRect(0, 0, 512, 96);
      g2.fillStyle = '#fff'; g2.font = 'bold 34px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
      g2.fillText('ASCENSOR ▲ SUPERFICIE', 256, 50, 490);
      const t2 = new THREE.CanvasTexture(c2);
      t2.colorSpace = THREE.SRGBColorSpace;
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.95), new THREE.MeshBasicMaterial({ map: t2, side: THREE.DoubleSide }));
      lbl.position.set(sx, -8.3, sz + 2);
      scene.add(lbl);
      const sign2 = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), new THREE.MeshBasicMaterial({ map: t2, side: THREE.DoubleSide }));
      sign2.position.set(sx, gy + 4.8, sz + 3.1);
      scene.add(sign2);
      return;
    }
    // Escalera física de superficie al andén: 22 peldaños, hueco central abierto
    // y pasamanos laterales. La escalera queda fuera del eje del tren.
    const stairX = st.x + 5.8;
    const stairStartZ = st.z - 15.5;
    const stairRun = 31;
    const stairCount = 22;
    const stairDepth = stairRun / stairCount;
    const platformY = -12.15;
    const rise = (y - platformY) / stairCount;
    const stairWidth = 4.8;
    for (let step = 0; step < stairCount; step++) {
      const topY = y - rise * (step + 1);
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(stairWidth, Math.max(0.12, rise), stairDepth + 0.06),
        concrete
      );
      tread.position.set(stairX, topY - rise * 0.5, stairStartZ + (step + 0.5) * stairDepth);
      tread.receiveShadow = true;
      tread.castShadow = true;
      scene.add(tread);
    }
    const handrailLength = Math.hypot(stairRun, y - platformY);
    const handrailAngle = Math.atan2(y - platformY, stairRun);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, handrailLength), teal);
      rail.position.set(stairX + side * 2.65, (y + platformY) * 0.5 + 0.85, st.z);
      rail.rotation.x = handrailAngle;
      scene.add(rail);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 12), teal);
    roof.position.set(st.x, y + 4.6, st.z);
    roof.castShadow = true;
    scene.add(roof);
    for (const dx of [-8, 8]) for (const dz of [-5, 5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), concrete);
      pillar.position.set(st.x + dx, y + 0.3, st.z + dz);
      pillar.castShadow = true;
      scene.add(pillar);
      addCollider(st.x + dx, y + 2.3, st.z + dz, 0.6, 4.4, 0.6, 'metro_sierra_pillar');
    }
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('METRO L3 · ' + st.name.toUpperCase(), 256, 50, 490);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    sign.position.set(st.x, y + 3.2, st.z + 6.1);
    scene.add(sign);
    void index;
  });

  // Estación Central: pasillo de combinación con L2 (andén x≈113..147, z=-320) y L3
  {
    const h = CENTRAL_HUB;
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xb9bdb8, roughness: 0.8 });
    const stripe = new THREE.MeshBasicMaterial({ color: 0xf5c518 });
    const hubParts: Array<[number, number, number, number]> = [
      [(h.x0 + h.x1 + h.halfB) / 2, h.zA, h.x1 + h.halfB - h.x0, h.halfA * 2],
      [h.xB, (h.zB0 - 6 + h.zB1 + 1) / 2, h.halfB * 2, h.zB1 + 1 - (h.zB0 - 6)],
    ];
    for (const [cx, cz, w, d] of hubParts) {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), floorMat);
      fl.position.set(cx, -12.4, cz);
      scene.add(fl);
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), tunnelMat);
      ceil.position.set(cx, -8.6, cz);
      ceil.material = new THREE.MeshStandardMaterial({ color: 0x2a3441, roughness: 0.9 });
      scene.add(ceil);
      const line = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w : 0.3, 0.05, w > d ? 0.3 : d), stripe);
      line.position.set(cx, -12.13, cz);
      scene.add(line);
    }
    // paredes laterales con colisión para no caer fuera del pasillo
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x3d4a58, roughness: 0.9 });
    const addWall = (cx: number, cz: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), wallMat);
      m.position.set(cx, -10.4, cz);
      scene.add(m);
      addCollider(cx, -10.4, cz, w, 3.6, d, 'metro_hub_wall');
    };
    const xe = h.xB + h.halfB + 0.2; // extremo este
    const xw = h.xB - h.halfB - 0.2; // lado oeste del ramal B
    const zN = h.zA - h.halfA - 0.2;
    const zS = h.zA + h.halfA + 0.2;
    addWall((h.x0 + xe) / 2, zN, xe - h.x0, 0.4); // norte del ramal A
    addWall((h.x0 + xw) / 2, zS, xw - h.x0, 0.4); // sur del ramal A
    addWall(xe, (zN + h.zB1) / 2, 0.4, h.zB1 - zN); // este (cierra A y bordea B)
    addWall(xw, (zS + h.zB1) / 2, 0.4, h.zB1 - zS); // oeste de B
    for (const [px, pz, rot, txt] of [
      [168, h.zA - h.halfA + 0.05, 0, 'COMBINACIÓN  L2 ◄  ► L3'],
      [h.xB - h.halfB + 0.05, -290, Math.PI / 2, 'ANDÉN L3 ►'],
    ] as Array<[number, number, number, string]>) {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 96;
      const g = c.getContext('2d')!;
      g.fillStyle = '#b45309'; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(txt, 256, 50, 490);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
      sg.position.set(px, -9.9, pz);
      sg.rotation.y = rot;
      scene.add(sg);
    }
    for (let x = h.x0 + 6; x < h.x1; x += 12) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 1), glow);
      lamp.position.set(x, -8.85, h.zA);
      scene.add(lamp);
    }
  }

  // Boca de escalera visible: rampa oscura con peldaños pintados y barandas (la calle tapa la escalera real)
  const stairDecal = (x0: number, x1: number, z0: number, z1: number, along: 'x' | 'z', color: number) => {
    const segs = 14;
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 512;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(${200 - i * 9},${205 - i * 9},${210 - i * 9},1)`;
      g.fillRect(8, i * 32 + 2, 112, 5);
    }
    g.fillStyle = '#fbbf24';
    g.fillRect(0, 0, 8, 512); g.fillRect(120, 0, 8, 512);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const w = along === 'z' ? x1 - x0 : z1 - z0;
    const len = along === 'z' ? z1 - z0 : x1 - x0;
    const geo = new THREE.PlaneGeometry(w, len, 1, segs).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    for (let i = 0; i < pos.count; i++) {
      const wx = along === 'z' ? cx + pos.getX(i) : cx - pos.getZ(i);
      const wz = along === 'z' ? cz + pos.getZ(i) : cz + pos.getX(i);
      pos.setY(i, heightAt(wx, wz) + 0.22);
    }
    if (along === 'x') {
      // la textura corre a lo largo de X (de la calle hacia abajo = hacia -X)
      geo.rotateY(Math.PI / 2);
      const p2 = geo.attributes.position;
      for (let i = 0; i < p2.count; i++) p2.setY(i, heightAt(cx + p2.getX(i), cz + p2.getZ(i)) + 0.22);
    }
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.set(cx, 0, cz);
    scene.add(m);
    const railMat = new THREE.MeshStandardMaterial({ color: color, metalness: 0.4, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const rl = along === 'z' ? len : len;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(along === 'z' ? 0.12 : rl, 0.12, along === 'z' ? rl : 0.12), railMat);
      const rx = along === 'z' ? cx + side * (w / 2 + 0.1) : cx;
      const rz = along === 'z' ? cz : cz + side * (w / 2 + 0.1);
      rail.position.set(rx, heightAt(rx, rz) + 1.0, rz);
      scene.add(rail);
      for (let k = 0; k <= 6; k++) {
        const t = k / 6 - 0.5;
        const px = along === 'z' ? rx : cx + t * len;
        const pz = along === 'z' ? cz + t * len : rz;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), railMat);
        post.position.set(px, heightAt(px, pz) + 0.5, pz);
        scene.add(post);
      }
    }
  };
  for (const z of [-430, -337, 230]) stairDecal(147, 166, z - 2.4, z + 2.4, 'x', 0xc084fc);
  SIERRA_METRO_STATIONS.forEach((st, i) => {
    if (i === 0 || deepFlags[i]) return;
    stairDecal(st.x + 5.8 - 2.4, st.x + 5.8 + 2.4, st.z - 15.5, st.z + 15.5, 'z', 0x2dd4bf);
  });

  // Señalización de entradas al metro: baliza luminosa + cartel "BAJAR" (las escaleras quedan bajo la calle)
  const entrances: Array<{ x: number; z: number; label: string; color: number; css: string }> = [
    ...[-430, -337, 230].map((z) => ({ x: 172, z, label: 'METRO L2 · BAJAR [E]', color: 0xc084fc, css: '#7e22ce' })),
    ...SIERRA_METRO_STATIONS.slice(1).map((st, k) => ({ ...sierraEntrance(k + 1), label: deepFlags[k + 1] ? 'METRO L3 · ASCENSOR [E]' : 'METRO L3 · BAJAR [E]', color: 0x2dd4bf, css: '#0f766e' })),
  ];
  for (const en of entrances) {
    const gy = heightAt(en.x, en.z);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, 40, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: en.color, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.set(en.x, gy + 20, en.z);
    scene.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 3.2, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: en.color, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    ring.position.set(en.x, gy + 0.08, en.z);
    scene.add(ring);
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = en.css; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(en.label, 256, 50, 490);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
    sg.position.set(en.x, gy + 5, en.z);
    scene.add(sg);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5, 0.2), concrete);
    post.position.set(en.x, gy + 2.5, en.z);
    scene.add(post);
  }

  const train = templateTrain.clone(true);
  train.name = 'metro-l3-sierra';
  scene.add(train);
  const start = sierraMetroState(0);
  train.position.set(start.x, -11.45, start.z);
  train.rotation.y = start.yaw;
  return train;
}
