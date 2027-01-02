import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Partes del cuerpo esculpidas proceduralmente (cabeza con rostro, manos, dedos, zapatillas).
 * Todas son geometrías compartidas/cacheadas: los rigs siguen usando los mismos pivotes.
 */

const sstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const gauss = (dx: number, sx: number, dy: number, sy: number) => Math.exp(-((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)));

export interface HeadSpec {
  /** Semiejes del cráneo (m). */
  rx: number; ry: number; rz: number;
  /** Alturas relativas al centro de la cabeza. */
  eyeY: number; eyeSpacing: number; noseY: number; mouthY: number;
}

const headCache = new Map<string, THREE.BufferGeometry>();

/** Cabeza con frente, cejas, cuencas, nariz (puente, punta, alas), pómulos, labios, mentón y mandíbula. */
export function createHeadGeometry(spec: HeadSpec): THREE.BufferGeometry {
  const key = JSON.stringify(spec);
  const hit = headCache.get(key);
  if (hit) return hit;
  const { rx, ry, rz, eyeY, eyeSpacing, noseY, mouthY } = spec;
  const geo = new THREE.SphereGeometry(1, 96, 64);
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const dx = v.x, dy = v.y, dz = v.z;
    // Cráneo: ancho en la parte alta, mandíbula más estrecha y cuadrada, nuca ligeramente prominente.
    const low = sstep(0.05, -0.95, dy);
    let x = dx * rx * (1 - 0.2 * low - 0.06 * sstep(0.7, 1, dy));
    let y = dy * ry;
    let z = dz * rz * (dz < 0 ? 1.03 : 1 - 0.07 * low);
    // Mentón y mandíbula: un poco más largos y hacia adelante.
    const jaw = sstep(-0.35, -0.95, dy) * sstep(-0.2, 0.5, dz);
    y -= 0.012 * jaw;
    z += 0.012 * jaw;
    // Rasgos: sólo en la mitad frontal (mask suave).
    const front = sstep(0.18, 0.55, dz);
    if (front > 0) {
      const ax = Math.abs(x);
      let d = 0;
      // Frente + arco superciliar.
      d += 0.0075 * gauss(ax, 0.06, y - (eyeY + 0.031), 0.011);
      d += 0.004 * gauss(ax, 0.05, y - (eyeY + 0.07), 0.03);
      // Cuencas de los ojos (hundidas) y párpados.
      d -= 0.0045 * gauss(ax - eyeSpacing, 0.022, y - eyeY, 0.016);
      // Puente nasal, punta y alas.
      const bridgeT = sstep(eyeY + 0.01, noseY, y);
      d += (0.008 + 0.016 * bridgeT) * gauss(ax, 0.009 + 0.004 * bridgeT, 0, 1) * sstep(noseY - 0.012, eyeY + 0.0, y) * sstep(eyeY - 0.03, eyeY + 0.02, y + 0.02);
      d += 0.03 * gauss(ax, 0.015, y - (noseY - 0.003), 0.013);
      d += 0.011 * gauss(ax - 0.017, 0.01, y - (noseY - 0.008), 0.009);
      // Surcos nasolabiales y fosas.
      d -= 0.003 * gauss(ax - 0.028, 0.008, y - (noseY - 0.014), 0.016);
      d -= 0.004 * gauss(ax - 0.009, 0.005, y - (noseY - 0.012), 0.004);
      // Pómulos y mejillas.
      d += 0.0065 * gauss(ax - 0.07, 0.03, y - (eyeY - 0.03), 0.02);
      d -= 0.004 * gauss(ax - 0.07, 0.03, y - (mouthY + 0.01), 0.025);
      // Labios.
      d += 0.0045 * gauss(ax, 0.022, y - (mouthY + 0.0075), 0.0055);
      d += 0.0058 * gauss(ax, 0.02, y - (mouthY - 0.0085), 0.0065);
      d -= 0.0022 * gauss(ax, 0.026, y - mouthY, 0.0018);
      // Depresión bajo el labio y mentón.
      d -= 0.003 * gauss(ax, 0.02, y - (mouthY - 0.024), 0.007);
      d += 0.011 * gauss(ax, 0.022, y - (mouthY - 0.046), 0.017);
      z += d * front;
      // Los pómulos y el arco superciliar también ensanchan un poco.
      x += Math.sign(x) * 0.0015 * gauss(ax - 0.07, 0.03, y - (eyeY - 0.03), 0.02) * front;
    }
    // Sienes y zona de la oreja: ligeramente planas.
    const side = sstep(0.75, 0.98, Math.abs(dx));
    x -= Math.sign(dx) * 0.004 * side * gauss(y, 0.05, 0, 1);
    pos.setXYZ(i, x, y, z);
  }
  const merged = mergeVertices(geo, 1e-5);
  merged.computeVertexNormals();
  headCache.set(key, merged);
  return merged;
}

