import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CityBuildingRecipe } from './citySectors';

/**
 * Volumetría variada para los edificios del sector: escalonados, podio + torre, esquinas cortadas,
 * torreones, alas en L, techos a dos y cuatro aguas, cobertizos, bóvedas y dientes de sierra.
 * Todas las formas quedan DENTRO de la huella rectangular original, así que el collider de caja
 * sigue siendo exacto en el suelo y no aparecen paredes invisibles hacia afuera.
 */
export interface Composition {
  walls: THREE.BufferGeometry[];   // muros con la textura de fachada
  slabs: THREE.BufferGeometry[];   // losas de techo plano (material de concreto)
  roofs: THREE.BufferGeometry[];   // techos inclinados (material de teja/calamina)
  roofTint: number;
  tank: { x: number; y: number; z: number } | null;
  frontH: number;                  // altura de la masa que toca la fachada frontal
  shape: string;
}

type V3 = [number, number, number];

class GB {
  pos: number[] = [];
  uv: number[] = [];
  tri(a: V3, b: V3, c: V3, ua: [number, number], ub: [number, number], uc: [number, number], out?: V3) {
    if (out) {
      const e1: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; }
    }
    this.pos.push(...a, ...b, ...c);
    this.uv.push(...ua, ...ub, ...uc);
  }
  quad(a: V3, b: V3, c: V3, d: V3, uvA: [number, number], uvB: [number, number], uvC: [number, number], uvD: [number, number], out?: V3) {
    this.tri(a, b, c, uvA, uvB, uvC, out);
    this.tri(a, c, d, uvA, uvC, uvD, out);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return g;
  }
}

function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boxPart(w: number, h: number, d: number, cx: number, y0: number, cz: number, vScale: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.translate(cx, y0 + h / 2, cz);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * vScale);
  return g;
}

function slabBox(w: number, d: number, yTop: number, cx: number, cz: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w + 0.8, 0.45, d + 0.8).toNonIndexed();
  g.translate(cx, yTop + 0.18, cz);
  return g;
}

/** Prisma vertical (solo muros) sobre un polígono convexo en planta. */
function polyWalls(pts: Array<[number, number]>, cx: number, cz: number, y0: number, y1: number, uRef: number, vScale: number): THREE.BufferGeometry {
  const gb = new GB();
  let mx = 0, mz = 0;
  for (const p of pts) { mx += p[0]; mz += p[1]; }
  mx /= pts.length; mz /= pts.length;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const out: V3 = [(a[0] + b[0]) / 2 - mx, 0, (a[1] + b[1]) / 2 - mz];
    gb.quad([a[0] + cx, y0, a[1] + cz], [b[0] + cx, y0, b[1] + cz], [b[0] + cx, y1, b[1] + cz], [a[0] + cx, y1, a[1] + cz],
      [0, 0], [len / uRef, 0], [len / uRef, vScale], [0, vScale], out);
  }
  return gb.build();
}

/** Losa de techo para un polígono convexo (sube 0.45 m, algo más grande que el muro). */
function polySlab(pts: Array<[number, number]>, cx: number, cz: number, yTop: number): THREE.BufferGeometry {
  const gb = new GB();
  let mx = 0, mz = 0;
  for (const p of pts) { mx += p[0]; mz += p[1]; }
  mx /= pts.length; mz /= pts.length;
  const grow = (p: [number, number]): [number, number] => {
    const dx = p[0] - mx, dz = p[1] - mz, l = Math.hypot(dx, dz) || 1;
    return [p[0] + (dx / l) * 0.4, p[1] + (dz / l) * 0.4];
  };
  const q = pts.map(grow);
  const yb = yTop - 0.045, yt = yTop + 0.405;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    const out: V3 = [(a[0] + b[0]) / 2 - mx, 0, (a[1] + b[1]) / 2 - mz];
    gb.quad([a[0] + cx, yb, a[1] + cz], [b[0] + cx, yb, b[1] + cz], [b[0] + cx, yt, b[1] + cz], [a[0] + cx, yt, a[1] + cz], [0, 0], [1, 0], [1, 1], [0, 1], out);
    gb.tri([mx + cx, yt, mz + cz], [a[0] + cx, yt, a[1] + cz], [b[0] + cx, yt, b[1] + cz], [0.5, 0.5], [0, 0], [1, 0], [0, 1, 0]);
  }
  return gb.build();
}

