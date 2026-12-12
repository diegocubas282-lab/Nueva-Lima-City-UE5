import * as THREE from 'three';

/**
 * Fachadas detalladas del Gran Mall: pilastras, letrero con marco y luces, toldo rayado,
 * vitrinas con vidrio y utilería temática, puerta de vidrio con manijas y felpudo.
 * Se construye en un grupo local (z+ hacia el pasillo) que se rota a cada fachada.
 */

export type ShopTheme =
  | 'ropa' | 'elegante' | 'deportiva' | 'calzado' | 'tecno' | 'cafe' | 'cine' | 'juguetes'
  | 'farmacia' | 'libros' | 'joyeria' | 'deportes' | 'helado' | 'polleria' | 'barberia' | 'tatuajes' | 'gimnasio';

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();
const G = (key: string, make: () => THREE.BufferGeometry) => {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
};
const M = (color: number, rough = 0.7, metal = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
  const key = `${color}_${rough}_${metal}_${JSON.stringify(extra)}`;
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }); matCache.set(key, m); }
  return m;
};
const glow = (color: number) => {
  const key = `glow_${color}`;
  let m = matCache.get(key);
  if (!m) { m = new THREE.MeshBasicMaterial({ color }); matCache.set(key, m); }
  return m;
};
const glass = M(0xa8d8ea, 0.1, 0.1, { transparent: true, opacity: 0.28, side: THREE.DoubleSide });
const dark = M(0x1f2430, 0.5, 0.6);
const gold = M(0xe0b43a, 0.3, 0.9);
const white = M(0xf4f1ea, 0.8);

