import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Kit de vegetación realista: troncos con corteza y ramas, copas hechas de cientos de hojas
 * (tarjetas con recorte alfa y normales volumétricas) y palmeras con frondas arqueadas.
 * Sustituye a los árboles de "bola sobre palo".
 */

let seed = 77123;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const range = (a: number, b: number) => a + rnd() * (b - a);

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  return t;
}

/** Racimo de hojas en escala de grises (se tiñe con el color de instancia). */
function leafClusterTexture(): THREE.CanvasTexture {
  return canvasTex(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 150; i++) {
      const x = 20 + rnd() * 216, y = 20 + rnd() * 216;
      // más hojas hacia el centro del racimo para que el borde sea irregular
      const d = Math.hypot(x - 128, y - 128) / 110;
      if (rnd() < d * d * 0.9) continue;
      const len = 18 + rnd() * 20, wid = 7 + rnd() * 6;
      const v = 105 + Math.floor(rnd() * 120);
      c.save();
      c.translate(x, y);
      c.rotate(rnd() * Math.PI * 2);
      c.fillStyle = `rgb(${v},${v + 6},${v - 8})`;
      c.beginPath();
      c.ellipse(0, 0, len / 2, wid / 2, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = `rgba(${v * 0.55},${v * 0.6},${v * 0.5},0.9)`;
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(-len / 2, 0); c.lineTo(len / 2, 0); c.stroke();
      c.restore();
    }
  });
}

function frondTexture(): THREE.CanvasTexture {
  return canvasTex(256, 128, (c) => {
    c.clearRect(0, 0, 256, 128);
    // hojuelas rellenas y gruesas (las líneas finas desaparecen con el recorte alfa)
    for (let i = 0; i < 24; i++) {
      const x = 6 + i * 10;
      const L = 56 * Math.sin((x / 256) * Math.PI * 0.95 + 0.12) + 8;
      for (const sg of [-1, 1]) {
        const v = 120 + Math.floor(rnd() * 120);
        c.fillStyle = `rgb(${v},${v + 8},${v - 15})`;
        c.beginPath();
        c.moveTo(x - 4, 64);
        c.quadraticCurveTo(x + 8, 64 + sg * L * 0.7, x + 30, 64 + sg * L);
        c.quadraticCurveTo(x + 16, 64 + sg * L * 0.4, x + 5, 64);
        c.closePath();
        c.fill();
      }
    }
    c.fillStyle = 'rgb(215,218,195)';
    c.fillRect(0, 61, 256, 6);
  });
}

