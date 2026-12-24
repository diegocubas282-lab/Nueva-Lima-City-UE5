import * as THREE from 'three';

/**
 * Texturas procedurales neutras para personajes (piel, tela, pelo, cuero).
 * Son casi blancas/grises: el color del material las tiñe, así que siguen funcionando con
 * el vestidor y las paletas de NPC. Incluyen mapa normal para dar relieve real (poros, trama).
 */

let seed = 424242;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

function toTex(c: HTMLCanvasElement, rx: number, ry: number, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Convierte un canvas de altura (gris) en un mapa normal con Sobel, con envoltura (tileable). */
function heightToNormal(src: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const w = src.width, h = src.height;
  const sctx = src.getContext('2d')!;
  const d = sctx.getImageData(0, 0, w, h).data;
  const [out, octx] = makeCanvas(w, h);
  const img = octx.createImageData(w, h);
  const H = (x: number, y: number) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
      const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
      let nx = -dx * strength, ny = -dy * strength, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

/** Pinta con envoltura para que el mosaico no deje costuras. */
function wrapped(w: number, h: number, draw: (x: number, y: number) => void, x: number, y: number, r: number) {
  for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
    if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < h + r) draw(x + ox, y + oy);
  }
}

export interface CharacterTextures {
  skinMap: THREE.CanvasTexture; skinNormal: THREE.CanvasTexture;
  fabricMap: THREE.CanvasTexture; fabricNormal: THREE.CanvasTexture;
  denimMap: THREE.CanvasTexture; denimNormal: THREE.CanvasTexture;
  hairMap: THREE.CanvasTexture;
  leatherMap: THREE.CanvasTexture; leatherNormal: THREE.CanvasTexture;
}

let cache: CharacterTextures | null = null;