/** Sección transversal: superelipse centrada en (0, yc) con semiancho w/2 y semialto h/2. */
export interface LoftSection { z: number; w: number; h: number; yc?: number; xc?: number }

/** Malla cerrada por secciones a lo largo de +z. n: exponente de la superelipse (2 = elipse, >2 más cuadrada). */
export function createLoftGeometry(sections: LoftSection[], ring = 20, n = 2.6): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const pw = 2 / n;
  for (const s of sections) {
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      const c = Math.cos(a), sn = Math.sin(a);
      pos.push(
        (s.xc ?? 0) + Math.sign(c) * Math.pow(Math.abs(c), pw) * s.w * 0.5,
        (s.yc ?? 0) + Math.sign(sn) * Math.pow(Math.abs(sn), pw) * s.h * 0.5,
        s.z,
      );
    }
  }
  for (let r = 0; r < sections.length - 1; r++) {
    for (let k = 0; k < ring; k++) {
      const a = r * ring + k, b = r * ring + (k + 1) % ring, c = (r + 1) * ring + k, e = (r + 1) * ring + (k + 1) % ring;
      idx.push(a, c, b, b, c, e);
    }
  }
  // Tapas (las secciones de los extremos se cierran en un punto).
  const c0 = pos.length / 3;
  const f0 = sections[0], f1 = sections[sections.length - 1];
  pos.push(f0.xc ?? 0, f0.yc ?? 0, f0.z);
  pos.push(f1.xc ?? 0, f1.yc ?? 0, f1.z);
  const last = (sections.length - 1) * ring;
  for (let k = 0; k < ring; k++) {
    idx.push(c0, k, (k + 1) % ring);
    idx.push(c0 + 1, last + (k + 1) % ring, last + k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Extremo redondeado: secciones que se cierran como un cuarto de elipse. */
function roundedEnd(base: LoftSection, len: number, steps: number, dir: 1 | -1, yShift = 0): LoftSection[] {
  const out: LoftSection[] = [];
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const k = Math.sqrt(Math.max(0.0001, 1 - t * t));
    out.push({ z: base.z + dir * len * t, w: base.w * k, h: base.h * k, yc: (base.yc ?? 0) + yShift * t * t, xc: base.xc });
  }
  return out;
}

const shoeCache = new Map<string, THREE.BufferGeometry>();
/** Talón/mediopié de zapatilla: más alto atrás (caña), cuña, suela marcada por forma. Origen en el centro de la caja original. */
export function createShoeHeelGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = `h${w},${h},${d}`;
  const hit = shoeCache.get(key);
  if (hit) return hit;
  const z0 = -d / 2, z1 = d / 2;
  const s: LoftSection[] = [];
  // Parte trasera redondeada.
  const back: LoftSection = { z: z0 + d * 0.16, w: w * 0.84, h: h * 0.98, yc: h * 0.02 };
  const tail = roundedEnd(back, d * 0.16, 5, -1);
  for (let i = tail.length - 1; i >= 0; i--) s.push(tail[i]);
  s.push(back);
  s.push({ z: z0 + d * 0.45, w: w * 0.9, h: h * 0.96, yc: h * 0.0 });
  s.push({ z: z0 + d * 0.78, w: w * 0.98, h: h * 0.82, yc: -h * 0.05 });
  s.push({ z: z1, w: w * 1.0, h: h * 0.74, yc: -h * 0.09 });
  const geo = createLoftGeometry(s, 22, 3.2);
  shoeCache.set(key, geo);
  return geo;
}
/** Antepié: puntera redondeada que se afina hacia delante. Origen en el centro de la caja original. */
export function createShoeToeGeometry(w: number, h: number, d: number, style: 'sneaker' | 'pointed' = 'sneaker'): THREE.BufferGeometry {
  const key = `t${w},${h},${d},${style}`;
  const hit = shoeCache.get(key);
  if (hit) return hit;
  const z0 = -d / 2;
  const s: LoftSection[] = [];
  s.push({ z: z0, w: w * 1.0, h: h * 0.92, yc: 0 });
  s.push({ z: z0 + d * 0.3, w: w * 0.98, h: h * 0.84, yc: -h * 0.02 });
  const pt = style === 'pointed';
  const base: LoftSection = { z: z0 + d * 0.62, w: w * (pt ? 0.8 : 0.94), h: h * 0.7, yc: -h * 0.06 };
  s.push(base);
  s.push(...roundedEnd(base, d * (pt ? 0.58 : 0.38), 7, 1, -h * 0.08));
  const geo = createLoftGeometry(s, 22, 3);
  shoeCache.set(key, geo);
  return geo;
}