function barkTexture(rings = false): THREE.CanvasTexture {
  return canvasTex(128, 256, (c) => {
    c.fillStyle = rings ? '#8a7a62' : '#5f4a38';
    c.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 260; i++) {
      const x = rnd() * 128, y = rnd() * 256;
      const g = 40 + Math.floor(rnd() * 70);
      c.fillStyle = `rgba(${g},${g * 0.85},${g * 0.7},${0.25 + rnd() * 0.35})`;
      if (rings) c.fillRect(0, y, 128, 1 + rnd() * 2);
      else c.fillRect(x, y, 1 + rnd() * 3, 14 + rnd() * 50);
    }
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(190,175,150,${0.12 + rnd() * 0.15})`;
      c.fillRect(rnd() * 128, rnd() * 256, 1 + rnd() * 2, 8 + rnd() * 24);
    }
  }, true);
}

/** Cilindro cónico entre dos puntos (para ramas). */
function tube(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, seg = 6): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  const m = a.clone().add(b).multiplyScalar(0.5);
  g.translate(m.x, m.y, m.z);
  return g;
}

/** Copa: tarjetas de hojas (anverso y reverso) con normales hacia afuera y sombreado interior. */
function canopyGeometry(count: number, rx: number, ry: number, rz: number, card: number, cy = 0, flatBottom = false): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const c = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    // punto dentro del elipsoide, sesgado a la superficie
    const dir = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
    if (dir.lengthSq() < 0.01) dir.set(0, 1, 0);
    dir.normalize();
    const rr = 0.35 + 0.65 * Math.cbrt(rnd());
    if (flatBottom && dir.y < -0.2) dir.y = -0.2 + (dir.y + 0.2) * 0.35;
    c.set(dir.x * rx * rr, dir.y * ry * rr + cy, dir.z * rz * rr);
    // normal volumétrica: hacia afuera del centro de la copa, algo hacia arriba
    n.set(c.x / rx, (c.y - cy) / ry + 0.25, c.z / rz).normalize();
    // plano de la tarjeta: mezcla entre horizontal y orientación aleatoria
    const yaw = rnd() * Math.PI * 2, tilt = range(-0.9, 0.9);
    u.set(Math.cos(yaw), 0, Math.sin(yaw));
    v.set(-Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt) + 0.0001, Math.cos(yaw) * Math.cos(tilt)).normalize();
    const s = card * range(0.75, 1.25);
    const shade = THREE.MathUtils.clamp(0.5 + 0.5 * (rr * 0.9 + (dir.y * 0.5 + 0.5) * 0.35), 0.45, 1.05);
    for (const side of [0, 1]) {
      const base = pos.length / 3;
      const corners: Array<[number, number, number, number]> = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
      for (const [a, b, tu, tv] of corners) {
        pos.push(c.x + u.x * a * s + v.x * b * s, c.y + u.y * a * s + v.y * b * s, c.z + u.z * a * s + v.z * b * s);
        nor.push(n.x, n.y, n.z);
        uv.push(tu, tv);
        col.push(shade, shade, shade);
      }
      if (side === 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Tronco de altura 1 con base ensanchada y ramas que suben hacia la copa. */
function broadleafTrunk(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(0.1, 0.17, 1, 9, 3, true);
  main.translate(0, 0.5, 0);
  // curva leve y base con raíces
  const p = main.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const flare = 1 + Math.max(0, 0.22 - y) * 3.2;
    p.setX(i, p.getX(i) * flare + Math.sin(y * 3) * 0.015);
    p.setZ(i, p.getZ(i) * flare);
  }
  parts.push(main);
  const nb = 4 + Math.floor(rnd() * 2);
  for (let i = 0; i < nb; i++) {
    const a = (i / nb) * Math.PI * 2 + rnd() * 0.6;
    const y0 = range(0.62, 0.86);
    parts.push(tube(
      new THREE.Vector3(0, y0, 0),
      new THREE.Vector3(Math.cos(a) * range(0.35, 0.55), y0 + range(0.3, 0.5), Math.sin(a) * range(0.35, 0.55)),
      0.06, 0.02,
    ));
  }
  return mergeGeometries(parts, false)!;
}

/** Fronda arqueada (tarjeta curva) para palmeras. */
function frondsGeometry(count: number, length: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const SEG = 6;
  for (let f = 0; f < count; f++) {
    const yaw = (f / count) * Math.PI * 2 + rnd() * 0.3;
    const rise = range(0.15, 0.7);
    const L = length * range(0.85, 1.15);
    const dx = Math.cos(yaw), dz = Math.sin(yaw);
    const sx = -dz, sz = dx;
    for (const side of [0, 1]) {
      const base = pos.length / 3;
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG;
        const out = t * L;
        const h = Math.sin(t * Math.PI * 0.8) * L * rise * 0.55 - t * t * L * 0.5 + 0.0;
        const half = L * 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.08));
        for (const e of [-1, 1]) {
          pos.push(dx * out + sx * half * e, h, dz * out + sz * half * e);
          nor.push(0, 1, 0);
          uv.push(t, e < 0 ? 0 : 1);
          col.push(1 - t * 0.2, 1 - t * 0.2, 1 - t * 0.2);
        }
        if (s < SEG) {
          const a = base + s * 2;
          if (side === 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

export interface TreeKit {
  barkMat: THREE.MeshStandardMaterial;
  palmBarkMat: THREE.MeshStandardMaterial;
  leafMat: THREE.MeshStandardMaterial;
  frondMat: THREE.MeshStandardMaterial;
  /** Tronco con ramas, altura 1 (escalar Y con la altura, XZ con el grosor). */
  trunk: THREE.BufferGeometry;
  /** Copa de radio 1 (variantes para no repetir silueta). */
  crowns: THREE.BufferGeometry[];
  /** Copa estrecha tipo ciprés, radio 0.5 y altura 1 centrada en y=0. */
  cypress: THREE.BufferGeometry;
  /** Arbusto de radio 1. */
  shrub: THREE.BufferGeometry;
  /** Tronco de palmera de altura 1. */
  palmTrunk: THREE.BufferGeometry;
  /** Palmera: corona de frondas con el origen en la cima. */
  fronds: THREE.BufferGeometry;
}

let kit: TreeKit | null = null;

export function getTreeKit(): TreeKit {
  if (kit) return kit;
  seed = 77123;
  const bark = barkTexture(false);
  bark.repeat.set(1, 1.5);
  const palmBark = barkTexture(true);
  palmBark.repeat.set(1, 6);
  const leafMap = leafClusterTexture();
  const frondMap = frondTexture();

  const palmTrunk = new THREE.CylinderGeometry(0.17, 0.26, 1, 10, 6, true);
  palmTrunk.translate(0, 0.5, 0);
  const pp = palmTrunk.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const y = pp.getY(i);
    pp.setX(i, pp.getX(i) + Math.sin(y * 2.2) * 0.05);
  }

  kit = {
    barkMat: new THREE.MeshStandardMaterial({ map: bark, roughness: 0.96, side: THREE.DoubleSide }),
    palmBarkMat: new THREE.MeshStandardMaterial({ map: palmBark, roughness: 0.92 }),
    leafMat: new THREE.MeshStandardMaterial({ map: leafMap, alphaTest: 0.5, roughness: 0.82, vertexColors: true }),
    frondMat: new THREE.MeshStandardMaterial({ map: frondMap, alphaTest: 0.35, roughness: 0.8, vertexColors: true, side: THREE.DoubleSide }),
    trunk: broadleafTrunk(),
    crowns: [
      canopyGeometry(70, 1, 0.82, 1, 0.55, 0, true),
      canopyGeometry(70, 1, 0.78, 1, 0.55, 0, true),
      canopyGeometry(66, 1.05, 0.7, 0.95, 0.56, 0, true),
    ],
    cypress: canopyGeometry(54, 0.5, 0.5, 0.5, 0.3, 0).scale(1, 1, 1),
    shrub: canopyGeometry(26, 1, 0.8, 1, 0.55, 0, true),
    palmTrunk,
    fronds: frondsGeometry(13, 2.4),
  };
  // el ciprés se estira en Y: elipsoide alto
  const cy = kit.cypress.attributes.position;
  for (let i = 0; i < cy.count; i++) cy.setY(i, cy.getY(i) * 2);
  return kit;
}

/** Árbol suelto (parques, jardines): devuelve un grupo listo para añadir a la escena. */
export function createTreeMesh(opts: { scale?: number; tint?: number; palm?: boolean; seed?: number } = {}): THREE.Group {
  const k = getTreeKit();
  const g = new THREE.Group();
  const s = opts.scale ?? 1;
  const rot = rnd() * Math.PI * 2;
  if (opts.palm) {
    const h = range(6, 9.5) * s;
    const t = new THREE.Mesh(k.palmTrunk, k.palmBarkMat);
    t.scale.set(s, h, s); t.castShadow = true; g.add(t);
    const f = new THREE.Mesh(k.fronds, k.frondMat);
    f.position.y = h; f.rotation.y = rot; f.scale.setScalar(s * range(0.9, 1.15)); f.castShadow = true;
    f.material = k.frondMat.clone(); (f.material as THREE.MeshStandardMaterial).color.set(opts.tint ?? 0x5c9b45);
    g.add(f);
    return g;
  }
  const th = range(2.4, 3.2) * s, r = range(2.1, 2.9) * s;
  const t = new THREE.Mesh(k.trunk, k.barkMat);
  t.scale.set(s, th, s); t.rotation.y = rot; t.castShadow = true; g.add(t);
  const c = new THREE.Mesh(k.crowns[Math.floor(rnd() * k.crowns.length)], k.leafMat.clone());
  (c.material as THREE.MeshStandardMaterial).color.set(opts.tint ?? 0x4f9a48);
  c.position.y = th + r * 0.5; c.scale.set(r, r, r); c.rotation.y = rnd() * 6; c.castShadow = true;
  g.add(c);
  return g;
}