function chamfer(w: number, d: number, c: number): Array<[number, number]> {
  const hw = w / 2, hd = d / 2;
  return [[-hw + c, -hd], [hw - c, -hd], [hw, -hd + c], [hw, hd - c], [hw - c, hd], [-hw + c, hd], [-hw, hd - c], [-hw, -hd + c]];
}

/** Dos aguas: cumbrera sobre el lado más largo. Devuelve techo + frontones (muros). */
function gableRoof(w: number, d: number, cx: number, cz: number, y0: number, rh: number, ov: number): { roof: THREE.BufferGeometry; gables: THREE.BufferGeometry } {
  const alongX = w >= d;
  const L = alongX ? w / 2 : d / 2, S = alongX ? d / 2 : w / 2;
  const drop = (rh * ov) / S;
  const P = (l: number, s: number, y: number): V3 => (alongX ? [cx + l, y, cz + s] : [cx + s, y, cz + l]);
  const roof = new GB();
  for (const sg of [-1, 1]) {
    roof.quad(P(-L - ov, sg * (S + ov), y0 - drop), P(L + ov, sg * (S + ov), y0 - drop), P(L + ov, 0, y0 + rh), P(-L - ov, 0, y0 + rh),
      [0, 0], [1, 0], [1, 1], [0, 1], [0, 1, 0]);
  }
  const gables = new GB();
  for (const sl of [-1, 1]) {
    const out: V3 = alongX ? [sl, 0, 0] : [0, 0, sl];
    gables.tri(P(sl * L, -S, y0), P(sl * L, S, y0), P(sl * L, 0, y0 + rh), [0, 0], [1, 0], [0.5, 0.35], out);
  }
  return { roof: roof.build(), gables: gables.build() };
}

function hipRoof(w: number, d: number, cx: number, cz: number, y0: number, rh: number, ov: number): THREE.BufferGeometry {
  const alongX = w >= d;
  const L = alongX ? w / 2 : d / 2, S = alongX ? d / 2 : w / 2;
  const rl = Math.max(0.3, L - S);
  const drop = (rh * ov) / S;
  const P = (l: number, s: number, y: number): V3 => (alongX ? [cx + l, y, cz + s] : [cx + s, y, cz + l]);
  const g = new GB();
  const ye = y0 - drop, yr = y0 + rh;
  const up: V3 = [0, 1, 0];
  g.quad(P(-L - ov, -S - ov, ye), P(L + ov, -S - ov, ye), P(rl, 0, yr), P(-rl, 0, yr), [0, 0], [1, 0], [0.8, 1], [0.2, 1], up);
  g.quad(P(L + ov, S + ov, ye), P(-L - ov, S + ov, ye), P(-rl, 0, yr), P(rl, 0, yr), [0, 0], [1, 0], [0.8, 1], [0.2, 1], up);
  g.tri(P(-L - ov, S + ov, ye), P(-L - ov, -S - ov, ye), P(-rl, 0, yr), [0, 0], [1, 0], [0.5, 1], up);
  g.tri(P(L + ov, -S - ov, ye), P(L + ov, S + ov, ye), P(rl, 0, yr), [0, 0], [1, 0], [0.5, 1], up);
  return g.build();
}

