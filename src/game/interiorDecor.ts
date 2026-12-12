import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/**
 * Kit de decoración interior. Trabaja en un marco local (x derecha, z + hacia la puerta, z - al fondo)
 * rotado 0, ±π/2 o π respecto al mundo. Toda la geometría se fusiona por material al llamar `flush()`
 * para que cientos de props cuesten pocas draw calls.
 */
export interface Frame { ox: number; oy: number; oz: number; rot: 0 | 1 | 2 | 3 } // rot * π/2 (sentido three: rotation.y)

const matCache = new Map<string, THREE.MeshStandardMaterial>();
const mat = (color: number, rough = 0.7, metal = 0, emissive = 0, ei = 0) => {
  const key = [color, rough, metal, emissive, ei].join('|');
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = ei; }
    matCache.set(key, m);
  }
  return m;
};
export const M = {
  wood: () => mat(0x7a4a28, 0.62), woodLight: () => mat(0xc79a62, 0.6), woodDark: () => mat(0x3b2416, 0.6),
  white: () => mat(0xf1f5f9, 0.5), cream: () => mat(0xe8dcc3, 0.8), black: () => mat(0x15181d, 0.5, 0.2),
  metal: () => mat(0x8793a1, 0.35, 0.8), steel: () => mat(0xcbd5e1, 0.28, 0.85), dark: () => mat(0x273341, 0.5, 0.5),
  glass: () => { const m = mat(0x9bd3e6, 0.12, 0.1); m.transparent = true; m.opacity = 0.35; return m; },
  screen: () => mat(0x0b2438, 0.2, 0, 0x38bdf8, 0.7), lamp: () => mat(0xfff1c9, 0.4, 0, 0xffd98a, 0.95),
  red: () => mat(0xb91c1c, 0.6), green: () => mat(0x15803d, 0.65), blue: () => mat(0x1d4ed8, 0.6), yellow: () => mat(0xeab308, 0.6),
  orange: () => mat(0xea580c, 0.65), leaf: () => mat(0x2f7a3a, 0.9), pot: () => mat(0xa8552f, 0.85), rubber: () => mat(0x101214, 0.95),
  tile: () => mat(0xd9e2ec, 0.35), brick: () => mat(0x9a4a35, 0.9), fabric: (c: number) => mat(c, 0.92), paint: (c: number) => mat(c, 0.75),
};