export function getCharacterTextures(): CharacterTextures {
  if (cache) return cache;
  seed = 424242;

  // ---------- PIEL ----------
  const S = 256;
  const [skinC, sg] = makeCanvas(S, S);
  sg.fillStyle = 'rgb(246,238,234)';
  sg.fillRect(0, 0, S, S);
  // variación de tono suave: zonas más rosadas y más cálidas
  for (let i = 0; i < 46; i++) {
    const x = rnd() * S, y = rnd() * S, r = 26 + rnd() * 50;
    const warm = rnd() < 0.5;
    wrapped(S, S, (px, py) => {
      const g = sg.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, warm ? 'rgba(255,214,196,0.30)' : 'rgba(255,240,235,0.30)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      sg.fillStyle = g; sg.fillRect(px - r, py - r, r * 2, r * 2);
    }, x, y, r);
  }
  // pequeñas pecas / manchitas
  for (let i = 0; i < 260; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.6 + rnd() * 1.4;
    sg.fillStyle = `rgba(150,96,80,${0.08 + rnd() * 0.18})`;
    sg.beginPath(); sg.arc(x, y, r, 0, 6.3); sg.fill();
  }
  // poros
  const [skinH, hg] = makeCanvas(S, S);
  hg.fillStyle = 'rgb(160,160,160)'; hg.fillRect(0, 0, S, S);
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.5 + rnd() * 0.9;
    hg.fillStyle = `rgba(60,60,60,${0.35 + rnd() * 0.4})`;
    hg.beginPath(); hg.arc(x, y, r, 0, 6.3); hg.fill();
    sg.fillStyle = `rgba(170,130,120,${0.10 + rnd() * 0.14})`;
    sg.beginPath(); sg.arc(x, y, r * 0.8, 0, 6.3); sg.fill();
  }
  // micro-arrugas finas
  hg.strokeStyle = 'rgba(100,100,100,0.30)';
  for (let i = 0; i < 90; i++) {
    const x = rnd() * S, y = rnd() * S, a = rnd() * 6.3, l = 6 + rnd() * 14;
    hg.lineWidth = 0.7;
    hg.beginPath(); hg.moveTo(x, y); hg.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); hg.stroke();
  }

  // ---------- TELA (punto/algodón) ----------
  const F = 256;
  const [fabC, fg] = makeCanvas(F, F);
  const [fabH, fh] = makeCanvas(F, F);
  fg.fillStyle = 'rgb(232,232,232)'; fg.fillRect(0, 0, F, F);
  fh.fillStyle = 'rgb(128,128,128)'; fh.fillRect(0, 0, F, F);
  const cell = 4; // trama: 64 hilos por mosaico
  for (let y = 0; y < F; y += cell) {
    for (let x = 0; x < F; x += cell) {
      const over = ((x / cell) + (y / cell)) % 2 === 0;
      const v = (over ? 244 : 214) + Math.floor((rnd() - 0.5) * 22);
      fg.fillStyle = `rgb(${v},${v},${v})`;
      fg.fillRect(x, y, cell - 0.5, cell - 0.5);
      const hv = over ? 200 : 90;
      const grad = fh.createLinearGradient(x, y, over ? x + cell : x, over ? y : y + cell);
      grad.addColorStop(0, `rgb(${hv * 0.55},${hv * 0.55},${hv * 0.55})`);
      grad.addColorStop(0.5, `rgb(${hv},${hv},${hv})`);
      grad.addColorStop(1, `rgb(${hv * 0.55},${hv * 0.55},${hv * 0.55})`);
      fh.fillStyle = grad; fh.fillRect(x, y, cell, cell);
    }
  }
  // arrugas suaves (pliegues largos y difusos)
  for (let i = 0; i < 34; i++) {
    const x = rnd() * F, y = rnd() * F, a = (rnd() - 0.5) * 0.9 + Math.PI / 2, l = 30 + rnd() * 60;
    wrapped(F, F, (px, py) => {
      const g = fg.createLinearGradient(px, py, px + Math.cos(a) * l, py + Math.sin(a) * l);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(0,0,0,${0.05 + rnd() * 0.06})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      fg.strokeStyle = g; fg.lineWidth = 3 + rnd() * 5;
      fg.beginPath(); fg.moveTo(px, py); fg.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); fg.stroke();
    }, x, y, l);
  }

  // ---------- DENIM (sarga diagonal) ----------
  const [denC, dg] = makeCanvas(F, F);
  const [denH, dh] = makeCanvas(F, F);
  dg.fillStyle = 'rgb(226,226,230)'; dg.fillRect(0, 0, F, F);
  dh.fillStyle = 'rgb(120,120,120)'; dh.fillRect(0, 0, F, F);
  for (let y = 0; y < F; y += 2) {
    for (let x = 0; x < F; x += 2) {
      const diag = ((x / 2) + (y / 2)) % 4 < 2;
      const v = (diag ? 238 : 200) + Math.floor((rnd() - 0.5) * 30);
      dg.fillStyle = `rgb(${v - 6},${v - 4},${v})`; dg.fillRect(x, y, 2, 2);
      dh.fillStyle = diag ? 'rgb(190,190,190)' : 'rgb(70,70,70)'; dh.fillRect(x, y, 2, 2);
    }
  }
  // desgaste claro en pliegues
  for (let i = 0; i < 28; i++) {
    const x = rnd() * F, y = rnd() * F, r = 14 + rnd() * 30;
    wrapped(F, F, (px, py) => {
      const g = dg.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,0.20)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      dg.fillStyle = g; dg.fillRect(px - r, py - r, r * 2, r * 2);
    }, x, y, r);
  }

  // ---------- PELO ----------
  const [hairC, hrg] = makeCanvas(128, 256);
  hrg.fillStyle = 'rgb(150,150,150)'; hrg.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 520; i++) {
    const x = rnd() * 128;
    const v = 70 + Math.floor(rnd() * 185);
    hrg.strokeStyle = `rgba(${v},${v},${v},${0.35 + rnd() * 0.5})`;
    hrg.lineWidth = 0.6 + rnd() * 1.1;
    const y0 = rnd() * 256, len = 40 + rnd() * 140;
    hrg.beginPath(); hrg.moveTo(x, y0);
    hrg.quadraticCurveTo(x + (rnd() - 0.5) * 6, y0 + len / 2, x + (rnd() - 0.5) * 8, y0 + len);
    hrg.stroke();
  }
  // brillo suave horizontal
  const sheen = hrg.createLinearGradient(0, 0, 0, 256);
  sheen.addColorStop(0, 'rgba(255,255,255,0)'); sheen.addColorStop(0.35, 'rgba(255,255,255,0.22)'); sheen.addColorStop(0.7, 'rgba(255,255,255,0)');
  hrg.fillStyle = sheen; hrg.fillRect(0, 0, 128, 256);

  // ---------- CUERO / ZAPATO ----------
  const L = 128;
  const [leaC, lg] = makeCanvas(L, L);
  const [leaH, lh] = makeCanvas(L, L);
  lg.fillStyle = 'rgb(225,225,225)'; lg.fillRect(0, 0, L, L);
  lh.fillStyle = 'rgb(150,150,150)'; lh.fillRect(0, 0, L, L);
  for (let i = 0; i < 1700; i++) {
    const x = rnd() * L, y = rnd() * L, r = 1 + rnd() * 2.2;
    wrapped(L, L, (px, py) => {
      lh.fillStyle = `rgba(${60 + rnd() * 60},${60 + rnd() * 60},${60 + rnd() * 60},0.55)`;
      lh.beginPath(); lh.arc(px, py, r, 0, 6.3); lh.fill();
      lg.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.08})`;
      lg.beginPath(); lg.arc(px, py, r * 0.9, 0, 6.3); lg.fill();
    }, x, y, r);
  }

  cache = {
    skinMap: toTex(skinC, 2.2, 2.2), skinNormal: toTex(heightToNormal(skinH, 2.2), 2.2, 2.2, false),
    fabricMap: toTex(fabC, 5, 5), fabricNormal: toTex(heightToNormal(fabH, 1.6), 5, 5, false),
    denimMap: toTex(denC, 6, 6), denimNormal: toTex(heightToNormal(denH, 1.4), 6, 6, false),
    hairMap: toTex(hairC, 2, 1),
    leatherMap: toTex(leaC, 3, 3), leatherNormal: toTex(heightToNormal(leaH, 2.4), 3, 3, false),
  };
  return cache;
}

type Std = THREE.MeshStandardMaterial;

export function texturizeSkin(m: Std) {
  const t = getCharacterTextures();
  m.map = t.skinMap; m.normalMap = t.skinNormal; m.normalScale.set(0.35, 0.35);
  m.roughness = 0.6;
  m.needsUpdate = true;
}
export function texturizeFabric(m: Std, denim = false) {
  const t = getCharacterTextures();
  m.map = denim ? t.denimMap : t.fabricMap;
  m.normalMap = denim ? t.denimNormal : t.fabricNormal;
  m.normalScale.set(denim ? 0.9 : 0.7, denim ? 0.9 : 0.7);
  m.needsUpdate = true;
}
export function texturizeHair(m: Std) {
  const t = getCharacterTextures();
  m.map = t.hairMap; m.roughness = 0.55; m.metalness = 0.08;
  m.needsUpdate = true;
}
export function texturizeLeather(m: Std) {
  const t = getCharacterTextures();
  m.map = t.leatherMap; m.normalMap = t.leatherNormal; m.normalScale.set(0.7, 0.7);
  m.needsUpdate = true;
}
/** Tela neutra que reemplaza `map = null` en el vestidor (conserva el detalle de la trama). */
export function plainFabricMap(): THREE.CanvasTexture { return getCharacterTextures().fabricMap; }

/**
 * Añade UV cilíndricos (por vértice) a las mallas que no los tienen (torso, extremidades modeladas a mano).
 * Se conserva la misma geometría (algunas se actualizan en sitio al cambiar el cuerpo); la costura del
 * ángulo solo estira una columna angosta de la trama, que con texturas finas no se nota.
 */
export function ensureUVs(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    const g = mesh.geometry;
    if (!g || g.attributes.uv || !g.attributes.position) return;
    const pos = g.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = Math.atan2(pos.getX(i), pos.getZ(i)) / (Math.PI * 2) + 0.5;
      uv[i * 2 + 1] = pos.getY(i) * 1.2;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}