/** Cobertizo de una sola pendiente: sube hacia atrás (-z). */
function shedRoof(w: number, d: number, cx: number, cz: number, y0: number, rh: number, ov: number): { roof: THREE.BufferGeometry; walls: THREE.BufferGeometry } {
  const hw = w / 2, hd = d / 2;
  const k = rh / (2 * hd);
  const yAt = (z: number) => y0 + k * (hd - (z - cz));
  const roof = new GB();
  roof.quad([cx - hw - ov, yAt(cz + hd + ov), cz + hd + ov], [cx + hw + ov, yAt(cz + hd + ov), cz + hd + ov],
    [cx + hw + ov, yAt(cz - hd - ov), cz - hd - ov], [cx - hw - ov, yAt(cz - hd - ov), cz - hd - ov], [0, 0], [1, 0], [1, 1], [0, 1], [0, 1, 0]);
  const walls = new GB();
  walls.quad([cx - hw, y0, cz - hd], [cx + hw, y0, cz - hd], [cx + hw, y0 + rh, cz - hd], [cx - hw, y0 + rh, cz - hd], [0, 0], [1, 0], [1, 0.3], [0, 0.3], [0, 0, -1]);
  for (const sx of [-1, 1]) {
    walls.tri([cx + sx * hw, y0, cz - hd], [cx + sx * hw, y0, cz + hd], [cx + sx * hw, y0 + rh, cz - hd], [0, 0], [1, 0], [0, 0.3], [sx, 0, 0]);
  }
  return { roof: roof.build(), walls: walls.build() };
}

/** Bóveda de cañón (galpones): perfil elíptico extruido a lo largo de la dimensión mayor. */
function vaultRoof(w: number, d: number, cx: number, cz: number, y0: number, rh: number): { roof: THREE.BufferGeometry; caps: THREE.BufferGeometry } {
  const alongX = w >= d;
  const L = alongX ? w / 2 : d / 2, S = alongX ? d / 2 : w / 2;
  const P = (l: number, s: number, y: number): V3 => (alongX ? [cx + l, y, cz + s] : [cx + s, y, cz + l]);
  const roof = new GB(), caps = new GB();
  const n = 10;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI, t1 = ((i + 1) / n) * Math.PI;
    const s0 = Math.cos(t0) * S, y0a = y0 + Math.sin(t0) * rh;
    const s1 = Math.cos(t1) * S, y1a = y0 + Math.sin(t1) * rh;
    const mid: V3 = [0, 1, 0];
    roof.quad(P(-L, s0, y0a), P(L, s0, y0a), P(L, s1, y1a), P(-L, s1, y1a), [0, i / n], [1, i / n], [1, (i + 1) / n], [0, (i + 1) / n], mid);
    for (const sl of [-1, 1]) {
      const out: V3 = alongX ? [sl, 0, 0] : [0, 0, sl];
      caps.tri(P(sl * L, 0, y0), P(sl * L, s0, y0a), P(sl * L, s1, y1a), [0.5, 0], [0.5 + s0 / (2 * S), 0.3], [0.5 + s1 / (2 * S), 0.3], out);
    }
  }
  return { roof: roof.build(), caps: caps.build() };
}

/** Dientes de sierra: techo industrial con ventanal vertical. */
function sawtooth(w: number, d: number, cx: number, cz: number, y0: number, rh: number): { roof: THREE.BufferGeometry; walls: THREE.BufferGeometry } {
  const alongX = w >= d;
  const L = alongX ? w / 2 : d / 2, S = alongX ? d / 2 : w / 2;
  const P = (l: number, s: number, y: number): V3 => (alongX ? [cx + l, y, cz + s] : [cx + s, y, cz + l]);
  const teeth = Math.max(2, Math.round((L * 2) / 7));
  const tl = (L * 2) / teeth;
  const roof = new GB(), walls = new GB();
  for (let i = 0; i < teeth; i++) {
    const l0 = -L + i * tl, l1 = l0 + tl;
    roof.quad(P(l0, -S, y0), P(l1, -S, y0 + rh), P(l1, S, y0 + rh), P(l0, S, y0), [0, 0], [1, 0], [1, 1], [0, 1], [0, 1, 0]);
    const fo: V3 = alongX ? [1, 0, 0] : [0, 0, 1];
    walls.quad(P(l1, -S, y0), P(l1, S, y0), P(l1, S, y0 + rh), P(l1, -S, y0 + rh), [0, 0], [1, 0], [1, 0.25], [0, 0.25], fo);
    for (const sg of [-1, 1]) {
      const out: V3 = alongX ? [0, 0, sg] : [sg, 0, 0];
      walls.tri(P(l0, sg * S, y0), P(l1, sg * S, y0), P(l1, sg * S, y0 + rh), [0, 0], [1, 0], [1, 0.25], out);
    }
  }
  return { roof: roof.build(), walls: walls.build() };
}

