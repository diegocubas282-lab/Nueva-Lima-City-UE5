import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SIERRA_SHAFTS } from './terrain';
import { decorateSierraStation } from './sierraStations';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/**
 * Acceso profundo del Metro L3 (estaciones de la sierra con el andén muy por debajo de la ladera).
 *
 * Un pabellón cuadrado de 17,2 m, sobre una terraza nivelada y lejos de la pista, aloja una ESCALERA HELICOIDAL
 * alrededor de una columna central que baja caminando hasta el andén (-12,15). Al pie, un pasillo con ángulos rectos
 * lleva al extremo del andén lateral. El mismo modelo geométrico sirve para el suelo transitable (sierraDeepFloor)
 * y para la malla, así que lo que se ve es exactamente lo que se pisa.
 */
export const SHAFT_HALF = 8.6;      // semilado del pabellón
const FLOOR_HALF = 8.4;             // interior transitable
const COLUMN_R = 3.2;
const CORR_HW = 2.85;               // semiancho del pasillo
const STEPS_PER_TURN = 64;
const TURN_RISE = 16.5;
const TAU = Math.PI * 2;
const THETA_S = Math.PI / 2 + 0.35; // la escalera arranca justo a un lado de la puerta (+z)
const LANDING = 0.7;                // sector (rad) del descansillo de entrada
export const PLATFORM_Y = -12.15;

export interface ShaftRect { x0: number; x1: number; z0: number; z1: number }
export interface ShaftAccess {
  cx: number; cz: number; thetaB: number;
  turns: number; total: number; steps: number; dpsi: number;
  pts: Array<[number, number]>; rects: ShaftRect[];
  /** Punto de superficie frente a la puerta (marca de entrada). */
  door: { x: number; z: number };
}

const cache = new Map<number, ShaftAccess>();

export function shaftAccess(i: number, st: { x: number; z: number }, surfaceY: number): ShaftAccess {
  const hit = cache.get(i);
  if (hit) return hit;
  const c = SIERRA_SHAFTS[i];
  const bx = st.x + 6.325, bz = st.z + 12;
  const mz = c.z < st.z ? st.z - 27 : st.z + 27;
  const dx = bx - c.x, dz = mz - c.z;
  const pts: Array<[number, number]> = [];
  let thetaB: number;
  if (Math.abs(dx) >= Math.abs(dz)) {
    thetaB = dx >= 0 ? 0 : Math.PI;
    pts.push([c.x + Math.cos(thetaB) * 6.8, c.z], [bx, c.z], [bx, bz]);
  } else {
    thetaB = dz >= 0 ? Math.PI / 2 : -Math.PI / 2;
    pts.push([c.x, c.z + Math.sin(thetaB) * 6.8], [c.x, mz], [bx, mz], [bx, bz]);
  }
  const rects: ShaftRect[] = [];
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k]; const [qx, qz] = pts[k + 1];
    rects.push({ x0: Math.min(ax, qx) - CORR_HW, x1: Math.max(ax, qx) + CORR_HW, z0: Math.min(az, qz) - CORR_HW, z1: Math.max(az, qz) + CORR_HW });
  }
  const drop = surfaceY - PLATFORM_Y;
  const turns = Math.max(1, Math.ceil(drop / TURN_RISE));
  const delta = (((thetaB - THETA_S) % TAU) + TAU) % TAU;
  const total = turns * TAU + delta;
  const steps = Math.ceil(total / (TAU / STEPS_PER_TURN));
  const access: ShaftAccess = {
    cx: c.x, cz: c.z, thetaB, turns, total, steps, dpsi: total / steps, pts, rects,
    door: { x: c.x, z: c.z + SHAFT_HALF + 4 },
  };
  cache.set(i, access);
  return access;
}

const inRects = (a: ShaftAccess, x: number, z: number, grow = 0) =>
  a.rects.some((r) => x >= r.x0 - grow && x <= r.x1 + grow && z >= r.z0 - grow && z <= r.z1 + grow);

