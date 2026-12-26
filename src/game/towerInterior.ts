import * as THREE from 'three';

/**
 * Interior de la Torre Corporativa y Financiera: lobby de mármol con recepción y sala de espera,
 * y 16 pisos de oficinas con alfombra, cielo raso con luminarias, ventanales con vista a la ciudad,
 * islas de escritorios, salas de reuniones de vidrio, cafetería y ascensores.
 * Los objetos repetidos usan InstancedMesh (un draw call por tipo, no por mueble).
 */
type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

interface Opts {
  vx: number; vz: number; baseY: number;
  storyHeight: number; storyCount: number;
  /** Hueco de escalera en coordenadas relativas al centro de la torre. */
  hole: { x0: number; x1: number; z0: number; z1: number };
}

const IX = 16.54, IZ = 15.54; // cara interior de los muros (relativa al centro)

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function rnd(seed: number) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

class Inst {
  mats: THREE.Matrix4[] = [];
  cols: THREE.Color[] = [];
  constructor(private geo: THREE.BufferGeometry, private mat: THREE.Material, private cast = false) {}
  private tmp = new THREE.Object3D();
  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, ry = 0) {
    this.tmp.position.set(x, y, z); this.tmp.rotation.set(0, ry, 0); this.tmp.scale.set(sx, sy, sz); this.tmp.updateMatrix();
    this.mats.push(this.tmp.matrix.clone()); this.cols.push(new THREE.Color(color));
  }
  build(root: THREE.Object3D) {
    if (!this.mats.length) return;
    const m = new THREE.InstancedMesh(this.geo, this.mat, this.mats.length);
    this.mats.forEach((mm, i) => { m.setMatrixAt(i, mm); m.setColorAt(i, this.cols[i]); });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = this.cast; m.receiveShadow = true;
    m.frustumCulled = false;
    root.add(m);
  }
}