type Shape = 'box' | 'tiers' | 'podium' | 'octagon' | 'turret' | 'wings' | 'gable' | 'hip' | 'shed' | 'vault' | 'sawtooth';

function pick(r: () => number, table: Array<[Shape, number]>): Shape {
  const total = table.reduce((s, e) => s + e[1], 0);
  let t = r() * total;
  for (const [s, wgt] of table) { if ((t -= wgt) <= 0) return s; }
  return table[0][0];
}

const TILE_COLORS = [0xa8553b, 0x9a4a35, 0x6b7280, 0x7a5a48, 0x4b5563, 0xb5654a];

export function composeBuilding(recipe: CityBuildingRecipe): Composition {
  const r = rng(recipe.seed * 7919 + recipe.id.length * 131 + Math.round(recipe.x * 3 + recipe.z * 5));
  const W = recipe.width, D = recipe.depth, H = recipe.height;
  const fixed = recipe.kind === 'fixed';
  const st = recipe.style;
  const tall = H >= 14;
  const industrial = st === 'port' || st === 'airport';
  let table: Array<[Shape, number]>;
  if (fixed) {
    if (industrial) table = [['vault', 30], ['sawtooth', 24], ['gable', 22], ['box', 14], ['octagon', 10]];
    else if (st === 'modern') table = [['tiers', 28], ['podium', 26], ['octagon', 20], ['turret', 8], ['box', 12]];
    else if (st === 'colonial') table = [['turret', 34], ['tiers', 18], ['octagon', 10], ['podium', 10], ['box', 20]];
    else table = [['tiers', 28], ['octagon', 18], ['turret', 22], ['podium', 14], ['box', 14]];
  } else if (st === 'miraflores') {
    table = [['tiers', 22], ['podium', 18], ['octagon', 14], ['wings', 16], ['turret', 10], ['gable', 6], ['hip', 4], ['box', 8]];
  } else {
    table = [['gable', 22], ['hip', 14], ['shed', 11], ['wings', 14], ['tiers', 12], ['octagon', 8], ['turret', 8], ['box', 8]];
  }
  if (W < 10 || D < 10) table = [['box', 1]];
  let shape = pick(r, table);
  // Torres muy bajas no admiten escalonado: se convierten en techo inclinado o caja.
  if ((shape === 'tiers' || shape === 'podium') && H < 9) shape = fixed ? 'box' : 'gable';
  if (shape === 'turret' && H < 6) shape = 'box';

  const walls: THREE.BufferGeometry[] = [];
  const slabs: THREE.BufferGeometry[] = [];
  const roofs: THREE.BufferGeometry[] = [];
  let tank: Composition['tank'] = { x: W * 0.22, y: H, z: -D * 0.18 };
  let frontH = H;
  const hw = W / 2, hd = D / 2;
  const vs = (h: number) => Math.min(1, Math.max(0.2, h / H));

  switch (shape) {
    case 'box': {
      const g = (fixed ? new RoundedBoxGeometry(W, H, D, 2, THREE.MathUtils.clamp(Math.min(W, D) * 0.05, 0.3, 1.1)) : new THREE.BoxGeometry(W, H, D)).toNonIndexed();
      g.translate(0, H / 2, 0);
      walls.push(g);
      slabs.push(slabBox(W, D, H, 0, 0));
      break;
    }
    case 'tiers': {
      const n = H > 26 ? 3 : 2;
      const scales = n === 3 ? [1, 0.82, 0.64] : [1, r() < 0.5 ? 0.74 : 0.66];
      const fr = n === 3 ? [0.5, 0.28, 0.22] : [0.58, 0.42];
      let y = 0;
      frontH = H * fr[0];
      for (let i = 0; i < n; i++) {
        const th = H * fr[i];
        const w = W * scales[i], d = D * scales[i];
        // El primer escalón se retrae hacia atrás; los de arriba quedan centrados para que el techo plano cubra el tanque/AC.
        const cz = i === 0 ? 0 : -(D - d) * 0.12 * (i === 1 ? 1 : 0);
        walls.push(boxPart(w, th, d, 0, y, cz, vs(th)));
        y += th;
        if (i < n - 1) slabs.push(new THREE.BoxGeometry(w + 0.5, 0.3, d + 0.5).toNonIndexed().translate(0, y + 0.1, cz));
        else slabs.push(slabBox(w, d, y, 0, cz));
      }
      break;
    }
    case 'podium': {
      const h0 = Math.max(4, H * 0.3);
      const s = r() < 0.5 ? 0.7 : 0.62;
      walls.push(boxPart(W, h0, D, 0, 0, 0, vs(h0)));
      slabs.push(new THREE.BoxGeometry(W + 0.7, 0.35, D + 0.7).toNonIndexed().translate(0, h0 + 0.12, 0));
      const h1 = H - h0;
      walls.push(boxPart(W * s, h1, D * s, 0, h0, 0, vs(h1)));
      slabs.push(slabBox(W * s, D * s, H, 0, 0));
      frontH = h0;
      break;
    }
    case 'octagon': {
      const c = Math.min(W, D) * (0.16 + r() * 0.08);
      const pts = chamfer(W, D, c);
      walls.push(polyWalls(pts, 0, 0, 0, H, (W + D) / 2, 1));
      slabs.push(polySlab(pts, 0, 0, H));
      break;
    }
    case 'turret': {
      walls.push(boxPart(W, H, D, 0, 0, 0, 1));
      slabs.push(slabBox(W, D, H, 0, 0));
      const tw = Math.max(4.5, W * 0.26), td = Math.max(4.5, D * 0.26);
      const th = Math.max(3.4, Math.min(H * 0.35, 9));
      const tx = -(hw - tw / 2 - 0.4), tz = hd - td / 2 - 0.4;
      const pts = chamfer(tw, td, Math.min(tw, td) * 0.28);
      walls.push(polyWalls(pts, tx, tz, H, H + th, (tw + td) / 2, vs(th)));
      slabs.push(polySlab(pts, tx, tz, H + th));
      break;
    }
    case 'wings': {
      const tallD = D * (0.55 + r() * 0.1);
      const tz = -hd + tallD / 2;
      walls.push(boxPart(W, H, tallD, 0, 0, tz, 1));
      slabs.push(slabBox(W, tallD, H, 0, tz));
      const lowD = D - tallD;
      const lh = Math.max(3.2, H * (0.45 + r() * 0.15));
      const lz = hd - lowD / 2;
      walls.push(boxPart(W, lh, lowD, 0, 0, lz, vs(lh)));
      slabs.push(slabBox(W, lowD, lh, 0, lz));
      frontH = lh;
      tank = { x: W * 0.22, y: H, z: -D * 0.18 };
      break;
    }
    case 'gable':
    case 'hip':
    case 'shed': {
      walls.push(boxPart(W, H, D, 0, 0, 0, 1));
      const rh = THREE.MathUtils.clamp(Math.min(W, D) * (shape === 'shed' ? 0.16 : 0.28), 1.6, 5.2);
      const ov = 0.7;
      if (shape === 'gable') { const g = gableRoof(W, D, 0, 0, H, rh, ov); roofs.push(g.roof); walls.push(g.gables); }
      else if (shape === 'hip') roofs.push(hipRoof(W, D, 0, 0, H, rh, ov));
      else { const s = shedRoof(W, D, 0, 0, H, rh, ov); roofs.push(s.roof); walls.push(s.walls); }
      tank = null;
      break;
    }
    case 'vault': {
      walls.push(boxPart(W, H, D, 0, 0, 0, 1));
      const v = vaultRoof(W, D, 0, 0, H, Math.max(1.8, Math.min(W, D) * 0.18));
      roofs.push(v.roof); walls.push(v.caps);
      tank = null;
      break;
    }
    case 'sawtooth': {
      walls.push(boxPart(W, H, D, 0, 0, 0, 1));
      const s = sawtooth(W, D, 0, 0, H, 1.7);
      roofs.push(s.roof); walls.push(s.walls);
      tank = null;
      break;
    }
  }
  return { walls, slabs, roofs, roofTint: TILE_COLORS[Math.floor(r() * TILE_COLORS.length)], tank: tall || shape !== 'box' || !fixed ? tank : tank, frontH, shape };
}