const texCache = new Map<string, THREE.CanvasTexture>();
const labelTex = (text: string, fg: string, bg: string, sub?: string) => {
  const key = text + fg + bg + (sub ?? '');
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, 496, 144);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${sub ? 64 : 76}px sans-serif`; g.fillText(text, 256, sub ? 62 : 82, 470);
  if (sub) { g.font = '600 34px sans-serif'; g.fillText(sub, 256, 122, 470); }
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(key, t);
  return t;
};
const artTex = (seed: number) => {
  const key = 'art' + seed;
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const g = c.getContext('2d')!;
  const pal = [['#f59e0b', '#1d4ed8', '#be123c'], ['#0e7490', '#fde68a', '#7c3aed'], ['#15803d', '#fb923c', '#1e3a8a'], ['#e11d48', '#fef3c7', '#0f766e']][seed % 4];
  g.fillStyle = pal[1]; g.fillRect(0, 0, 256, 192);
  g.fillStyle = pal[0]; g.beginPath(); g.arc(70 + (seed % 3) * 40, 70, 46, 0, 7); g.fill();
  g.fillStyle = pal[2]; g.beginPath(); g.moveTo(0, 192); g.lineTo(110, 80 + (seed % 2) * 30); g.lineTo(256, 192); g.fill();
  g.fillStyle = pal[0] + 'aa'; g.fillRect(150, 30, 70, 90);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
};

export class InteriorKit {
  private groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private theta: number;
  private flat: THREE.Mesh[] = [];
  constructor(private scene: THREE.Scene, private addCol: AddCollider, private f: Frame, private tag: string) {
    this.theta = f.rot * Math.PI / 2;
  }
  /** Local → mundo. */
  w(lx: number, lz: number): [number, number] {
    const c = Math.cos(this.theta), s = Math.sin(this.theta);
    return [this.f.ox + lx * c + lz * s, this.f.oz - lx * s + lz * c];
  }
  mesh(m: THREE.Material, g: THREE.BufferGeometry, lx: number, y: number, lz: number, ry = 0) { this.push(m, g, lx, y, lz, ry); }
  private push(m: THREE.Material, g: THREE.BufferGeometry, lx: number, y: number, lz: number, ry = 0) {
    const [wx, wz] = this.w(lx, lz);
    g.rotateY(this.theta + ry);
    g.translate(wx, this.f.oy + y, wz);
    const list = this.groups.get(m) ?? [];
    list.push(g.index ? g.toNonIndexed() : g);
    this.groups.set(m, list);
  }
  private col(lx: number, lz: number, sx: number, sy: number, sz: number, y: number) {
    const [wx, wz] = this.w(lx, lz);
    const swap = this.f.rot % 2 === 1;
    this.addCol(wx, this.f.oy + y + sy / 2, wz, swap ? sz : sx, sy, swap ? sx : sz, this.tag + '_prop');
  }
  /** Solo colisión, sin malla. */
  collide(lx: number, lz: number, sx: number, sy: number, sz: number, y = 0) { this.col(lx, lz, sx, sy, sz, y); }
  /** Caja con base en y (suelo local = 0). */
  box(m: THREE.Material, sx: number, sy: number, sz: number, lx: number, y: number, lz: number, solid = false, ry = 0) {
    this.push(m, new THREE.BoxGeometry(sx, sy, sz), lx, y + sy / 2, lz, ry);
    if (solid) this.col(lx, lz, sx, sy, sz, y);
  }
  cyl(m: THREE.Material, r: number, h: number, lx: number, y: number, lz: number, solid = false, seg = 12, rt?: number) {
    this.push(m, new THREE.CylinderGeometry(rt ?? r, r, h, seg), lx, y + h / 2, lz);
    if (solid) this.col(lx, lz, r * 2, h, r * 2, y);
  }
  sph(m: THREE.Material, r: number, lx: number, y: number, lz: number, sy = 1) {
    const g = new THREE.SphereGeometry(r, 12, 9); g.scale(1, sy, 1);
    this.push(m, g, lx, y, lz);
  }
  /** Plano con textura (cartel/cuadro) pegado a una pared. facing: dirección local hacia la que mira. */
  plane(tex: THREE.Texture, sw: number, sh: number, lx: number, y: number, lz: number, facing: 'n' | 's' | 'e' | 'w', lit = false) {
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: lit ? 0xffffff : 0, emissiveMap: lit ? tex : null, emissiveIntensity: lit ? 0.55 : 0 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), m);
    // n = mira hacia -z local (pared del fondo), s = hacia +z, e = hacia +x, w = hacia -x
    const ry = facing === 's' ? 0 : facing === 'n' ? Math.PI : facing === 'e' ? Math.PI / 2 : -Math.PI / 2;
    const [wx, wz] = this.w(lx, lz);
    mesh.position.set(wx, this.f.oy + y, wz);
    mesh.rotation.y = this.theta + ry;
    this.scene.add(mesh);
    this.flat.push(mesh);
  }
  label(text: string, fg: string, bg: string, sw: number, sh: number, lx: number, y: number, lz: number, facing: 'n' | 's' | 'e' | 'w', sub?: string) {
    this.plane(labelTex(text, fg, bg, sub), sw, sh, lx, y, lz, facing, true);
  }
  art(seed: number, lx: number, y: number, lz: number, facing: 'n' | 's' | 'e' | 'w', sw = 1.3, sh = 0.95) {
    // marco + lienzo
    const horiz = facing === 'n' || facing === 's';
    const dz = facing === 'n' ? 0.03 : facing === 's' ? -0.03 : 0; const dx = facing === 'e' ? -0.03 : facing === 'w' ? 0.03 : 0;
    this.box(M.woodDark(), horiz ? sw + 0.1 : 0.06, sh + 0.1, horiz ? 0.06 : sw + 0.1, lx + dx, y - sh / 2 - 0.05, lz + dz);
    const off = 0.02;
    this.plane(artTex(seed), sw, sh, lx + (facing === 'e' ? off : facing === 'w' ? -off : 0), y, lz + (facing === 's' ? off : facing === 'n' ? -off : 0), facing);
  }

  // ───────────── Mobiliario compuesto ─────────────
  chair(lx: number, lz: number, m = M.woodLight(), ry = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const p = (x: number, z: number): [number, number] => [lx + x * c + z * s, lz - x * s + z * c];
    this.box(m, 0.46, 0.06, 0.46, lx, 0.44, lz, false, ry);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [x, z] = p(sx * 0.2, sz * 0.2); this.box(m, 0.05, 0.44, 0.05, x, 0, z); }
    const [bx, bz] = p(0, -0.22); this.box(m, 0.46, 0.5, 0.05, bx, 0.5, bz, false, ry);
    this.col(lx, lz, 0.5, 0.9, 0.5, 0);
  }
  table(lx: number, lz: number, w: number, d: number, h = 0.76, top = M.wood(), legs = M.woodDark()) {
    this.box(top, w, 0.07, d, lx, h - 0.07, lz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(legs, 0.07, h - 0.07, 0.07, lx + sx * (w / 2 - 0.08), 0, lz + sz * (d / 2 - 0.08));
    this.col(lx, lz, w, h, d, 0);
  }
  diningSet(lx: number, lz: number, w = 1.8, d = 0.95, seatsX = 2, seatsZ = 1) {
    this.table(lx, lz, w, d);
    for (let i = 0; i < seatsX; i++) {
      const x = lx + (seatsX === 1 ? 0 : (i / (seatsX - 1) - 0.5) * (w - 0.7));
      this.chair(x, lz + d / 2 + 0.38, M.woodLight(), Math.PI);
      this.chair(x, lz - d / 2 - 0.38, M.woodLight(), 0);
    }
    if (seatsZ > 0) { this.chair(lx + w / 2 + 0.38, lz, M.woodLight(), -Math.PI / 2); this.chair(lx - w / 2 - 0.38, lz, M.woodLight(), Math.PI / 2); }
    // mantel y centro de mesa
    this.box(M.fabric(0xb91c1c), w * 0.5, 0.01, d * 0.8, lx, 0.765, lz);
    this.cyl(M.glass(), 0.05, 0.16, lx, 0.77, lz);
  }
  sofa(lx: number, lz: number, w = 2.2, color = 0x4b5d73, ry = 0) {
    const f = M.fabric(color);
    this.push(f, new THREE.BoxGeometry(w, 0.42, 0.95), lx, 0.3, lz, ry);
    const c = Math.cos(ry), s = Math.sin(ry);
    const back = (dx: number, dz: number): [number, number] => [lx + dx * c + dz * s, lz - dx * s + dz * c];
    const [bx, bz] = back(0, -0.4); this.push(f, new THREE.BoxGeometry(w, 0.55, 0.2), bx, 0.72, bz, ry);
    for (const sx of [-1, 1]) { const [ax, az] = back(sx * (w / 2 - 0.1), 0); this.push(f, new THREE.BoxGeometry(0.2, 0.34, 0.95), ax, 0.65, az, ry); }
    for (const sx of [-0.5, 0.5]) { const [cx, cz] = back(sx * (w / 2 - 0.2) * 0.9, 0.05); this.push(mat(color + 0x151515, 0.9), new THREE.BoxGeometry(0.5, 0.1, 0.45), cx, 0.55, cz, ry); }
    { const sw = Math.abs(Math.sin(ry)) > 0.5; this.col(lx, lz, sw ? 0.95 : w, 0.9, sw ? w : 0.95, 0); }
  }
  bed(lx: number, lz: number, color = 0x2563a8, ry = 0, w = 1.6, l = 2.0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    const p = (dx: number, dz: number): [number, number] => [lx + dx * c + dz * s, lz - dx * s + dz * c];
    this.push(M.woodDark(), new THREE.BoxGeometry(w + 0.1, 0.3, l + 0.1), lx, 0.25, lz, ry);
    this.push(M.white(), new THREE.BoxGeometry(w, 0.22, l), lx, 0.5, lz, ry);
    const [qx, qz] = p(0, 0.28); this.push(M.fabric(color), new THREE.BoxGeometry(w + 0.04, 0.12, l * 0.65), qx, 0.66, qz, ry);
    const [hx, hz] = p(0, -l / 2 - 0.04); this.push(M.woodDark(), new THREE.BoxGeometry(w + 0.14, 0.95, 0.1), hx, 0.62, hz, ry);
    for (const sx of [-0.35, 0.35]) { const [px, pz] = p(sx * w * 0.7, -l / 2 + 0.3); this.push(M.white(), new THREE.BoxGeometry(0.55, 0.13, 0.35), px, 0.68, pz, ry); }
    { const sw = Math.abs(Math.sin(ry)) > 0.5; this.col(lx, lz, sw ? l : w, 0.7, sw ? w : l, 0); }
  }
  nightstand(lx: number, lz: number) { this.box(M.wood(), 0.45, 0.5, 0.4, lx, 0, lz, true); this.cyl(M.lamp(), 0.1, 0.18, lx, 0.5, lz, false, 10, 0.16 * 0.7); }
  wardrobe(lx: number, lz: number, w = 1.6, d = 0.6, h = 2.2) {
    this.box(M.woodLight(), w, h, d, lx, 0, lz, true);
    this.box(M.woodDark(), 0.02, h - 0.2, 0.02, lx, 0.1, lz + d / 2 + 0.01);
    for (const sx of [-0.06, 0.06]) this.box(M.steel(), 0.025, 0.25, 0.03, lx + sx, 1.0, lz + d / 2 + 0.02);
  }
  tv(lx: number, lz: number, ry = 0, w = 1.1) {
    this.box(M.woodDark(), w + 0.3, 0.45, 0.4, lx, 0, lz, true);
    this.box(M.black(), w, 0.62, 0.05, lx, 0.62, lz, false, ry);
    this.box(M.screen(), w - 0.08, 0.54, 0.02, lx, 0.66, lz + 0.03, false, ry);
  }
  lamp(lx: number, lz: number, h = 1.5) {
    this.cyl(M.dark(), 0.12, 0.04, lx, 0, lz); this.cyl(M.dark(), 0.02, h, lx, 0, lz);
    this.cyl(M.lamp(), 0.2, 0.28, lx, h, lz, false, 12, 0.12);
  }
  plant(lx: number, lz: number, s = 1) {
    this.cyl(M.pot(), 0.2 * s, 0.4 * s, lx, 0, lz, true, 10, 0.26 * s);
    this.sph(M.leaf(), 0.34 * s, lx, 0.8 * s, lz, 1.2);
    this.sph(M.leaf(), 0.24 * s, lx + 0.14 * s, 1.1 * s, lz - 0.06 * s, 1.1);
  }
  rug(lx: number, lz: number, w: number, d: number, color = 0x8b2e2e, border = 0xe8d9a8) {
    this.box(M.fabric(border), w, 0.015, d, lx, 0.005, lz);
    this.box(M.fabric(color), w - 0.3, 0.02, d - 0.3, lx, 0.01, lz);
    this.box(M.fabric(border), w - 0.7, 0.025, d - 0.7, lx, 0.015, lz, false);
    this.box(M.fabric(color), w - 0.85, 0.03, d - 0.85, lx, 0.018, lz);
  }
  window(lx: number, y: number, lz: number, facing: 'n' | 's' | 'e' | 'w', w = 1.6, h = 1.2) {
    const horiz = facing === 'n' || facing === 's';
    const sx = horiz ? w : 0.1, sz = horiz ? 0.1 : w;
    const off = (facing === 's' ? -1 : facing === 'n' ? 1 : 0) * 0.04;
    const offx = (facing === 'e' ? -1 : facing === 'w' ? 1 : 0) * 0.04;
    this.box(M.white(), sx + (horiz ? 0.1 : 0), h + 0.1, sz + (horiz ? 0 : 0.1), lx + offx, y, lz + off);
    this.box(M.glass(), horiz ? w - 0.1 : 0.06, h - 0.1, horiz ? 0.06 : w - 0.1, lx + offx * 1.5, y + 0.05, lz + off * 1.5);
    this.box(M.white(), horiz ? 0.05 : 0.12, h, horiz ? 0.12 : 0.05, lx + offx * 2, y + 0.05, lz + off * 2);
  }
  shelfUnit(lx: number, lz: number, w: number, d: number, h: number, _ry: 0 | 1 = 0, products = true, seed = 0) {
    const frame = M.metal();
    this.box(M.dark(), w, h, 0.04, lx, 0, lz - d / 2 + 0.02); // fondo
    for (const sx of [-1, 1]) this.box(frame, 0.05, h, d, lx + sx * (w / 2 - 0.025), 0, lz);
    const levels = Math.max(3, Math.floor(h / 0.5));
    const cols = [0xdc2626, 0xfacc15, 0x16a34a, 0x2563eb, 0xf97316, 0xe5e7eb, 0x9333ea];
    for (let L = 0; L <= levels; L++) {
      const y = L * (h - 0.05) / levels;
      this.box(frame, w, 0.05, d, lx, y, lz);
      if (!products || L === levels) continue;
      const n = Math.max(3, Math.floor(w / 0.26));
      for (let i = 0; i < n; i++) {
        const along = ((i + 0.5) / n - 0.5) * (w - 0.14);
        const ph = 0.15 + ((i * 7 + L * 3 + seed) % 3) * 0.05;
        const cc = cols[(i * 3 + L * 2 + seed) % cols.length];
        this.box(M.paint(cc), 0.17, ph, d * 0.6, lx + along, y + 0.05, lz + d * 0.15);
      }
    }
    this.col(lx, lz, w, h, d, 0);
  }
  fridge(lx: number, lz: number, w = 0.9, h = 1.9, glassDoor = false) {
    this.box(M.white(), w, h, 0.75, lx, 0, lz, true);
    this.box(glassDoor ? M.glass() : M.steel(), w - 0.08, h - 0.14, 0.03, lx, 0.07, lz + 0.38);
    this.box(M.steel(), 0.03, 0.5, 0.04, lx + w / 2 - 0.1, h * 0.45, lz + 0.4);
    if (glassDoor) for (let i = 0; i < 4; i++) this.box(M.paint([0xdc2626, 0x2563eb, 0xfacc15, 0x16a34a][i]), w - 0.2, 0.2, 0.3, lx, 0.25 + i * 0.4, lz + 0.18);
  }
  counter(lx: number, lz: number, w: number, d = 0.85, top = M.woodDark(), body = M.wood(), solid = true) {
    this.box(body, w, 1.0, d, lx, 0, lz, solid);
    this.box(top, w + 0.1, 0.06, d + 0.12, lx, 1.0, lz);
  }
  register(lx: number, lz: number, ry = 0) {
    this.box(M.dark(), 0.42, 0.14, 0.38, lx, 1.06, lz, false, ry);
    this.box(M.screen(), 0.3, 0.2, 0.03, lx, 1.2, lz, false, ry);
  }
  monitor(lx: number, lz: number, ry = 0) {
    this.box(M.black(), 0.55, 0.34, 0.04, lx, 0.92, lz, false, ry);
    this.box(M.screen(), 0.5, 0.29, 0.02, lx, 0.945, lz + (Math.cos(ry) * 0.025), false, ry);
    this.box(M.dark(), 0.1, 0.16, 0.1, lx, 0.78, lz - 0.02);
    this.box(M.black(), 0.4, 0.02, 0.14, lx, 0.78, lz + 0.18, false, ry);
  }
  desk(lx: number, lz: number, w = 1.6, d = 0.8, ry = 0) {
    this.box(M.woodLight(), w, 0.05, d, lx, 0.74, lz, false, ry);
    this.box(M.dark(), 0.05, 0.74, d - 0.1, lx - w / 2 + 0.05, 0, lz); this.box(M.dark(), 0.05, 0.74, d - 0.1, lx + w / 2 - 0.05, 0, lz);
    this.col(lx, lz, w, 0.78, d, 0);
  }
  officeChair(lx: number, lz: number) {
    this.cyl(M.black(), 0.04, 0.4, lx, 0, lz); this.cyl(M.black(), 0.24, 0.05, lx, 0.38, lz, false, 12);
    this.box(M.black(), 0.5, 0.55, 0.08, lx, 0.5, lz - 0.2);
    for (const a of [0, 1, 2, 3, 4]) this.box(M.dark(), 0.34, 0.03, 0.05, lx, 0.02, lz, false, a * 1.2566);
  }
  crate(lx: number, lz: number, s = 0.7, color = 0x9a6b3a) { this.box(M.paint(color), s, s, s, lx, 0, lz, true); this.box(M.woodDark(), s + 0.02, 0.05, s + 0.02, lx, s * 0.5, lz); }
  pallet(lx: number, lz: number, w = 1.2, d = 1.0, stack = 2) {
    this.box(M.woodLight(), w, 0.14, d, lx, 0, lz);
    for (let i = 0; i < stack; i++) this.box(M.paint(i % 2 ? 0xb08968 : 0x9c7a4f), w * 0.92, 0.5, d * 0.92, lx, 0.14 + i * 0.5, lz);
    this.col(lx, lz, w, 0.14 + stack * 0.5, d, 0);
  }
  tires(lx: number, lz: number, n = 3) {
    for (let i = 0; i < n; i++) { this.cyl(M.rubber(), 0.34, 0.24, lx, i * 0.24, lz, false, 16); this.cyl(M.steel(), 0.16, 0.25, lx, i * 0.24, lz, false, 12); }
    this.col(lx, lz, 0.7, n * 0.24, 0.7, 0);
  }
  column(lx: number, lz: number, h: number, w = 0.5) { this.box(M.cream(), w, h, w, lx, 0, lz, true); this.box(M.white(), w + 0.12, 0.2, w + 0.12, lx, 0, lz); this.box(M.white(), w + 0.12, 0.2, w + 0.12, lx, h - 0.2, lz); }
  mannequin(lx: number, lz: number, color = 0xd9d4c8, cloth = 0x2563eb) {
    this.cyl(M.dark(), 0.2, 0.04, lx, 0, lz); this.cyl(M.dark(), 0.02, 0.5, lx, 0, lz);
    this.cyl(M.fabric(color), 0.1, 0.55, lx, 0.5, lz, false, 8); this.box(M.fabric(cloth), 0.42, 0.55, 0.22, lx, 0.95, lz); this.sph(M.fabric(color), 0.1, lx, 1.62, lz);
    this.box(M.fabric(cloth), 0.34, 0.4, 0.2, lx, 0.55, lz);
    this.col(lx, lz, 0.45, 1.7, 0.3, 0);
  }
  clothesRail(lx: number, lz: number, w: number, ry = 0, seed = 0) {
    const sx = ry ? 0.05 : w, sz = ry ? w : 0.05;
    this.box(M.steel(), sx, 0.04, sz, lx, 1.6, lz);
    for (const e of [-1, 1]) this.box(M.steel(), 0.05, 1.6, 0.05, lx + (ry ? 0 : e * w / 2), 0, lz + (ry ? e * w / 2 : 0));
    const cols = [0xdc2626, 0x2563eb, 0x16a34a, 0xfacc15, 0x111827, 0xf8fafc, 0x9333ea, 0xf97316];
    const n = Math.floor(w / 0.18);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * (w - 0.2);
      this.box(M.fabric(cols[(i + seed) % cols.length]), ry ? 0.1 : 0.14, 0.75, ry ? 0.14 : 0.1, lx + (ry ? 0 : a), 0.85, lz + (ry ? a : 0));
    }
    this.col(lx, lz, ry ? 0.5 : w, 1.7, ry ? w : 0.5, 0);
  }
  folded(lx: number, y: number, lz: number, w: number, d: number, seed = 0) {
    const cols = [0xdc2626, 0x2563eb, 0x16a34a, 0xfacc15, 0x374151, 0xe5e7eb, 0x9333ea];
    for (let i = 0; i < 4; i++) this.box(M.fabric(cols[(seed + i) % cols.length]), w, 0.09, d, lx, y + i * 0.09, lz);
  }
  fabricRolls(lx: number, lz: number, n = 5, seed = 0) {
    const cols = [0xdc2626, 0x2563eb, 0x16a34a, 0xfacc15, 0x111827, 0xf97316, 0x9333ea];
    for (let i = 0; i < n; i++) {
      const x = lx + (i - (n - 1) / 2) * 0.34;
      const g = new THREE.CylinderGeometry(0.14, 0.14, 1.0, 10); g.rotateX(Math.PI / 2);
      this.push(M.fabric(cols[(i + seed) % cols.length]), g, x, 0.3 + (i % 2) * 0.28, lz);
    }
  }
  sewing(lx: number, lz: number, ry = 0) {
    this.table(lx, lz, 1.1, 0.6, 0.78, M.woodLight(), M.dark());
    this.box(M.dark(), 0.4, 0.24, 0.16, lx, 0.78, lz - 0.1, false, ry);
    this.box(M.steel(), 0.04, 0.16, 0.04, lx + 0.12, 0.96, lz - 0.05);
  }
  toilet(lx: number, lz: number) { this.box(M.white(), 0.4, 0.4, 0.28, lx, 0, lz, true); this.box(M.white(), 0.38, 0.36, 0.16, lx, 0.4, lz - 0.2); }
  sink(lx: number, lz: number) { this.box(M.white(), 0.6, 0.12, 0.45, lx, 0.82, lz, true); this.box(M.white(), 0.16, 0.82, 0.16, lx, 0, lz); this.cyl(M.steel(), 0.02, 0.2, lx, 0.94, lz - 0.15); }
  kitchen(lx: number, lz: number, w: number) {
    this.box(M.woodLight(), w, 0.86, 0.62, lx, 0, lz, true); this.box(M.dark(), w + 0.04, 0.05, 0.66, lx, 0.86, lz);
    this.box(M.woodLight(), w, 0.7, 0.34, lx, 1.6, lz - 0.15);
    this.box(M.steel(), 0.62, 0.02, 0.5, lx - w / 2 + 0.55, 0.92, lz); // lavatorio
    this.box(M.black(), 0.6, 0.02, 0.5, lx + w / 2 - 0.5, 0.92, lz);
    for (const o of [-0.15, 0.15]) for (const p of [-0.12, 0.12]) this.cyl(M.metal(), 0.07, 0.02, lx + w / 2 - 0.5 + o, 0.93, lz + p, false, 10);
    this.cyl(M.steel(), 0.18, 0.2, lx + w / 2 - 0.5, 0.94, lz, false, 12); // olla
  }
  bench(lx: number, lz: number, w = 1.8, ry = 0, m = M.dark()) {
    this.box(m, w, 0.08, 0.4, lx, 0.44, lz, false, ry);
    this.box(m, 0.06, 0.44, 0.34, lx - w / 2 + 0.1, 0, lz); this.box(m, 0.06, 0.44, 0.34, lx + w / 2 - 0.1, 0, lz);
    this.col(lx, lz, ry ? 0.4 : w, 0.5, ry ? w : 0.4, 0);
  }
  vending(lx: number, lz: number, color = 0xb91c1c) {
    this.box(M.paint(color), 0.9, 1.85, 0.8, lx, 0, lz, true);
    this.box(M.glass(), 0.64, 1.1, 0.03, lx - 0.08, 0.55, lz + 0.41);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) this.box(M.paint([0xfacc15, 0x2563eb, 0x16a34a, 0xf8fafc][(i + j) % 4]), 0.14, 0.2, 0.1, lx - 0.26 + j * 0.18, 0.62 + i * 0.26, lz + 0.35);
    this.box(M.black(), 0.16, 0.6, 0.03, lx + 0.34, 0.8, lz + 0.41);
  }
  atm(lx: number, lz: number) {
    this.box(M.dark(), 0.8, 1.7, 0.6, lx, 0, lz, true); this.box(M.screen(), 0.5, 0.36, 0.03, lx, 1.15, lz + 0.31);
    this.box(M.green(), 0.56, 0.1, 0.04, lx, 1.56, lz + 0.31); this.box(M.steel(), 0.4, 0.06, 0.05, lx, 0.92, lz + 0.31);
  }
  /** Postes y cordón de fila (banco / aeropuerto). */
  queueRope(lx: number, lz: number, len: number, alongX = true) {
    const n = 2;
    for (let i = 0; i < n; i++) { const a = (i - 0.5) * len; this.cyl(M.steel(), 0.04, 0.9, lx + (alongX ? a : 0), 0, lz + (alongX ? 0 : a), false, 8); this.sph(M.steel(), 0.06, lx + (alongX ? a : 0), 0.93, lz + (alongX ? 0 : a)); }
    this.box(M.red(), alongX ? len : 0.03, 0.04, alongX ? 0.03 : len, lx, 0.82, lz);
  }
  ceilingBeams(w: number, d: number, h: number, step = 4, m = M.woodDark()) {
    for (let x = -w / 2 + step / 2; x < w / 2; x += step) this.box(m, 0.22, 0.3, d - 0.6, x, h - 0.3, 0);
  }
  ceilingLights(w: number, d: number, h: number, nx: number, nz: number) {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = ((i + 0.5) / nx - 0.5) * (w - 2), z = ((j + 0.5) / nz - 0.5) * (d - 2);
      this.box(M.white(), 1.2, 0.06, 0.3, x, h - 0.1, z); this.box(M.lamp(), 1.1, 0.03, 0.2, x, h - 0.13, z);
    }
  }
  pendants(pts: Array<[number, number]>, h: number) { for (const [x, z] of pts) { this.cyl(M.dark(), 0.012, 1.0, x, h - 1.0, z); this.cyl(M.lamp(), 0.28, 0.2, x, h - 1.2, z, false, 14, 0.1); } }
  baseboard(w: number, d: number, m = M.woodDark(), h = 0.14) {
    this.box(m, w, h, 0.03, 0, 0, -d / 2 + 0.03); this.box(m, 0.03, h, d, -w / 2 + 0.03, 0, 0); this.box(m, 0.03, h, d, w / 2 - 0.03, 0, 0);
    this.box(m, w / 2 - 1.7, h, 0.03, -(w / 4 + 0.85), 0, d / 2 - 0.03); this.box(m, w / 2 - 1.7, h, 0.03, (w / 4 + 0.85), 0, d / 2 - 0.03);
  }
  /** Aplica todo: fusiona por material y agrega al escenario. */
  flush() {
    for (const [m, list] of this.groups) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, m);
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = true;
      this.scene.add(mesh);
    }
    this.groups.clear();
  }
}