const handCache = new Map<string, THREE.BufferGeometry>();
/** Palma: del puño (arriba, y=+L/2) a los nudillos (abajo); más ancha en los nudillos y más fina en la muñeca. Centrada en el origen. */
export function createPalmGeometry(w: number, l: number, t: number): THREE.BufferGeometry {
  const key = `p${w},${l},${t}`;
  const hit = handCache.get(key);
  if (hit) return hit;
  const s: LoftSection[] = [
    { z: -l / 2, w: w * 0.62, h: t * 0.78 },
    { z: -l * 0.38, w: w * 0.78, h: t * 0.92 },
    { z: -l * 0.1, w: w * 0.95, h: t },
    { z: l * 0.25, w: w * 1.02, h: t * 0.94 },
    { z: l * 0.46, w: w * 1.0, h: t * 0.74 },
    { z: l / 2, w: w * 0.92, h: t * 0.5 },
  ];
  const geo = createLoftGeometry(s, 16, 2.8);
  // eje +z -> -y (muñeca arriba)
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  handCache.set(key, geo);
  return geo;
}

/** Dedo con taper y articulaciones sutiles. Centrado en el origen, a lo largo de y. */
export function createFingerGeometry(len: number, r: number): THREE.BufferGeometry {
  const key = `f${len},${r}`;
  const hit = handCache.get(key);
  if (hit) return hit;
  const pts: THREE.Vector2[] = [];
  const total = len + 2 * r;
  const prof = (t: number) => r * (1.05 - 0.28 * t + 0.07 * Math.sin(t * Math.PI * 4));
  pts.push(new THREE.Vector2(0.0001, -total / 2));
  for (let k = 1; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; pts.push(new THREE.Vector2(prof(1) * Math.sin(a) * 0.95 + 0.0001, -total / 2 + prof(1) * (1 - Math.cos(a)))); }
  const steps = 8;
  for (let i = 0; i <= steps; i++) { const t = 1 - i / steps; pts.push(new THREE.Vector2(prof(t), -total / 2 + r + (i / steps) * (len))); }
  for (let k = 1; k <= 4; k++) { const a = (k / 4) * Math.PI / 2; pts.push(new THREE.Vector2(prof(0) * Math.cos(a), total / 2 - r + prof(0) * Math.sin(a))); }
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.computeVertexNormals();
  handCache.set(key, geo);
  return geo;
}