/** Suelo caminable del acceso profundo (escalera helicoidal + pasillo), o null si no hay. */
export function sierraDeepFloor(a: ShaftAccess, surfaceY: number, x: number, z: number, y: number): number | null {
  const drop = surfaceY - PLATFORM_Y;
  const dx = x - a.cx, dz = z - a.cz;
  if (Math.abs(dx) <= FLOOR_HALF && Math.abs(dz) <= FLOOR_HALF) {
    const phi = ((Math.atan2(dz, dx) - THETA_S) % TAU + TAU) % TAU;
    if (phi >= TAU - LANDING && y >= surfaceY - 1.5) return surfaceY;
    let best: number | null = null;
    for (let k = 0; k <= a.turns; k++) {
      const psi = phi + TAU * k;
      if (psi > a.total) break;
      const idx = Math.min(a.steps - 1, Math.floor(psi / a.dpsi));
      const fy = surfaceY - (drop * (idx + 1)) / a.steps;
      if (Math.abs(y - fy) <= 1.5 && (best === null || Math.abs(y - fy) < Math.abs(y - best))) best = fy;
    }
    if (best !== null) return best;
    if (y <= -10.65 && y >= -20.15) return PLATFORM_Y;
  }
  if (y <= -10.65 && y >= -20.15 && inRects(a, x, z)) return PLATFORM_Y;
  return null;
}

interface BuildArgs {
  scene: THREE.Scene;
  addCollider: AddCollider;
  index: number;
  st: { name: string; x: number; z: number };
  surfaceY: number;
  materials: { concrete: THREE.Material; teal: THREE.Material; glow: THREE.Material };
}

