import * as THREE from 'three';

/**
 * Escalera de la Torre Corporativa (Javier Prado): núcleo cerrado en U (dos tramos de 10 peldaños con
 * descanso intermedio) que se repite en los 17 pisos. La malla y el suelo caminable salen de los mismos números.
 */
export const TOWER_STAIR = {
  /** Posición relativa al centro de la torre. */
  xc: -10.4, zs: -11.2,
  hx: 2.3,          // semiancho del núcleo (cada tramo mide ~2,2 m)
  flight: 2.8,      // longitud en planta de cada tramo
  landing: 1.6,     // profundidad del descanso
  story: 4.2,
  stories: 17,
  steps: 10,
  lead: 0.6,        // rellano plano al final del tramo B (para no chocar con el borde de la losa)
};
const T = TOWER_STAIR;
export const TOWER_CORE_DEPTH = T.flight + T.landing;

/** Suelo de la escalera en (px,pz) para un jugador a altura py, o null si no está dentro del núcleo. */
export function towerStairFloor(px: number, pz: number, py: number, baseY: number, vx = 0, vz = -195): number | null {
  const x = px - vx - T.xc, dz = pz - (vz + T.zs);
  if (Math.abs(x) > T.hx + 0.25 || dz < -0.05 || dz > TOWER_CORE_DEPTH + 0.2) return null;
  const rel = py - baseY;
  const k0 = Math.floor(rel / T.story + 0.03);
  const half = T.story / 2;
  let best: number | null = null;
  for (let k = k0 - 1; k <= k0; k++) {
    if (k < 0 || k >= T.stories) continue;
    const y0 = baseY + k * T.story;
    const d = Math.max(0, dz);
    let f: number;
    if (d <= T.flight) {
      const stepH = half / T.steps;
      if (x < 0) {
        const idx = Math.min(T.steps - 1, Math.floor((d / T.flight) * T.steps));
        f = y0 + stepH * (idx + 1);
      } else if (d <= T.lead) f = y0 + T.story;
      else {
        const idx = Math.min(T.steps - 1, Math.floor(((d - T.lead) / (T.flight - T.lead)) * T.steps));
        f = y0 + T.story - stepH * idx;
      }
    } else f = y0 + half;
    if (Math.abs(py - f) <= 1.1 && (best === null || Math.abs(py - f) < Math.abs(py - best))) best = f;
  }
  return best;
}

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