// ---------- Carrocería de autos ----------
const carCache = new Map<string, THREE.BufferGeometry>();
/**
 * Casco de auto suavizado: cofre que cae hacia la trompa, guardabarros, pisos redondeados y cola corta.
 * Centrado en el origen (y ±h/2, z ±l/2) para ser intercambiable con la extrusión anterior.
 */
export function createCarShellGeometry(w: number, h: number, l: number, sporty = false): THREE.BufferGeometry {
  const key = `s${w},${h},${l},${sporty}`;
  const hit = carCache.get(key);
  if (hit) return hit;
  // [t (-0.5 cola .. +0.5 trompa), ancho relativo, base, techo]  (base/techo en fracción de h)
  const prof: Array<[number, number, number, number]> = sporty ? [
    [-0.5, 0.70, -0.24, 0.12], [-0.485, 0.80, -0.30, 0.22], [-0.45, 0.93, -0.40, 0.34], [-0.38, 0.99, -0.47, 0.40],
    [-0.25, 1.0, -0.5, 0.46], [-0.05, 1.0, -0.5, 0.5], [0.12, 1.0, -0.5, 0.48], [0.26, 1.0, -0.5, 0.36],
    [0.38, 0.99, -0.5, 0.2], [0.46, 0.94, -0.46, 0.08], [0.5, 0.82, -0.36, -0.04],
  ] : [
    [-0.5, 0.74, -0.26, 0.16], [-0.485, 0.84, -0.32, 0.28], [-0.45, 0.95, -0.42, 0.4], [-0.38, 1.0, -0.48, 0.44],
    [-0.25, 1.0, -0.5, 0.48], [-0.05, 1.0, -0.5, 0.5], [0.12, 1.0, -0.5, 0.48], [0.26, 1.0, -0.5, 0.42],
    [0.37, 0.995, -0.5, 0.3], [0.45, 0.95, -0.46, 0.2], [0.5, 0.84, -0.34, 0.08],
  ];
  const sections: LoftSection[] = prof.map(([t, wf, b, tp]) => ({ z: t * l, w: w * wf, h: (tp - b) * h, yc: ((tp + b) / 2) * h }));
  const geo = createLoftGeometry(sections, 36, 3.4);
  carCache.set(key, geo);
  return geo;
}

/** Cabina acristalada (parabrisas inclinado, luneta, techo suave). Origen: centro de la base de la cabina a media altura. */
export function createCarGreenhouseGeometry(w: number, ch: number, l: number): THREE.BufferGeometry {
  const key = `g${w},${ch},${l}`;
  const hit = carCache.get(key);
  if (hit) return hit;
  const prof: Array<[number, number, number]> = [
    // [t, ancho rel, techo (fracción de ch desde -0.5 base)]
    [-0.5, 0.74, -0.40], [-0.46, 0.88, -0.2], [-0.38, 0.96, 0.18], [-0.26, 0.99, 0.46], [-0.1, 1.0, 0.5],
    [0.1, 1.0, 0.5], [0.24, 0.99, 0.4], [0.36, 0.96, 0.12], [0.46, 0.9, -0.22], [0.5, 0.82, -0.4],
  ];
  const sections: LoftSection[] = prof.map(([t, wf, tp]) => ({ z: t * l, w: w * wf, h: (tp + 0.5) * ch, yc: ((tp - 0.5) / 2) * ch }));
  const geo = createLoftGeometry(sections, 28, 2.9);
  carCache.set(key, geo);
  return geo;
}