function stripedAwning(color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f8fafc' : color; g.fillRect(i * 32, 0, 32, 64); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const awningCache = new Map<string, THREE.CanvasTexture>();

interface Ctx {
  g: THREE.Group;
  box: (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry?: number) => THREE.Mesh;
  cyl: (r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg?: number) => THREE.Mesh;
  sph: (r: number, mat: THREE.Material, x: number, y: number, z: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh;
}

function makeCtx(g: THREE.Group): Ctx {
  const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  return {
    g,
    box: (w, h, d, mat, x, y, z, ry = 0) => { const m = put(G(`b${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d)), mat, x, y, z); m.rotation.y = ry; return m; },
    cyl: (r, h, mat, x, y, z, seg = 14) => put(G(`c${r}_${h}_${seg}`, () => new THREE.CylinderGeometry(r, r, h, seg)), mat, x, y, z),
    sph: (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = put(G(`s${r}`, () => new THREE.SphereGeometry(r, 14, 10)), mat, x, y, z); m.scale.set(sx, sy, sz); return m; },
  };
}

const PALETTE = [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xa855f7, 0xec4899, 0xfacc15, 0x14b8a6];

/** Utilería de vitrina. x0 = centro local de la vitrina, ww = ancho útil, zf = fondo de la vitrina. */
function fillWindow(c: Ctx, theme: ShopTheme, x0: number, ww: number, accent: number, variant: number) {
  const { box, cyl, sph } = c;
  const baseY = 0.62;
  box(ww - 0.3, 0.12, 0.8, M(0x3a3028, 0.6), x0, baseY, 0.5); // tarima
  const top = baseY + 0.06;
  const shelf = (y: number, w: number) => box(w, 0.06, 0.45, M(0xcdbfa8, 0.6), x0, y, 0.3);
  switch (theme) {
    case 'ropa': case 'elegante': case 'deportiva': {
      const suit = theme === 'elegante';
      const n = Math.max(2, Math.floor(ww / 1.8));
      for (let i = 0; i < n; i++) {
        const mx = x0 - ww / 2 + 0.9 + i * ((ww - 1.8) / Math.max(1, n - 1));
        const col = suit ? (i % 2 ? 0x111827 : 0x1e3a8a) : PALETTE[(i + variant) % PALETTE.length];
        cyl(0.04, 0.5, dark, mx, top + 0.3, 0.45);
        const body = sph(0.26, M(col, 0.7), mx, top + 1.15, 0.45, 1, 1.9, 0.62);
        body.castShadow = false;
        cyl(0.07, 0.14, M(0xe8d5c0, 0.8), mx, top + 1.82, 0.45);
        sph(0.12, M(0xe8d5c0, 0.8), mx, top + 2.0, 0.45);
        if (suit) sph(0.04, gold, mx, top + 1.3, 0.69);
      }
      // percha con ropa colgada al fondo
      box(ww - 0.6, 0.04, 0.04, dark, x0, top + 2.35, 0.14);
      for (let i = 0; i < 6; i++) box(0.34, 0.6, 0.06, M(PALETTE[(i + variant + 2) % PALETTE.length], 0.8), x0 - ww / 2 + 0.7 + i * ((ww - 1.4) / 5), top + 2.0, 0.14);
      break;
    }
    case 'calzado': {
      for (const [y, cnt] of [[top + 0.5, 4], [top + 1.3, 4], [top + 2.1, 4]] as Array<[number, number]>) {
        shelf(y, ww - 0.5);
        for (let i = 0; i < cnt; i++) {
          const sx = x0 - ww / 2 + 0.8 + i * ((ww - 1.6) / (cnt - 1));
          box(0.46, 0.16, 0.17, M(PALETTE[(i + Math.floor(y * 3)) % PALETTE.length], 0.6), sx, y + 0.11, 0.3);
          box(0.2, 0.2, 0.17, M(0xf1f5f9, 0.6), sx - 0.15, y + 0.2, 0.3);
        }
      }
      break;
    }
    case 'tecno': {
      for (let i = 0; i < 3; i++) {
        const sx = x0 - ww / 2 + 1.0 + i * ((ww - 2) / 2);
        box(0.9, 0.55, 0.05, dark, sx, top + 1.2, 0.35);
        box(0.8, 0.45, 0.02, glow([0x38bdf8, 0xa78bfa, 0x34d399][(i + variant) % 3]), sx, top + 1.2, 0.38);
        cyl(0.03, 0.5, dark, sx, top + 0.8, 0.35);
        box(0.35, 0.03, 0.25, dark, sx, top + 0.55, 0.35);
      }
      shelf(top + 2.2, ww - 0.5);
      for (let i = 0; i < 6; i++) box(0.22, 0.4, 0.04, M(0x0f172a, 0.3, 0.7), x0 - ww / 2 + 0.7 + i * ((ww - 1.4) / 5), top + 2.45, 0.3);
      break;
    }
    case 'cafe': case 'helado': case 'polleria': {
      box(ww - 0.8, 0.9, 0.5, M(theme === 'cafe' ? 0x5b3a1e : 0xf1f5f9, 0.6), x0, top + 0.45, 0.45);
      box(ww - 0.7, 0.06, 0.6, M(0x2b2f36, 0.4, 0.3), x0, top + 0.93, 0.45);
      for (let i = 0; i < 5; i++) {
        const sx = x0 - ww / 2 + 0.9 + i * ((ww - 1.8) / 4);
        if (theme === 'helado') {
          const cone = new THREE.Mesh(G('cone', () => new THREE.ConeGeometry(0.1, 0.28, 10)), M(0xd9a35b, 0.8));
          cone.position.set(sx, top + 1.2, 0.45); cone.rotation.x = Math.PI; c.g.add(cone);
          sph(0.12, M(PALETTE[(i + variant) % PALETTE.length], 0.5), sx, top + 1.42, 0.45);
        } else if (theme === 'polleria') {
          cyl(0.13, 0.32, M(0xc98a2a, 0.5), sx, top + 1.15, 0.45);
        } else {
          cyl(0.08, 0.14, white, sx, top + 1.03, 0.45);
        }
      }
      if (theme === 'cafe') { box(0.7, 0.55, 0.45, M(0x9ca3af, 0.3, 0.8), x0 + ww / 4, top + 1.25, 0.4); for (let i = 0; i < 3; i++) sph(0.2, M(0x7c4a21, 0.9), x0 - ww / 3 + i * 0.5, top + 2.3, 0.3, 1, 1.2, 1); }
      if (theme === 'polleria') for (let i = 0; i < 3; i++) cyl(0.04, 1.4, dark, x0 - 0.8 + i * 0.8, top + 1.6, 0.18);
      break;
    }
    case 'cine': {
      for (let i = 0; i < 3; i++) {
        const sx = x0 - ww / 2 + 1.0 + i * ((ww - 2) / 2);
        box(0.95, 1.4, 0.05, dark, sx, top + 1.5, 0.12);
        box(0.8, 1.25, 0.02, M(PALETTE[(i + variant + 3) % PALETTE.length], 0.5), sx, top + 1.5, 0.15);
        box(0.5, 0.3, 0.02, white, sx, top + 1.2, 0.17);
      }
      cyl(0.2, 0.45, M(0xdc2626, 0.6), x0, top + 0.35, 0.55);
      sph(0.22, M(0xfde68a, 0.8), x0, top + 0.68, 0.55, 1, 0.6, 1);
      break;
    }
    case 'juguetes': {
      for (let i = 0; i < 7; i++) box(0.4, 0.4, 0.4, M(PALETTE[(i + variant) % PALETTE.length], 0.6), x0 - ww / 2 + 0.7 + (i % 4) * 0.5 + (i > 3 ? 0.25 : 0), top + 0.26 + (i > 3 ? 0.4 : 0), 0.4);
      sph(0.35, M(0x8b5a2b, 0.9), x0 + ww / 4, top + 0.5, 0.5);
      sph(0.22, M(0x8b5a2b, 0.9), x0 + ww / 4, top + 1.0, 0.5);
      sph(0.09, M(0x8b5a2b, 0.9), x0 + ww / 4 - 0.15, top + 1.2, 0.5);
      sph(0.09, M(0x8b5a2b, 0.9), x0 + ww / 4 + 0.15, top + 1.2, 0.5);
      shelf(top + 1.7, ww - 0.5);
      for (let i = 0; i < 5; i++) sph(0.17, M(PALETTE[(i + 2) % PALETTE.length], 0.5), x0 - ww / 2 + 0.8 + i * ((ww - 1.6) / 4), top + 1.9, 0.3);
      break;
    }
    case 'farmacia': case 'libros': {
      for (const y of [top + 0.5, top + 1.25, top + 2.0]) {
        shelf(y, ww - 0.5);
        const n = Math.floor((ww - 1) / 0.28);
        for (let i = 0; i < n; i++) {
          const sx = x0 - (ww - 1) / 2 + i * 0.28;
          if (theme === 'libros') box(0.14, 0.3 + (i % 3) * 0.05, 0.22, M(PALETTE[(i + Math.floor(y * 4)) % PALETTE.length], 0.7), sx, y + 0.18, 0.3);
          else cyl(0.07, 0.26, M(i % 2 ? 0xf8fafc : 0x16a34a, 0.5), sx, y + 0.16, 0.3, 10);
        }
      }
      if (theme === 'farmacia') { box(0.9, 0.28, 0.04, glow(0x22c55e), x0, top + 2.6, 0.12); box(0.28, 0.9, 0.04, glow(0x22c55e), x0, top + 2.6, 0.12); }
      break;
    }
    case 'joyeria': {
      for (let i = 0; i < 3; i++) {
        const sx = x0 - ww / 2 + 1.0 + i * ((ww - 2) / 2);
        box(0.8, 1.0, 0.6, M(0x111827, 0.4, 0.4), sx, top + 0.55, 0.5);
        box(0.84, 0.04, 0.64, glass, sx, top + 1.07, 0.5);
        sph(0.1, gold, sx - 0.15, top + 1.17, 0.5);
        sph(0.07, M(0x38bdf8, 0.1, 0.5), sx + 0.12, top + 1.14, 0.5);
        cyl(0.1, 0.4, M(0x111827, 0.5), sx, top + 1.5, 0.5);
        sph(0.12, gold, sx, top + 1.77, 0.5, 1, 0.5, 1);
      }
      break;
    }
    case 'deportes': {
      for (let i = 0; i < 5; i++) sph(0.2, M(PALETTE[(i + variant + 1) % PALETTE.length], 0.5), x0 - ww / 2 + 0.8 + i * ((ww - 1.6) / 4), top + 0.3, 0.5);
      for (let i = 0; i < 4; i++) box(0.5, 0.6, 0.05, M(PALETTE[(i + variant) % PALETTE.length], 0.7), x0 - ww / 2 + 1.0 + i * ((ww - 2) / 3), top + 1.6, 0.14);
      break;
    }
    case 'barberia': {
      for (let i = 0; i < 2; i++) {
        const sx = x0 - ww / 4 + i * (ww / 2);
        box(0.62, 0.12, 0.62, M(0xb91c1c, 0.4), sx, top + 0.55, 0.5);
        box(0.62, 0.7, 0.1, M(0xb91c1c, 0.4), sx, top + 0.95, 0.25);
        cyl(0.06, 0.45, dark, sx, top + 0.3, 0.5);
        box(0.8, 1.1, 0.03, glow(0xdbeafe), sx, top + 1.7, 0.11); // espejo
        box(0.9, 1.2, 0.04, gold, sx, top + 1.7, 0.1);
      }
      for (let i = 0; i < 4; i++) cyl(0.04, 0.22, M(PALETTE[(i + 3) % PALETTE.length], 0.4), x0 - 0.6 + i * 0.4, top + 0.12 + 0.01, 0.8, 8);
      break;
    }
    case 'tatuajes': {
      for (let i = 0; i < 6; i++) box(0.5, 0.5, 0.03, M([0x7e22ce, 0xdb2777, 0x0891b2, 0xca8a04][(i + variant) % 4], 0.6), x0 - ww / 2 + 0.7 + (i % 3) * 0.62 + Math.floor(i / 3) * 0, top + 1.0 + Math.floor(i / 3) * 0.62, 0.12);
      box(0.9, 0.18, 0.04, glow(0xc026d3), x0 + ww / 4, top + 2.25, 0.12);
      box(0.9, 0.5, 0.5, M(0x1f1f27, 0.5), x0 + ww / 4 + 0.1, top + 0.4, 0.5);
      for (let i = 0; i < 3; i++) cyl(0.025, 0.5, M(PALETTE[(i + 4) % PALETTE.length], 0.4), x0 - ww / 2 + 0.6 + i * 0.12, top + 0.36, 0.7, 8);
      break;
    }
    case 'gimnasio': {
      cyl(0.03, 1.4, dark, x0 - ww / 3, top + 0.8, 0.3);
      for (let i = 0; i < 4; i++) {
        const dy = top + 0.35 + (i % 2) * 0.5;
        const dx = x0 - ww / 2 + 0.8 + Math.floor(i / 2) * 0.9;
        const bar = box(0.7, 0.04, 0.04, dark, dx, dy, 0.4);
        bar.rotation.z = 0;
        cyl(0.13, 0.08, M(0x111827, 0.5, 0.5), dx - 0.3, dy, 0.4, 14).rotation.z = Math.PI / 2;
        cyl(0.13, 0.08, M(0x111827, 0.5, 0.5), dx + 0.3, dy, 0.4, 14).rotation.z = Math.PI / 2;
      }
      box(1.0, 0.18, 0.4, M(0xb91c1c, 0.6), x0 + ww / 4, top + 0.45, 0.5);
      for (let i = 0; i < 3; i++) sph(0.16, M(0x1f2937, 0.4, 0.5), x0 + ww / 4 - 0.4 + i * 0.4, top + 0.18, 0.8);
      box(ww - 0.6, 0.5, 0.03, M(0xb91c1c, 0.5), x0, top + 2.35, 0.1);
      break;
    }
  }
}

export interface FrontSpec {
  /** Ancho disponible de la fachada (m). */
  len: number;
  theme: ShopTheme;
  accent: string; // color de marca '#rrggbb'
  variant: number;
}

/**
 * Construye la decoración en `parent` con origen en el centro de la fachada y z+ hacia el pasillo.
 * Devuelve las cajas protuberantes (en coordenadas locales) para registrar colisión.
 */
export function buildShopFront(parent: THREE.Group, spec: FrontSpec): Array<{ x: number; z: number; w: number; d: number }> {
  const g = new THREE.Group();
  parent.add(g);
  const c = makeCtx(g);
  const { box, cyl } = c;
  const accentNum = new THREE.Color(spec.accent).getHex();
  const accentMat = M(accentNum, 0.6);
  const half = spec.len / 2;
  const W = Math.min(spec.len - 1.2, 15);

  // Pilastras laterales y zócalo
  for (const s of [-1, 1]) box(0.5, 6.2, 0.4, M(0xdad4c6, 0.8), s * (W / 2 + 0.25), 3.1, 0.2);
  box(W + 1, 0.35, 0.3, M(0x4b4338, 0.7), 0, 0.18, 0.15);

  // Letrero: marco oscuro + luces superiores
  box(Math.min(W, 14.4) + 0.4, 1.9, 0.18, dark, 0, 5.1, 0.09);
  for (let i = 0; i < 5; i++) {
    const lx = -Math.min(W, 14.4) / 2 + 0.6 + i * ((Math.min(W, 14.4) - 1.2) / 4);
    cyl(0.07, 0.18, glow(0xfff2c0), lx, 6.2, 0.35, 8);
    box(0.05, 0.05, 0.4, dark, lx, 6.12, 0.2);
  }

  // Toldo rayado
  let tex = awningCache.get(spec.accent);
  if (!tex) { tex = stripedAwning(spec.accent); awningCache.set(spec.accent, tex); }
  const awn = new THREE.Mesh(G('awning', () => new THREE.BoxGeometry(1, 0.1, 1.5)), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  awn.scale.set(W - 0.6, 1, 1);
  awn.position.set(0, 3.75, 0.85);
  awn.rotation.x = 0.22;
  g.add(awn);
  box(W - 0.6, 0.14, 0.08, accentMat, 0, 3.52, 1.57);
  box(W - 0.5, 0.06, 0.1, glow(new THREE.Color(spec.accent).lerp(new THREE.Color(0xffffff), 0.45).getHex()), 0, 3.95, 0.2); // neón bajo el letrero

  // Puerta central de vidrio con manijas y felpudo
  const doorW = 2.4;
  box(doorW + 0.3, 3.1, 0.22, dark, 0, 1.55, 0.11);
  box(doorW, 2.9, 0.06, M(0x7ec8d9, 0.1, 0.2, { transparent: true, opacity: 0.45, side: THREE.DoubleSide }), 0, 1.5, 0.2);
  box(0.06, 2.9, 0.08, dark, 0, 1.5, 0.22);
  for (const s of [-1, 1]) cyl(0.03, 0.9, M(0xcbd5e1, 0.3, 0.9), s * 0.22, 1.35, 0.3, 8);
  box(doorW + 0.6, 0.55, 0.14, accentMat, 0, 3.4, 0.16);
  box(doorW, 0.03, 1.3, M(0x7f1d1d, 0.95), 0, 0.03, 1.0);

  // Vitrinas a cada lado de la puerta (protuberantes, con colisión)
  const protrude: Array<{ x: number; z: number; w: number; d: number }> = [];
  const winOuter = W / 2 - 0.2;
  const winInner = doorW / 2 + 0.55;
  const ww = winOuter - winInner;
  for (const s of [-1, 1]) {
    const cx = s * (winInner + ww / 2);
    box(ww, 3.0, 0.06, M(new THREE.Color(spec.accent).lerp(new THREE.Color(0xf6efe0), 0.72).getHex(), 0.85), cx, 1.9, 0.07); // fondo de vitrina
    box(ww + 0.2, 0.2, 1.0, dark, cx, 0.4, 0.5); // base
    box(ww + 0.2, 0.2, 1.0, dark, cx, 3.45, 0.5); // dintel
    for (const e of [-1, 1]) box(0.12, 3.1, 1.0, dark, cx + e * (ww / 2 + 0.04), 1.9, 0.5); // jambas
    box(ww, 2.9, 0.04, glass, cx, 1.9, 1.0); // vidrio
    box(ww, 0.06, 0.04, M(0xe5e7eb, 0.3, 0.8), cx, 1.9, 1.02);
    fillWindow(c, spec.theme, cx, ww, accentNum, spec.variant + (s > 0 ? 1 : 0));
    // focos dirigidos
    for (let i = 0; i < 3; i++) cyl(0.07, 0.12, glow(0xfff6d8), cx - ww / 3 + i * (ww / 3), 3.32, 0.55, 8);
    protrude.push({ x: cx, z: 0.5, w: ww + 0.4, d: 1.0 });
  }
  void half;
  return protrude;
}