export function buildTowerStairs(root: THREE.Object3D, addCollider: AddCollider, vx: number, vz: number, baseY: number) {
  const xc = vx + T.xc, zs = vz + T.zs;
  const half = T.story / 2, rise = half / T.steps, tread = T.flight / T.steps;
  const treadB = (T.flight - T.lead) / T.steps;
  const fw = T.hx - 0.1;                 // ancho de cada tramo
  const concrete = new THREE.MeshStandardMaterial({ color: 0xc9cdd1, roughness: 0.82 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3f4a56, roughness: 0.7 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe3e5e7, roughness: 0.88 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd3e6, transparent: true, opacity: 0.28, roughness: 0.15, side: THREE.DoubleSide });
  const yellow = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.6 });
  const n = T.stories * 2 * T.steps;
  const treads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), concrete, n);
  const risers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, n);
  const nosings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), yellow, n);
  const d = new THREE.Object3D();
  let c = 0;
  const put = (m: THREE.InstancedMesh, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    d.position.set(x, y, z); d.scale.set(sx, sy, sz); d.updateMatrix(); m.setMatrixAt(c, d.matrix);
  };
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; root.add(m); return m;
  };
  const ang = Math.atan2(half, T.flight), slope = Math.hypot(half, T.flight);
  for (let k = 0; k < T.stories; k++) {
    const y0 = baseY + k * T.story;
    for (const flightB of [false, true]) {
      const cx = flightB ? xc + 0.05 + fw / 2 : xc - 0.05 - fw / 2;
      for (let i = 0; i < T.steps; i++) {
        const top = flightB ? y0 + half + rise * (i + 1) : y0 + rise * (i + 1);
        const tr = flightB ? treadB : tread;
        const z = flightB ? zs + T.flight - (i + 0.5) * tr : zs + (i + 0.5) * tr;
        const zFront = flightB ? z + tr / 2 : z - tr / 2;
        put(treads, cx, top - 0.035, z, fw, 0.07, tr + 0.02);
        put(risers, cx, top - rise / 2, zFront + (flightB ? -0.02 : 0.02), fw, rise, 0.04);
        put(nosings, cx, top + 0.002, z + (flightB ? 1 : -1) * tr * 0.42, fw - 0.06, 0.012, 0.05);
        c++;
      }
      // Losa inclinada bajo el tramo (da cuerpo a la escalera y tapa el vacío)
      const soffit = add(new THREE.BoxGeometry(fw, 0.16, slope), concrete, cx, y0 + (flightB ? half + half / 2 : half / 2) - 0.2, zs + T.flight / 2, flightB ? ang : -ang);
      soffit.castShadow = false;
      // Pasamanos exterior
      const ox = flightB ? xc + T.hx - 0.06 : xc - T.hx + 0.06;
      const rail = add(new THREE.BoxGeometry(0.06, 0.06, slope), steel, ox, y0 + (flightB ? half + half / 2 : half / 2) + 0.95, zs + T.flight / 2, flightB ? ang : -ang);
      rail.castShadow = false;
    }
    // Rellano plano al final del tramo B
    add(new THREE.BoxGeometry(fw, 0.14, T.lead + 0.05), concrete, xc + 0.05 + fw / 2, y0 + T.story - 0.07, zs + T.lead / 2);
    // Descanso intermedio
    add(new THREE.BoxGeometry(2 * T.hx - 0.1, 0.14, T.landing), concrete, xc, y0 + half - 0.07, zs + T.flight + T.landing / 2);
    add(new THREE.BoxGeometry(2 * T.hx - 0.1, 0.5, 0.12), dark, xc, y0 + half - 0.4, zs + T.flight + T.landing - 0.06);
    // Muro de separación entre tramos (vidrio + marco) con colisión
    add(new THREE.BoxGeometry(0.06, T.story - 0.15, T.flight), glass, xc, y0 + T.story / 2, zs + T.flight / 2);
    add(new THREE.BoxGeometry(0.1, 0.1, T.flight), steel, xc, y0 + half + 0.0, zs + T.flight / 2);
    addCollider(xc, y0 + T.story / 2, zs + T.flight / 2, 0.14, T.story, T.flight, 'torre_escalera_division');
    // Muros del núcleo: oeste, este y fondo
    for (const side of [-1, 1]) {
      add(new THREE.BoxGeometry(0.2, T.story - 0.22, TOWER_CORE_DEPTH + 0.2), wallMat, xc + side * (T.hx + 0.1), y0 + T.story / 2 - 0.02, zs + TOWER_CORE_DEPTH / 2);
      addCollider(xc + side * (T.hx + 0.1), y0 + T.story / 2, zs + TOWER_CORE_DEPTH / 2, 0.24, T.story, TOWER_CORE_DEPTH + 0.2, 'torre_escalera_muro');
    }
    add(new THREE.BoxGeometry(2 * T.hx + 0.4, T.story - 0.22, 0.2), wallMat, xc, y0 + T.story / 2 - 0.02, zs + TOWER_CORE_DEPTH + 0.1);
    addCollider(xc, y0 + T.story / 2, zs + TOWER_CORE_DEPTH + 0.1, 2 * T.hx + 0.4, T.story, 0.24, 'torre_escalera_muro');
    // Zócalo oscuro y cartel de piso sobre la entrada
    add(new THREE.BoxGeometry(0.22, 0.28, TOWER_CORE_DEPTH + 0.2), dark, xc - T.hx - 0.1, y0 + 0.14, zs + TOWER_CORE_DEPTH / 2);
    add(new THREE.BoxGeometry(0.22, 0.28, TOWER_CORE_DEPTH + 0.2), dark, xc + T.hx + 0.1, y0 + 0.14, zs + TOWER_CORE_DEPTH / 2);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
    const g = cv.getContext('2d')!; g.fillStyle = '#0f172a'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#fff'; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(k), 64, 70); g.font = 'bold 20px sans-serif'; g.fillText('PISO', 64, 20);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = add(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), xc, y0 + 2.2, zs + TOWER_CORE_DEPTH - 0.02);
    sign.rotation.y = Math.PI; sign.castShadow = false;
  }
  treads.count = risers.count = nosings.count = c;
  for (const m of [treads, risers, nosings]) { m.instanceMatrix.needsUpdate = true; m.castShadow = true; m.receiveShadow = true; root.add(m); }
}