/** Neumático con hombros redondeados, eje a lo largo de x. */
export function createTireGeometry(radius: number, width: number): THREE.BufferGeometry {
  const key = `t${radius},${width}`;
  const hit = carCache.get(key);
  if (hit) return hit;
  const hw = width / 2, rin = radius * 0.6;
  const pts = [
    new THREE.Vector2(rin, -hw * 0.92), new THREE.Vector2(radius * 0.86, -hw), new THREE.Vector2(radius * 0.97, -hw * 0.82),
    new THREE.Vector2(radius, -hw * 0.45), new THREE.Vector2(radius, hw * 0.45), new THREE.Vector2(radius * 0.97, hw * 0.82),
    new THREE.Vector2(radius * 0.86, hw), new THREE.Vector2(rin, hw * 0.92),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  carCache.set(key, geo);
  return geo;
}

let plateTextures: THREE.CanvasTexture[] | null = null;
/** Placas peruanas de fantasía (3 letras/números + 3 dígitos). */
export function getPlateTexture(i: number): THREE.CanvasTexture {
  if (!plateTextures) {
    plateTextures = [];
    const L = 'ABCDEFGHJKLMNPRSTUVXYZ';
    for (let k = 0; k < 8; k++) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const g = c.getContext('2d')!;
      g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#b91c1c'; g.fillRect(0, 0, 256, 22);
      g.fillStyle = '#fff'; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.fillText('PERÚ', 128, 17);
      g.strokeStyle = '#222'; g.lineWidth = 6; g.strokeRect(5, 5, 246, 118);
      const txt = `${L[(k * 5 + 3) % L.length]}${(k * 3 + 1) % 10}${L[(k * 7 + 11) % L.length]}-${100 + ((k * 137) % 900)}`;
      g.fillStyle = '#111'; g.font = 'bold 62px monospace'; g.fillText(txt, 128, 98);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      plateTextures.push(t);
    }
  }
  return plateTextures[((i % 8) + 8) % 8];
}

/** Carrocería de furgón/combi: caja redondeada con esquinas suaves y trompa ligeramente inclinada. */
export function createVanShellGeometry(w: number, h: number, l: number): THREE.BufferGeometry {
  const key = `v${w},${h},${l}`;
  const hit = carCache.get(key);
  if (hit) return hit;
  const prof: Array<[number, number, number, number]> = [
    [-0.5, 0.9, -0.44, 0.38], [-0.492, 0.97, -0.49, 0.46], [-0.46, 1.0, -0.5, 0.5], [0.3, 1.0, -0.5, 0.5],
    [0.43, 1.0, -0.5, 0.49], [0.48, 0.985, -0.5, 0.44], [0.497, 0.96, -0.48, 0.36], [0.5, 0.92, -0.44, 0.3],
  ];
  const sections: LoftSection[] = prof.map(([t, wf, b, tp]) => ({ z: t * l, w: w * wf, h: (tp - b) * h, yc: ((tp + b) / 2) * h }));
  const geo = createLoftGeometry(sections, 36, 5.2);
  carCache.set(key, geo);
  return geo;
}

/** Tapa de techo fina que sigue la curva de la cabina (da color de carrocería al techo y deja los vidrios a los lados). */
export function createCarRoofGeometry(w: number, ch: number, l: number): THREE.BufferGeometry {
  const key = `r${w},${ch},${l}`;
  const hit = carCache.get(key);
  if (hit) return hit;
  const prof: Array<[number, number, number]> = [[-0.36, 0.86, 0.3], [-0.26, 0.94, 0.46], [-0.1, 0.97, 0.5], [0.1, 0.97, 0.5], [0.22, 0.95, 0.42], [0.3, 0.92, 0.3]];
  const sections: LoftSection[] = prof.map(([t, wf, tp]) => ({ z: t * l, w: w * wf, h: 0.07, yc: tp * ch - 0.022 }));
  const geo = createLoftGeometry(sections, 24, 3.4);
  carCache.set(key, geo);
  return geo;
}