export function buildTowerInterior(root: THREE.Object3D, addCollider: AddCollider, o: Opts) {
  const { vx, vz, baseY, storyHeight: SH, storyCount: N, hole } = o;
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 12);
  const unitSph = new THREE.SphereGeometry(1, 10, 8);
  const lit = new Inst(unitBox, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.05 }), true);
  const metal = new Inst(unitBox, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.75 }));
  const glow = new Inst(unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const glass = new Inst(unitBox, new THREE.MeshStandardMaterial({ color: 0xbfe2ef, transparent: true, opacity: 0.26, roughness: 0.08, metalness: 0.1, depthWrite: false }));
  const cyl = new Inst(unitCyl, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }), true);
  const leaf = new Inst(unitSph, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), true);

  // ---------- Texturas ----------
  const carpetTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#3b4859'; g.fillRect(0, 0, 256, 256);
    const r = rnd(7);
    for (let i = 0; i < 5000; i++) { const v = 52 + Math.floor(r() * 26); g.fillStyle = `rgb(${v - 4},${v + 6},${v + 20})`; g.fillRect(r() * 256, r() * 256, 2, 2); }
    g.strokeStyle = 'rgba(20,28,40,0.35)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
  }, true);
  const marbleTex = canvasTex(512, 512, (g) => {
    g.fillStyle = '#e9e7e2'; g.fillRect(0, 0, 512, 512);
    const r = rnd(11);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(120,118,112,${0.08 + r() * 0.14})`; g.lineWidth = 1 + r() * 2; g.beginPath();
      let x = r() * 512, y = r() * 512; g.moveTo(x, y);
      for (let k = 0; k < 7; k++) { x += (r() - 0.4) * 110; y += (r() - 0.5) * 110; g.lineTo(x, y); }
      g.stroke();
    }
    g.strokeStyle = 'rgba(90,90,86,0.55)'; g.lineWidth = 3; g.strokeRect(0, 0, 512, 512);
  }, true);
  const ceilTex = canvasTex(128, 128, (g) => {
    g.fillStyle = '#f1f2f1'; g.fillRect(0, 0, 128, 128);
    const r = rnd(5);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(150,150,150,${r() * 0.12})`; g.fillRect(r() * 128, r() * 128, 2, 2); }
    g.strokeStyle = '#9aa0a4'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128);
  }, true);
  // Pared con ventanal: zócalo, vidrio con panorama urbano y montantes. Cubre 2 módulos (6,8 m).
  const wallTex = canvasTex(1024, 512, (g) => {
    const W = 1024, Hh = 512;
    g.fillStyle = '#e8eaec'; g.fillRect(0, 0, W, Hh);
    const wy0 = Hh * 0.05, wy1 = Hh * 0.74;
    const sky = g.createLinearGradient(0, wy0, 0, wy1);
    sky.addColorStop(0, '#b9d2e4'); sky.addColorStop(1, '#e6eef3');
    g.fillStyle = sky; g.fillRect(0, wy0, W, wy1 - wy0);
    const r = rnd(23);
    for (const [col, minH, maxH, a] of [['#a9b8c4', 30, 120, 0.9], ['#8b9aa8', 50, 180, 0.95], ['#6c7b89', 70, 230, 1]] as Array<[string, number, number, number]>) {
      let x = -20;
      while (x < W) {
        const bw = 40 + r() * 90, bh = minH + r() * (maxH - minH);
        g.globalAlpha = a; g.fillStyle = col; g.fillRect(x, wy1 - bh, bw, bh);
        g.globalAlpha = 0.5; g.fillStyle = '#d7e3ec';
        for (let wx = x + 6; wx < x + bw - 8; wx += 14) for (let wy = wy1 - bh + 8; wy < wy1 - 10; wy += 16) if (r() < 0.55) g.fillRect(wx, wy, 6, 8);
        g.globalAlpha = 1; x += bw + r() * 14;
      }
    }
    g.globalAlpha = 1;
    // Reflejo diagonal suave del vidrio
    const refl = g.createLinearGradient(0, wy0, W, wy1);
    refl.addColorStop(0.2, 'rgba(255,255,255,0)'); refl.addColorStop(0.35, 'rgba(255,255,255,0.18)'); refl.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.fillStyle = refl; g.fillRect(0, wy0, W, wy1 - wy0);
    // Montantes y travesaños
    g.fillStyle = '#3b4652';
    for (const mx of [0, W / 2, W - 8]) g.fillRect(mx - 4 + (mx === 0 ? 4 : 0), wy0 - 4, 10, wy1 - wy0 + 8);
    g.fillRect(0, wy0 - 6, W, 8); g.fillRect(0, wy1 - 2, W, 10);
    g.fillRect(0, wy0 + (wy1 - wy0) * 0.42, W, 5);
    // Zócalo
    g.fillStyle = '#4a5560'; g.fillRect(0, Hh - 16, W, 16);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, wy1 + 10, W, 4);
  }, true);

  const mkMat = (map: THREE.Texture, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: metal });
  const carpetMat = mkMat(carpetTex, 0.95), marbleMat = mkMat(marbleTex, 0.22, 0.05), ceilMat = mkMat(ceilTex, 0.95), wallMat = mkMat(wallTex, 0.55, 0.05);
  wallMat.side = THREE.FrontSide;
  const batches: Record<string, THREE.BufferGeometry[]> = { carpet: [], marble: [], ceil: [], wall: [] };

  const planeGeo = (w: number, d: number, repX: number, repY: number): THREE.PlaneGeometry => {
    const g = new THREE.PlaneGeometry(w, d);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.set([uv.getX(i) * repX, uv.getY(i) * repY], i * 2);
    return g;
  };
  const horizontal = (key: string, up: boolean, y: number, x0: number, x1: number, z0: number, z1: number, tile: number) => {
    if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return;
    const g = planeGeo(x1 - x0, z1 - z0, (x1 - x0) / tile, (z1 - z0) / tile);
    g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
    g.translate(vx + (x0 + x1) / 2, y, vz + (z0 + z1) / 2);
    batches[key].push(g);
  };
  /** Superficie horizontal con el hueco de la escalera recortado. */
  const horizontalWithHole = (key: string, up: boolean, y: number, tile: number) => {
    const X0 = -16.5, X1 = 16.5, Z0 = -15.5, Z1 = 15.5;
    horizontal(key, up, y, X0, hole.x0, Z0, Z1, tile);
    horizontal(key, up, y, hole.x1, X1, Z0, Z1, tile);
    horizontal(key, up, y, hole.x0, hole.x1, Z0, hole.z0, tile);
    horizontal(key, up, y, hole.x0, hole.x1, hole.z1, Z1, tile);
  };
  const wallSeg = (len: number, h: number, cx: number, cy: number, cz: number, ry: number, tex0 = 0) => {
    const g = planeGeo(len, h, len / 6.8, 1);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) + tex0);
    g.rotateY(ry); g.translate(vx + cx, cy, vz + cz);
    batches.wall.push(g);
  };

  const rr = rnd(99);
  const label = (text: string, w: number, h: number, bg: string, fg: string, x: number, y: number, z: number, ry: number) => {
    const t = canvasTex(256, Math.max(32, Math.round(256 * h / w)), (g) => {
      g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
      g.fillStyle = fg; g.font = `bold ${Math.round(256 * h / w * 0.55)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 128, Math.max(16, Math.round(256 * h / w)) / 2 + 2);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t }));
    m.position.set(vx + x, y, vz + z); m.rotation.y = ry; root.add(m);
  };

  const plant = (x: number, z: number, y0: number, s = 1) => {
    cyl.add(vx + x, y0 + 0.28 * s, vz + z, 0.3 * s, 0.56 * s, 0.3 * s, 0xe8e4dc);
    leaf.add(vx + x, y0 + 0.95 * s, vz + z, 0.46 * s, 0.5 * s, 0.46 * s, 0x2f7d46);
    leaf.add(vx + x + 0.12 * s, y0 + 1.35 * s, vz + z - 0.06 * s, 0.34 * s, 0.38 * s, 0.34 * s, 0x3d9a58);
  };
  const chair = (x: number, z: number, y0: number, faceZ: number, color = 0x2b3340) => {
    lit.add(vx + x, y0 + 0.5, vz + z, 0.46, 0.07, 0.46, color);
    lit.add(vx + x, y0 + 0.82, vz + z - faceZ * 0.21, 0.46, 0.5, 0.07, color);
    cyl.add(vx + x, y0 + 0.27, vz + z, 0.035, 0.4, 0.035, 0x555d66);
    lit.add(vx + x, y0 + 0.04, vz + z, 0.5, 0.04, 0.5, 0x333a42);
  };
  const desk = (x: number, z: number, y0: number, facing: number) => {
    lit.add(vx + x, y0 + 0.74, vz + z, 1.5, 0.04, 0.8, 0xe9e4da);
    for (const sx of [-0.7, 0.7]) lit.add(vx + x + sx, y0 + 0.37, vz + z, 0.04, 0.72, 0.74, 0xcfc8bb);
    lit.add(vx + x, y0 + 1.02, vz + z + facing * 0.3, 0.56, 0.34, 0.03, 0x20262d);
    glow.add(vx + x, y0 + 1.02, vz + z + facing * 0.282, 0.52, 0.3, 0.01, 0x9fc6e8);
    lit.add(vx + x, y0 + 0.78, vz + z - facing * 0.12, 0.42, 0.015, 0.14, 0x2a2f36); // teclado
  };

  for (let f = 0; f < N; f++) {
    const ground = f === 0;
    const y0 = ground ? baseY + 0.12 : baseY + f * SH;
    const ceilY = y0 + (ground ? 3.9 : 3.5);
    const h3 = ceilY - y0;

    // Pisos y cielos rasos
    horizontalWithHole(ground ? 'marble' : 'carpet', true, y0 + 0.012, ground ? 2.4 : 3.0);
    horizontalWithHole('ceil', false, ceilY, 1.2);
    // Paredes con ventanal
    wallSeg(2 * IX, h3, 0, y0 + h3 / 2, -IZ + 0.03, 0);                       // fondo
    wallSeg(2 * IZ, h3, -IX + 0.03, y0 + h3 / 2, 0, Math.PI / 2);              // oeste
    wallSeg(2 * IZ, h3, IX - 0.03, y0 + h3 / 2, 0, -Math.PI / 2);              // este
    if (ground) {
      const dw = 4.5;
      wallSeg(IX - dw / 2, h3, -(IX + dw / 2) / 2, y0 + h3 / 2, IZ - 0.03, Math.PI);
      wallSeg(IX - dw / 2, h3, (IX + dw / 2) / 2, y0 + h3 / 2, IZ - 0.03, Math.PI);
      wallSeg(dw, h3 - 2.65, 0, y0 + 2.65 + (h3 - 2.65) / 2, IZ - 0.03, Math.PI);
    } else wallSeg(2 * IX, h3, 0, y0 + h3 / 2, IZ - 0.03, Math.PI);

    // Luminarias empotradas en el cielo raso
    for (let lx = -12; lx <= 12; lx += 6) for (let lz = -12; lz <= 12; lz += 6) {
      if (lx > hole.x0 - 1.4 && lx < hole.x1 + 1.4 && lz > hole.z0 - 0.8 && lz < hole.z1 + 0.8) continue;
      glow.add(vx + lx, ceilY - 0.025, vz + lz, 1.3, 0.04, 0.65, 0xfff6dd);
    }
    // Ascensores en el muro de fondo
    for (const ex of [-2.4, 0, 2.4]) {
      metal.add(vx + ex, y0 + 1.2, vz - IZ + 0.07, 1.7, 2.45, 0.1, 0x2b343d);
      metal.add(vx + ex - 0.36, y0 + 1.15, vz - IZ + 0.14, 0.64, 2.25, 0.04, 0xb4bec7);
      metal.add(vx + ex + 0.36, y0 + 1.15, vz - IZ + 0.14, 0.64, 2.25, 0.04, 0xb4bec7);
      glow.add(vx + ex, y0 + 2.62, vz - IZ + 0.14, 0.18, 0.06, 0.03, 0x5ef28a);
      lit.add(vx + ex + 1.05, y0 + 1.1, vz - IZ + 0.1, 0.1, 0.22, 0.05, 0x1f2933);
      glow.add(vx + ex + 1.05, y0 + 1.14, vz - IZ + 0.14, 0.04, 0.04, 0.02, 0xffb347);
    }
    label(ground ? 'LOBBY' : `PISO ${f}`, 2.0, 0.5, '#0f172a', '#f8fafc', 0, y0 + 3.05, -IZ + 0.05, 0);
    for (const px of [-14.8, 14.8]) plant(px, -14.4, y0, 1.1);

    if (ground) {
      // ---------- LOBBY ----------
      label('TORRE CORPORATIVA Y FINANCIERA', 9.6, 0.62, '#0b2a40', '#f1f5f9', 0, y0 + 3.3, -IZ + 0.05, 0);
      // Recepción
      lit.add(vx + 7.2, y0 + 0.55, vz - 4.5, 8.2, 1.1, 1.3, 0x3a2e28);
      lit.add(vx + 7.2, y0 + 1.12, vz - 4.5, 8.5, 0.07, 1.6, 0xf5f4f0);
      glow.add(vx + 7.2, y0 + 0.5, vz - 3.83, 7.6, 0.08, 0.03, 0xffd98a);
      for (const sx of [3.9, 7.2, 10.5]) {
        lit.add(vx + sx, y0 + 1.42, vz - 4.7, 0.6, 0.38, 0.04, 0x20262d);
        glow.add(vx + sx, y0 + 1.42, vz - 4.68, 0.55, 0.33, 0.01, 0x9fc6e8);
      }
      addCollider(vx + 7.2, y0 + 0.6, vz - 4.5, 8.5, 1.2, 1.6, 'torre_recepcion');
      // Sala de espera con alfombra
      lit.add(vx - 6.4, y0 + 0.012, vz + 7.4, 6.4, 0.02, 4.2, 0x22364d);
      for (const [sz, sry] of [[5.3, 0], [9.5, Math.PI]] as Array<[number, number]>) {
        const dir = sry === 0 ? -1 : 1;
        lit.add(vx - 6.4, y0 + 0.28, vz + sz, 3.4, 0.5, 0.95, 0x3b5a78);
        lit.add(vx - 6.4, y0 + 0.62, vz + sz + dir * 0.4, 3.4, 0.45, 0.2, 0x34506b);
        for (const ax of [-1.65, 1.65]) lit.add(vx - 6.4 + ax, y0 + 0.42, vz + sz, 0.18, 0.28, 0.95, 0x2f4860);
        addCollider(vx - 6.4, y0 + 0.4, vz + sz, 3.4, 0.9, 1.0, 'torre_sofa');
      }
      lit.add(vx - 6.4, y0 + 0.2, vz + 7.4, 1.6, 0.04, 0.9, 0x2a2f36);
      lit.add(vx - 6.4, y0 + 0.4, vz + 7.4, 1.5, 0.03, 0.8, 0xe8e4dc);
      addCollider(vx - 6.4, y0 + 0.3, vz + 7.4, 1.6, 0.6, 0.9, 'torre_mesa_centro');
      // Totem informativo y seguridad
      lit.add(vx + 8.2, y0 + 1.0, vz + 8.4, 0.9, 2.0, 0.18, 0x1c2630);
      glow.add(vx + 8.2, y0 + 1.15, vz + 8.3, 0.74, 1.5, 0.02, 0x7cc4f0);
      addCollider(vx + 8.2, y0 + 1.0, vz + 8.4, 0.9, 2.0, 0.3, 'torre_totem');
      lit.add(vx + 6.5, y0 + 0.5, vz + 12.4, 2.4, 1.0, 0.8, 0x2b3340);
      lit.add(vx + 6.5, y0 + 1.02, vz + 12.4, 2.6, 0.05, 1.0, 0xe9e7e2);
      addCollider(vx + 6.5, y0 + 0.55, vz + 12.4, 2.6, 1.1, 1.0, 'torre_seguridad');
      for (const [px, pz] of [[-14.8, 13.8], [14.8, 13.8], [-1.8, 11.5], [1.8, 11.5], [14.8, 3]] as Array<[number, number]>) plant(px, pz, y0, 1.15);
      // Columnas decorativas de mármol junto al acceso
      for (const sx of [-5.5, 5.5]) lit.add(vx + sx, y0 + 1.95, vz + 13.2, 0.9, 3.9, 0.9, 0xe4e2dc);
      continue;
    }

    // ---------- PISOS DE OFICINAS ----------
    // Islas de escritorios (4 puestos espalda con espalda)
    for (const pz of [-9, -3, 3, 9]) for (const px of [-1.2, 5.6, 12.4]) {
      if (pz === -9 && px < 0) { /* junto a los ascensores: queda libre el frente */ }
      for (const sx of [-0.78, 0.78]) {
        desk(px + sx, pz - 0.45, y0, -1);
        desk(px + sx, pz + 0.45, y0, 1);
        chair(px + sx, pz - 1.3 + (rr() - 0.5) * 0.2, y0, 1, rr() < 0.3 ? 0x7a2f2f : 0x2b3340);
        chair(px + sx, pz + 1.3 + (rr() - 0.5) * 0.2, y0, -1, rr() < 0.3 ? 0x2f5a7a : 0x2b3340);
      }
      lit.add(vx + px, y0 + 0.95, vz + pz, 3.0, 0.4, 0.04, 0x9aa8b5);
      addCollider(vx + px, y0 + 0.45, vz + pz, 3.1, 0.9, 1.75, `torre_isla_${f}`);
    }
    // Salas de reuniones de vidrio (lado oeste)
    for (const [z0, z1] of [[-3, 3.5], [5.2, 11.7]] as Array<[number, number]>) {
      const cz = (z0 + z1) / 2, xe = -9.2, xw = -16.3;
      glass.add(vx + xe, y0 + 1.3, vz + z0 + (cz - z0 - 0.7) / 2 - 0.0, 0.04, 2.6, cz - z0 - 0.7, 0xffffff);
      glass.add(vx + xe, y0 + 1.3, vz + z1 - (z1 - cz - 0.7) / 2, 0.04, 2.6, z1 - cz - 0.7, 0xffffff);
      glass.add(vx + (xe + xw) / 2, y0 + 1.3, vz + z0, xe - xw, 2.6, 0.04, 0xffffff);
      glass.add(vx + (xe + xw) / 2, y0 + 1.3, vz + z1, xe - xw, 2.6, 0.04, 0xffffff);
      for (const [fx, fz] of [[xe, z0], [xe, z1], [xe, cz - 0.7], [xe, cz + 0.7]] as Array<[number, number]>) metal.add(vx + fx, y0 + 1.3, vz + fz, 0.08, 2.6, 0.08, 0x2b343d);
      metal.add(vx + xe, y0 + 2.62, vz + (z0 + z1) / 2, 0.08, 0.06, z1 - z0, 0x2b343d);
      lit.add(vx + (xe + xw) / 2 + 0.6, y0 + 0.74, vz + cz, 3.4, 0.05, 1.3, 0x5a4636);
      lit.add(vx + (xe + xw) / 2 + 0.6, y0 + 0.37, vz + cz, 0.5, 0.72, 0.5, 0x2a2f36);
      addCollider(vx + (xe + xw) / 2 + 0.6, y0 + 0.4, vz + cz, 3.4, 0.8, 1.3, `torre_mesa_reunion_${f}`);
      for (let i = 0; i < 3; i++) for (const side of [-1, 1]) chair((xe + xw) / 2 + 0.6 - 1.2 + i * 1.2, cz + side * 0.98, y0, -side, 0x3a3f47);
      lit.add(vx + xw + 0.06, y0 + 1.5, vz + cz, 0.05, 1.1, 2.1, 0x20262d);
      glow.add(vx + xw + 0.1, y0 + 1.5, vz + cz, 0.02, 1.0, 1.95, 0x8fc1e6);
    }
    // Cafetería / impresoras (esquina este-fondo)
    lit.add(vx + 13.6, y0 + 0.5, vz - 13.6, 4.4, 1.0, 0.8, 0x3a3f47);
    lit.add(vx + 13.6, y0 + 1.02, vz - 13.6, 4.5, 0.05, 0.9, 0xe9e7e2);
    lit.add(vx + 15.4, y0 + 0.9, vz - 11.6, 0.8, 1.8, 0.8, 0xd5dadf);
    lit.add(vx + 11.2, y0 + 1.2, vz - 13.7, 0.5, 0.35, 0.4, 0x1f2933);
    addCollider(vx + 13.6, y0 + 0.55, vz - 13.6, 4.5, 1.1, 0.9, `torre_cafeteria_${f}`);
    addCollider(vx + 15.4, y0 + 0.9, vz - 11.6, 0.8, 1.8, 0.8, `torre_refrigeradora_${f}`);
    for (const [px, pz] of [[15.2, 14.2], [-15.2, 14.2], [-6.2, 13.8], [15.2, 4.5]] as Array<[number, number]>) plant(px, pz, y0, 1);
    // Rótulo de piso junto a la escalera
    label(`PISO ${f}`, 1.2, 0.34, '#0f172a', '#f8fafc', hole.x1 + 0.1 + 1.0, y0 + 2.4, hole.z0 - 0.02, 0);
  }

  // Materiales con textura: una malla fusionada por tipo
  const flush = (key: string, mat: THREE.Material) => {
    const list = batches[key];
    if (!list.length) return;
    const merged = mergeSimple(list);
    const m = new THREE.Mesh(merged, mat);
    m.receiveShadow = true; m.frustumCulled = false;
    root.add(m);
  };
  flush('carpet', carpetMat); flush('marble', marbleMat); flush('ceil', ceilMat); flush('wall', wallMat);
  for (const i of [lit, metal, glow, glass, cyl, leaf]) i.build(root);
}

function mergeSimple(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let total = 0, totalIdx = 0;
  for (const g of list) { total += g.attributes.position.count; totalIdx += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  const idx = new Uint32Array(totalIdx);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array as Float32Array, vo * 3);
    nor.set(g.attributes.normal.array as Float32Array, vo * 3);
    uv.set(g.attributes.uv.array as Float32Array, vo * 2);
    const n = g.attributes.position.count;
    if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo; }
    else for (let i = 0; i < n; i++) idx[io++] = vo + i;
    vo += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