export function buildDeepStation({ scene, addCollider, index, st, surfaceY, materials }: BuildArgs): ShaftAccess {
  const a = shaftAccess(index, st, surfaceY);
  const gy = surfaceY;
  const drop = gy - PLATFORM_Y;
  const { cx, cz } = a;
  const shell = new THREE.MeshStandardMaterial({ color: 0xd6d0c2, roughness: 0.82 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d877a, roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x253746, metalness: 0.45, roughness: 0.48 });
  const tile = new THREE.MeshStandardMaterial({ color: 0x3b4a58, roughness: 0.85 });
  const addBox = (mat: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, solid: boolean, tag: string) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); scene.add(m);
    if (solid) addCollider(x, y, z, w, h, d, tag);
    return m;
  };

  // Zócalo/plaza alrededor del pozo. Se construye como un marco de cuatro piezas:
  // una losa maciza aquí taparía la escalera helicoidal y bloquearía el descenso.
  const plazaY = gy - 3 + 0.03;
  const plazaOuter = 30.2;
  const plazaInner = SHAFT_HALF * 2 + 0.8;
  const plazaBorder = (plazaOuter - plazaInner) / 2;
  const plazaSide = (plazaOuter + plazaInner) / 2;
  const plazaParts = [
    [plazaOuter, 6, plazaBorder, cx, plazaY, cz - plazaSide / 2],
    [plazaOuter, 6, plazaBorder, cx, plazaY, cz + plazaSide / 2],
    [plazaBorder, 6, plazaInner, cx - plazaSide / 2, plazaY, cz],
    [plazaBorder, 6, plazaInner, cx + plazaSide / 2, plazaY, cz],
  ] as const;
  for (const [w, h, d, x, y, z] of plazaParts) {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stone);
    piece.position.set(x, y, z);
    piece.receiveShadow = true;
    scene.add(piece);
  }

  // Muros del pabellón. Puerta al +z (a nivel de calle) y boca del pasillo en la cara de salida, al pie.
  const exitSide = a.thetaB === 0 ? 0 : a.thetaB === Math.PI ? 2 : a.thetaB > 0 ? 1 : 3; // 0:+x 1:+z 2:-x 3:-z
  const top = gy + 5.2, bottom = PLATFORM_Y - 0.05;
  for (let side = 0; side < 4; side++) {
    const open: Array<{ w: number; y0: number; y1: number }> = [];
    if (side === 1) open.push({ w: 4.8, y0: gy - 1.0, y1: gy + 3.3 });
    if (side === exitSide) open.push({ w: 6.4, y0: bottom, y1: -8.15 });
    const cuts = [bottom, top, ...open.flatMap((o) => [o.y0, o.y1])].sort((p, q) => p - q);
    const along = side % 2 === 1 ? 'x' : 'z';
    const sign = side === 0 || side === 1 ? 1 : -1;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const y0 = cuts[k], y1 = cuts[k + 1];
      if (y1 - y0 < 0.01) continue;
      const mid = (y0 + y1) / 2;
      const o = open.find((q) => mid > q.y0 && mid < q.y1);
      const pieces: Array<[number, number]> = o ? [[-SHAFT_HALF - 0.2, -o.w / 2], [o.w / 2, SHAFT_HALF + 0.2]] : [[-SHAFT_HALF - 0.2, SHAFT_HALF + 0.2]];
      for (const [t0, t1] of pieces) {
        const len = t1 - t0, tc = (t0 + t1) / 2;
        if (along === 'x') addBox(shell, len, y1 - y0, 0.4, cx + tc, mid, cz + sign * SHAFT_HALF, true, 'metro_l3_shaft_wall');
        else addBox(shell, 0.4, y1 - y0, len, cx + sign * SHAFT_HALF, mid, cz + tc, true, 'metro_l3_shaft_wall');
      }
    }
  }
  // Cubierta plana + zócalo y friso
  addBox(materials.teal, 18.4, 0.42, 18.4, cx, gy + 5.4, cz, false, 'x').castShadow = true;
  for (const [w, d, x, z] of [[17.2, 0.5, cx, cz + SHAFT_HALF + 0.05], [17.2, 0.5, cx, cz - SHAFT_HALF - 0.05], [0.5, 17.2, cx + SHAFT_HALF + 0.05, cz], [0.5, 17.2, cx - SHAFT_HALF - 0.05, cz]] as const) {
    if (w === 17.2 && z === cz + SHAFT_HALF + 0.05) continue; // la fachada la resuelve el tema de la estación
    addBox(tile, w, 1.0, d, x, gy + 0.5, z, false, 'x');
  }

  // Piso del fondo del pozo (el último tramo desemboca en la boca del pasillo)
  const pit = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.3, 17.2), materials.concrete);
  pit.position.set(cx, PLATFORM_Y - 0.17, cz); pit.receiveShadow = true; scene.add(pit);

  // Columna central y barandas del descansillo
  const column = new THREE.Mesh(new THREE.CylinderGeometry(COLUMN_R, COLUMN_R, gy - PLATFORM_Y + 5.2, 28), materials.concrete);
  column.position.set(cx, (gy + 5.2 + PLATFORM_Y) / 2, cz); scene.add(column);
  addCollider(cx, (gy + 5.2 + PLATFORM_Y) / 2, cz, 5.0, gy - PLATFORM_Y + 5.2, 5.0, 'metro_l3_shaft_column');
  // Luz continua en la columna (4 barras)
  for (let k = 0; k < 4; k++) {
    const ang = (k * Math.PI) / 2 + Math.PI / 4;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, gy - PLATFORM_Y + 4, 0.16), materials.glow);
    bar.position.set(cx + Math.cos(ang) * (COLUMN_R + 0.05), (gy + 4 + PLATFORM_Y) / 2, cz + Math.sin(ang) * (COLUMN_R + 0.05));
    scene.add(bar);
  }

  // Descansillo de entrada (sector) y baranda en su borde al vacío
  const land = new THREE.Mesh(new THREE.CylinderGeometry(9.2, 9.2, 0.34, 24, 1, false, -0.35, LANDING), materials.concrete);
  land.position.set(cx, gy - 0.17, cz); land.receiveShadow = true; scene.add(land);
  const edgeAng = THETA_S - LANDING;
  for (let r = COLUMN_R; r <= 8.5; r += 0.9) {
    addCollider(cx + Math.cos(edgeAng) * r, gy + 0.65, cz + Math.sin(edgeAng) * r, 1.1, 1.3, 1.1, 'metro_l3_shaft_rail');
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(8.6 - COLUMN_R, 0.1, 0.1), dark);
  rail.position.set(cx + Math.cos(edgeAng) * (COLUMN_R + 8.6) / 2, gy + 1.05, cz + Math.sin(edgeAng) * (COLUMN_R + 8.6) / 2);
  rail.rotation.y = -edgeAng; scene.add(rail);
  for (let r = COLUMN_R + 0.3; r <= 8.4; r += 1.4) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), dark);
    post.position.set(cx + Math.cos(edgeAng) * r, gy + 0.52, cz + Math.sin(edgeAng) * r); scene.add(post);
  }

  // Peldaños: una sola malla instanciada. Cada huella llega de la columna a la pared.
  const stepGeo = new THREE.BoxGeometry(1, 1, 1);
  const stepMat = new THREE.MeshStandardMaterial({ color: 0x9a9d9a, roughness: 0.88 });
  const treads = new THREE.InstancedMesh(stepGeo, stepMat, a.steps);
  const nosingGeo = new THREE.BoxGeometry(1, 1, 1);
  const nosings = new THREE.InstancedMesh(nosingGeo, new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.6 }), a.steps);
  const dummy = new THREE.Object3D();
  for (let s = 0; s < a.steps; s++) {
    const th = THETA_S + (s + 0.5) * a.dpsi;
    const rmax = FLOOR_HALF / Math.max(Math.abs(Math.cos(th)), Math.abs(Math.sin(th)));
    const rmin = COLUMN_R - 0.4;
    const topY = gy - (drop * (s + 1)) / a.steps;
    const rc = (rmax + rmin) / 2;
    dummy.position.set(cx + Math.cos(th) * rc, topY - 0.3, cz + Math.sin(th) * rc);
    dummy.rotation.set(0, -th, 0);
    dummy.scale.set(rmax - rmin, 0.6, rmax * a.dpsi * 1.06 + 0.04);
    dummy.updateMatrix(); treads.setMatrixAt(s, dummy.matrix);
    // Canto amarillo en el borde de cada peldaño (lado de bajada)
    const th2 = th + a.dpsi * 0.46;
    dummy.position.set(cx + Math.cos(th2) * rc, topY + 0.006, cz + Math.sin(th2) * rc);
    dummy.scale.set(rmax - rmin - 0.1, 0.02, 0.08);
    dummy.updateMatrix(); nosings.setMatrixAt(s, dummy.matrix);
  }
  treads.castShadow = true; treads.receiveShadow = true;
  scene.add(treads); scene.add(nosings);

  // Luces de pared cada ~6 m de caída (tiras emisivas pegadas al muro interior)
  const lampGeo: THREE.BufferGeometry[] = [];
  for (let k = 0; k * 6 < drop; k++) {
    const ang = THETA_S + (k * 6 / drop) * a.total;
    const rr = FLOOR_HALF / Math.max(Math.abs(Math.cos(ang)), Math.abs(Math.sin(ang)));
    const g = new THREE.BoxGeometry(0.5, 0.18, 1.6);
    g.rotateY(-ang); g.translate(cx + Math.cos(ang) * (rr - 0.3), gy - k * 6 + 2.6, cz + Math.sin(ang) * (rr - 0.3));
    lampGeo.push(g);
  }
  if (lampGeo.length) scene.add(new THREE.Mesh(mergeGeometries(lampGeo)!, materials.glow));

  // Cartel del andén sobre la boca del pasillo
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
  const g2 = canvas.getContext('2d')!;
  g2.fillStyle = '#0f766e'; g2.fillRect(0, 0, 512, 96);
  g2.fillStyle = '#fff'; g2.font = 'bold 36px sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
  g2.fillText('ANDÉN · LÍNEA 3', 256, 48, 490);
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.0), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  const ex = Math.cos(a.thetaB), ez = Math.sin(a.thetaB);
  sg.position.set(cx + ex * (SHAFT_HALF - 0.3), -7.4, cz + ez * (SHAFT_HALF - 0.3));
  sg.rotation.y = Math.atan2(-ex, -ez);
  scene.add(sg);

  // ── Pasillo subterráneo en ángulos rectos: suelo, paredes (rejilla de bloques) y techo ──
  const G = 1.7;
  const xs = a.rects.map((r) => [r.x0, r.x1]).flat(), zs = a.rects.map((r) => [r.z0, r.z1]).flat();
  const gx0 = Math.floor((Math.min(...xs) - 2 * G) / G), gx1 = Math.ceil((Math.max(...xs) + 2 * G) / G);
  const gz0 = Math.floor((Math.min(...zs) - 2 * G) / G), gz1 = Math.ceil((Math.max(...zs) + 2 * G) / G);
  const wallGeos: THREE.BufferGeometry[] = [];
  const floorGeos: THREE.BufferGeometry[] = [];
  const inStationBox = (x: number, z: number) => (Math.abs(z - st.z) <= 19 && Math.abs(x - st.x) <= 10.5) || (Math.abs(z - st.z) <= 34 && Math.abs(x - st.x) < 3.6);
  const inPavilion = (x: number, z: number) => Math.abs(x - cx) <= SHAFT_HALF + 0.6 && Math.abs(z - cz) <= SHAFT_HALF + 0.6;
  for (let ix = gx0; ix <= gx1; ix++) for (let iz = gz0; iz <= gz1; iz++) {
    const x = ix * G, z = iz * G;
    if (inStationBox(x, z) || inPavilion(x, z)) continue;
    if (inRects(a, x, z)) {
      const f = new THREE.BoxGeometry(G, 0.3, G); f.translate(x, PLATFORM_Y - 0.17, z); floorGeos.push(f);
      const c = new THREE.BoxGeometry(G, 0.3, G); c.translate(x, PLATFORM_Y + 4.15, z); floorGeos.push(c);
    } else if (inRects(a, x, z, G * 0.95)) {
      const w = new THREE.BoxGeometry(G, 4.3, G); w.translate(x, PLATFORM_Y + 2.15, z); wallGeos.push(w);
      addCollider(x, PLATFORM_Y + 2.15, z, G, 4.3, G, 'metro_l3_deep_corridor_wall');
    }
  }
  // Barrera lateral junto a las vías en el tramo final del pasillo (la vía queda al oeste del andén)
  const nearZ = Math.abs(a.pts[a.pts.length - 2][1] - st.z) > Math.abs(a.pts[a.pts.length - 1][1] - st.z) ? a.pts[a.pts.length - 2][1] : a.pts[a.pts.length - 1][1];
  const fenceZ0 = nearZ < st.z ? nearZ - CORR_HW : st.z + 19, fenceZ1 = nearZ < st.z ? st.z - 19 : nearZ + CORR_HW;
  if (fenceZ1 > fenceZ0) addBox(shell, 0.3, 4.3, fenceZ1 - fenceZ0, st.x + 3.4, PLATFORM_Y + 2.15, (fenceZ0 + fenceZ1) / 2, true, 'metro_l3_deep_corridor_wall');
  if (wallGeos.length) scene.add(new THREE.Mesh(mergeGeometries(wallGeos)!, shell));
  if (floorGeos.length) { const fm = new THREE.Mesh(mergeGeometries(floorGeos)!, materials.concrete); fm.receiveShadow = true; scene.add(fm); }
  // Fila de luces del pasillo
  const lights: THREE.BufferGeometry[] = [];
  for (let k = 0; k + 1 < a.pts.length; k++) {
    const [ax, az] = a.pts[k]; const [qx, qz] = a.pts[k + 1];
    const len = Math.hypot(qx - ax, qz - az);
    for (let d = 6; d < len; d += 10) {
      const lg = new THREE.BoxGeometry(Math.abs(qx - ax) > 0 ? 1.8 : 0.5, 0.12, Math.abs(qz - az) > 0 ? 1.8 : 0.5);
      lg.translate(ax + ((qx - ax) / len) * d, PLATFORM_Y + 3.95, az + ((qz - az) / len) * d);
      lights.push(lg);
    }
  }
  if (lights.length) scene.add(new THREE.Mesh(mergeGeometries(lights)!, materials.glow));

  // Identidad propia de la estación (fachada hacia +z)
  decorateSierraStation(scene, addCollider, index, { cx, z0: cz - SHAFT_HALF, z1: cz + SHAFT_HALF, w: SHAFT_HALF * 2, y0: gy, roofY: gy + 5.4, dir: 1 });
  return a;
}
