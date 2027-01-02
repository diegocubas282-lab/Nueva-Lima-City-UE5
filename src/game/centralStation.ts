import * as THREE from 'three';
import { addSeat } from './seats';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

export interface CentralShell { cx: number; cz: number; gy: number; w: number; d: number; h: number }

const cache = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: number, rough = 0.75, metal = 0, em = 0, ei = 0) => {
  const k = `${c}|${rough}|${metal}|${em}|${ei}`;
  let m = cache.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, emissive: em, emissiveIntensity: ei }); cache.set(k, m); }
  return m;
};
const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const CREAM = 0xf1e6d0, STONE = 0x6b6f73, TERRA = 0xb4532a, TEAL = 0x0f766e, DARK = 0x1f2a37;

/** Texto de cartel. facing: yaw del plano. */
const signTexture = (title: string, sub: string, bg = '#0f3d46') => canvasTex(1024, 256, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#f5c518'; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 236);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 100px sans-serif'; g.fillText(title, 512, 98, 940);
  g.fillStyle = '#9be7e0'; g.font = '600 46px sans-serif'; g.fillText(sub, 512, 190, 940);
});

const tileTexture = () => canvasTex(256, 256, (g) => {
  g.fillStyle = '#e9e1cf'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#c9bfa8'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  g.strokeStyle = '#a89d86'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = '#0f766e'; g.lineWidth = 6; g.strokeRect(24, 24, 208, 208);
});

/** Terminal de superficie de Estación Central: fachada con frontón, torre del reloj, tejas, plaza y mobiliario. */
export function decorateCentralSurface(scene: THREE.Scene, addCollider: AddCollider, s: CentralShell) {
  const { cx, cz, gy, w, d, h } = s;
  const add = <T extends THREE.Object3D>(o: T, cast = true) => { (o as any).castShadow = cast; scene.add(o); return o; };
  const box = (c: number, bw: number, bh: number, bd: number, x: number, yBase: number, z: number, solid = '', rough = 0.75, metal = 0, em = 0, ei = 0) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat(c, rough, metal, em, ei)));
    m.position.set(x, yBase + bh / 2, z);
    if (solid) addCollider(x, yBase + bh / 2, z, bw, bh, bd, solid);
    return m;
  };
  const fz = cz - d / 2;           // plano de la fachada principal (mira a -z)
  const rz = cz + d / 2;
  const wx = cx - w / 2, ex = cx + w / 2;

  // ---- Piso interior de baldosas con vano de la escalera ----
  const HOLE = { x0: 198.2, x1: 203.8, z0: -279.4, z1: -259.6 };
  const tile = tileTexture();
  const floorPiece = (x0: number, x1: number, z0: number, z1: number) => {
    if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return;
    const t = tile.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((x1 - x0) / 4, (z1 - z0) / 4);
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.28, z1 - z0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }));
    m.position.set((x0 + x1) / 2, gy + 0.08, (z0 + z1) / 2); m.receiveShadow = true; scene.add(m);
  };
  const fx0 = wx + 0.5, fx1 = ex - 0.5, fz0 = fz + 0.5, fz1 = rz - 0.5;
  floorPiece(fx0, HOLE.x0, fz0, fz1);
  floorPiece(HOLE.x1, fx1, fz0, fz1);
  floorPiece(HOLE.x0, HOLE.x1, fz0, HOLE.z0);
  floorPiece(HOLE.x0, HOLE.x1, HOLE.z1, fz1);
  // Baranda al fondo del vano (impide caminar sobre la escalera desde el norte)
  box(0x9aa8ad, HOLE.x1 - HOLE.x0, 1.1, 0.15, (HOLE.x0 + HOLE.x1) / 2, gy + 0.2, HOLE.z1 + 0.1, 'central_stair_end_rail', 0.3, 0.7);
  // Marco de entrada a la escalera con letrero "ANDENES"
  const andenes = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.6), new THREE.MeshBasicMaterial({ map: signTexture('ANDENES ↓', 'L2 · L3', '#0b5a63') }));
  andenes.position.set(201, gy + 5.2, HOLE.z0 + 0.4); scene.add(andenes);
  box(DARK, 6.6, 0.15, 0.2, 201, gy + 6.05, HOLE.z0 + 0.35);
  box(DARK, 6.6, 0.15, 0.2, 201, gy + 4.35, HOLE.z0 + 0.35);
  for (const dx of [-3.15, 3.15]) box(DARK, 0.18, 6.0, 0.25, 201 + dx, gy + 0.2, HOLE.z0 + 0.35, '', 0.5, 0.5);

  // ---- Zócalo de piedra y cornisa ----
  const plinth = (bw: number, bd: number, x: number, z: number) => box(STONE, bw, 1.4, bd, x, gy, z, '', 0.95);
  plinth(28.8, 0.35, cx - 12.6, fz - 0.55);
  plinth(17.2, 0.35, cx + 19.4, fz - 0.55);
  plinth(w + 1.2, 0.35, cx, rz + 0.55);
  plinth(0.35, d + 0.2, wx - 0.55, cz);
  plinth(0.35, d + 0.2, ex + 0.55, cz);
  box(CREAM, w + 1.6, 0.9, d + 1.6, cx, gy + h - 0.4, cz, '', 0.7);   // cornisa

  // ---- Pilastras de color crema ----
  const pil = (x: number, z: number) => box(CREAM, 0.9, h - 1.4, 0.6, x, gy + 1.4, z, '', 0.7);
  for (const x of [-27, -20.5, -14, -7.5, -1.2, 11.2, 17.5, 23.5, 27]) pil(cx + x, fz - 0.6);
  for (let x = -24; x <= 24; x += 8) pil(cx + x, rz + 0.6);
  for (const sx of [wx - 0.6, ex + 0.6]) for (let z = -18; z <= 18; z += 9) {
    const m = box(CREAM, 0.6, h - 1.4, 0.9, sx, gy + 1.4, cz + z, '', 0.7); void m;
  }

  // ---- Ventanas con arco ----
  const archShape = (ww: number, hh: number) => {
    const sh = new THREE.Shape(); const r = ww / 2;
    sh.moveTo(-r, 0); sh.lineTo(r, 0); sh.lineTo(r, hh - r); sh.absarc(0, hh - r, r, 0, Math.PI, false); sh.lineTo(-r, 0);
    return sh;
  };
  const frameMat = mat(DARK, 0.5, 0.4);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8fd0de, metalness: 0.2, roughness: 0.15, emissive: 0x1d6b78, emissiveIntensity: 0.35 });
  const archWindow = (x: number, z: number, yaw: number, ww = 2.6, hh = 5.2) => {
    const g = new THREE.Group();
    const fr = new THREE.Mesh(new THREE.ShapeGeometry(archShape(ww + 0.5, hh + 0.25)), frameMat); fr.position.y = 0; g.add(fr);
    const gl = new THREE.Mesh(new THREE.ShapeGeometry(archShape(ww, hh)), glassMat); gl.position.set(0, 0.0, 0.02); g.add(gl);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, hh, 0.05), frameMat); bar.position.set(0, hh / 2, 0.04); g.add(bar);
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.08, 0.05), frameMat); bar2.position.set(0, hh * 0.55, 0.04); g.add(bar2);
    g.position.set(x, gy + 2.6, z); g.rotation.y = yaw; scene.add(g);
  };
  for (const x of [-23.5, -17, -10.5, -4.2]) archWindow(cx + x, fz - 0.42, Math.PI);
  for (const x of [14.2, 20.4, 25.2]) archWindow(cx + x, fz - 0.42, Math.PI, 2.2);
  for (let x = -20; x <= 20; x += 8) archWindow(cx + x, rz + 0.42, 0);
  for (let z = -14; z <= 14; z += 7) { archWindow(wx - 0.42, cz + z, -Math.PI / 2); archWindow(ex + 0.42, cz + z, Math.PI / 2); }

  // ---- Techo a dos aguas con tejas + frontón frontal ----
  const roofBase = gy + h + 0.62;
  const spanW = w + 5, ridge = 7.5, roofD = d + 5;
  const prismShape = new THREE.Shape(); prismShape.moveTo(-spanW / 2, 0); prismShape.lineTo(spanW / 2, 0); prismShape.lineTo(0, ridge); prismShape.lineTo(-spanW / 2, 0);
  const prism = new THREE.Mesh(new THREE.ExtrudeGeometry(prismShape, { depth: roofD, bevelEnabled: false }), mat(TERRA, 0.85));
  prism.position.set(cx, roofBase, cz - roofD / 2); add(prism);
  // surcos de teja
  for (let i = 1; i < 22; i++) {
    const t = i / 22, off = (t - 0.5) * 2 * (spanW / 2);
    for (const sgn of [-1, 1]) {
      if ((sgn > 0) !== (off > 0) && off !== 0) continue;
    }
    void off;
  }
  const tileMat = mat(0x95401f, 0.9);
  const slope = Math.atan2(ridge, spanW / 2), slopeLen = Math.hypot(spanW / 2, ridge);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 28; i++) {
      const lz = cz - roofD / 2 + 0.9 + i * ((roofD - 1.8) / 27);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.09, 0.12), tileMat);
      rib.position.set(cx + side * spanW / 4, roofBase + ridge / 2 + 0.06, lz);
      rib.rotation.z = -side * slope; scene.add(rib);
    }
  }
  box(0x7c3418, 0.7, 0.4, roofD + 0.4, cx, roofBase + ridge - 0.05, cz, '', 0.8);   // cumbrera
  box(CREAM, spanW + 0.4, 0.35, 0.5, cx, roofBase - 0.05, fz - 2.5, '', 0.7);
  // Frontón: triángulo crema con medallón (reloj) al frente
  const pedShape = new THREE.Shape(); const pw = spanW / 2 - 2.2, ph = ridge * (1 - 2.2 / (spanW / 2));
  pedShape.moveTo(-pw, 0.3); pedShape.lineTo(pw, 0.3); pedShape.lineTo(0, ph + 0.3); pedShape.lineTo(-pw, 0.3);
  for (const [zz, yaw] of [[cz - roofD / 2 - 0.02, Math.PI], [cz + roofD / 2 + 0.02, 0]] as Array<[number, number]>) {
    const ped = new THREE.Mesh(new THREE.ShapeGeometry(pedShape), mat(CREAM, 0.7));
    ped.position.set(cx, roofBase, zz); ped.rotation.y = yaw; scene.add(ped);
  }
  const emblem = canvasTex(256, 256, (g) => {
    g.fillStyle = '#f1e6d0'; g.fillRect(0, 0, 256, 256);
    g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.fillStyle = '#0f766e'; g.fill();
    g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill();
    g.fillStyle = '#0f766e'; g.font = 'bold 120px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M', 128, 138);
  });
  const medal = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ map: emblem }));
  medal.position.set(cx, roofBase + 2.9, fz - roofD / 2 + d / 2 - 2.55); medal.rotation.y = Math.PI; scene.add(medal);

  // ---- Torre del reloj (esquina oeste de la fachada) ----
  const tx = cx - 29.5, tz = fz - 0.8, TW = 6.2, TH = 25;
  box(CREAM, TW, TH, TW, tx, gy, tz, 'central_clock_tower', 0.7);
  box(STONE, TW + 0.5, 1.6, TW + 0.5, tx, gy, tz, '', 0.95);
  box(0xd8c9a8, TW + 0.7, 0.7, TW + 0.7, tx, gy + TH - 6.8, tz, '', 0.7);
  box(0xd8c9a8, TW + 1.0, 0.9, TW + 1.0, tx, gy + TH - 0.4, tz, '', 0.7);
  const clockTex = canvasTex(256, 256, (g) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 120, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1f2a37'; g.lineWidth = 10; g.stroke();
    g.fillStyle = '#1f2a37'; g.font = 'bold 28px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i * Math.PI / 6; g.fillText(String(i), 128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92); }
    g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 50 * Math.sin(1.9), 128 - 50 * Math.cos(1.9)); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 40); g.stroke();
  });
  const faces: Array<[number, number, number]> = [[0, -1, Math.PI], [0, 1, 0], [-1, 0, -Math.PI / 2], [1, 0, Math.PI / 2]];
  for (const [fx, fzz, yaw] of faces) {
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), new THREE.MeshBasicMaterial({ map: clockTex }));
    clock.position.set(tx + fx * (TW / 2 + 0.03), gy + TH - 11.2, tz + fzz * (TW / 2 + 0.03)); clock.rotation.y = yaw; scene.add(clock);
    // campanario con arco oscuro
    const belfry = new THREE.Mesh(new THREE.ShapeGeometry(archShape(2.2, 3.4)), mat(0x141b24, 0.9));
    belfry.position.set(tx + fx * (TW / 2 + 0.03), gy + TH - 5.8, tz + fzz * (TW / 2 + 0.03)); belfry.rotation.y = yaw; scene.add(belfry);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(TW * 0.82, 7.5, 4), mat(TERRA, 0.85));
  cone.rotation.y = Math.PI / 4; cone.position.set(tx, gy + TH + 3.75 + 0.1, tz); add(cone);
  box(0x2d3748, 0.12, 3.4, 0.12, tx, gy + TH + 7.4, tz, '', 0.4, 0.7);
  const ball = add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat(0xf5c518, 0.3, 0.8))); ball.position.set(tx, gy + TH + 7.4, tz);

  // ---- Plaza frontal, jardineras, palmeras, banderas ----
  const plazaTex = tileTexture(); plazaTex.wrapS = plazaTex.wrapT = THREE.RepeatWrapping; plazaTex.repeat.set(14, 3.5);
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(56, 0.22, 14), new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.8 }));
  plaza.position.set(cx, gy + 0.07, fz - 8.5); plaza.receiveShadow = true; scene.add(plaza);
  box(STONE, 56.6, 0.3, 0.4, cx, gy, fz - 15.6, '', 0.9);
  for (const dx of [-24, -14, 14, 24]) {
    box(0x8a6b4a, 2.6, 0.9, 2.6, cx + dx, gy, fz - 5.2, 'central_planter', 0.9);
    const palm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 5.2, 8), mat(0x6e4f2e, 0.9)));
    palm.position.set(cx + dx, gy + 3.5, fz - 5.2); palm.rotation.z = (dx > 0 ? 1 : -1) * 0.06;
    for (let k = 0; k < 7; k++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.34, 3.0, 5), mat(0x2f8a3b, 0.9));
      const ang = k * Math.PI * 2 / 7;
      frond.position.set(cx + dx + Math.cos(ang) * 1.1, gy + 6.0, fz - 5.2 + Math.sin(ang) * 1.1);
      frond.rotation.set(Math.sin(ang) * 1.15, 0, -Math.cos(ang) * 1.15); scene.add(frond);
    }
  }
  const peru = canvasTex(192, 128, (g) => { g.fillStyle = '#d91023'; g.fillRect(0, 0, 192, 128); g.fillStyle = '#fff'; g.fillRect(64, 0, 64, 128); });
  for (const dx of [17, 21, 25]) {
    box(0xcbd5e1, 0.14, 9, 0.14, cx + dx, gy, fz - 12.5, 'central_flagpole', 0.3, 0.8);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshBasicMaterial({ map: peru, side: THREE.DoubleSide }));
    flag.position.set(cx + dx + 1.4, gy + 8.0, fz - 12.5); scene.add(flag);
  }
  for (const dx of [-19, 19]) {
    box(0x44403c, 3.6, 0.5, 0.9, cx + dx, gy, fz - 10, 'central_bench', 0.8);
    box(0x44403c, 3.6, 0.8, 0.12, cx + dx, gy + 0.5, fz - 10.4, '', 0.8);
    for (const o of [-0.9, 0.9]) addSeat(scene, cx + dx + o, gy, fz - 9.95, 0, 'Banca · Estación Central');
  }
  for (let i = -3; i <= 3; i++) if (i !== 0) box(0x94a3b8, 0.3, 0.9, 0.3, cx + 6.3 + i * 1.4, gy, fz - 1.5, 'central_bollard', 0.4, 0.7);

  // ---- Interior: bancas, jardineras, mapa, máquinas, tablero de salidas ----
  for (const bx of [-19, -9, 12, 22]) for (const bz of [-8, 6]) {
    box(0x7c4a2b, 4.0, 0.5, 1.0, cx + bx, gy + 0.22, cz + bz, '', 0.7);
    box(0x7c4a2b, 4.0, 0.8, 0.12, cx + bx, gy + 0.72, cz + bz + 0.5, '', 0.7);
    for (const o of [-1, 1]) addSeat(scene, cx + bx + o, gy, cz + bz - 0.05, Math.PI, 'Banca · Estación Central');
  }
  for (const [px, pz] of [[-23, 16], [23, 16], [-23, -16], [23, -16]]) {
    box(0x8a6b4a, 1.4, 0.8, 1.4, cx + px, gy + 0.2, cz + pz, '', 0.9);
    const bush = add(new THREE.Mesh(new THREE.SphereGeometry(1.0, 10, 8), mat(0x2f7d32, 0.95))); bush.position.set(cx + px, gy + 1.8, cz + pz);
  }
  for (const [mx, mz] of [[-24.5, -8], [-24.5, 2]]) {
    box(0x0f172a, 0.8, 2.0, 1.0, mx + cx, gy + 0.22, cz + mz, 'central_ticket_machine', 0.4, 0.5);
    box(TEAL, 0.82, 0.3, 1.02, mx + cx, gy + 2.2, cz + mz, '', 0.5);
  }
  const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.6), new THREE.MeshBasicMaterial({ map: canvasTex(768, 224, (g) => {
    g.fillStyle = '#05070d'; g.fillRect(0, 0, 768, 224);
    g.fillStyle = '#fbbf24'; g.font = 'bold 44px monospace'; g.textBaseline = 'middle';
    g.fillText('L2  PUERTO CALLAO ....... 3 min', 24, 46); g.fillText('L2  BARRANCO SUR ........ 5 min', 24, 108);
    g.fillStyle = '#5eead4'; g.fillText('L3  SIERRA · SAN PEDRO ... 6 min', 24, 170);
  }) }));
  board.position.set(201, gy + 8.4, HOLE.z0 + 0.45); scene.add(board);
  // Luminarias colgantes
  for (const lx of [-18, -6, 6, 18]) for (const lz of [-12, 0, 12]) {
    box(0xfff1c2, 2.2, 0.1, 0.5, cx + lx, gy + h - 1.1, cz + lz, '', 0.3, 0, 0xfff1c2, 1.3);
  }
}

/** Sala subterránea de Estación Central L3: rótulos, azulejos, pantallas y mobiliario. */
export function decorateCentralUnderground(scene: THREE.Scene, addCollider: AddCollider, st: { x: number; z: number }) {
  const add = <T extends THREE.Object3D>(o: T) => { scene.add(o); return o; };
  const plane = (tex: THREE.Texture, pw: number, ph: number, x: number, y: number, z: number, yaw: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(x, y, z); m.rotation.y = yaw; scene.add(m); return m;
  };
  const box = (c: number, bw: number, bh: number, bd: number, x: number, yBase: number, z: number, solid = '', em = 0, ei = 0) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat(c, 0.6, 0.2, em, ei)));
    m.position.set(x, yBase + bh / 2, z);
    if (solid) addCollider(x, yBase + bh / 2, z, bw, bh, bd, solid);
    return m;
  };
  const nameTex = signTexture('ESTACIÓN CENTRAL', 'Metro L3 · Combinación con L2');
  for (const side of [-1, 1]) {
    for (const dz of [-8, 8]) plane(nameTex, 6.4, 1.6, st.x + side * 8.7, -7.8, st.z + dz, -side * Math.PI / 2);
    // Zócalo de azulejo verde azulado
    box(TEAL, 0.14, 0.55, 36, st.x + side * 8.7, -12.1, st.z);
    // Pantallas LED
    for (const dz of [-14, 14]) {
      const led = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.9), new THREE.MeshBasicMaterial({ map: canvasTex(384, 128, (g) => {
        g.fillStyle = '#05070d'; g.fillRect(0, 0, 384, 128); g.fillStyle = '#5eead4'; g.fillRect(0, 0, 14, 128);
        g.fillStyle = '#fbbf24'; g.font = 'bold 36px monospace'; g.textBaseline = 'middle';
        g.fillText('L3 SIERRA  →', 28, 38); g.fillText('PRÓX. 4 min', 28, 92);
      }) }));
      led.position.set(st.x + side * 8.68, -8.9, st.z + dz); led.rotation.y = -side * Math.PI / 2; add(led);
    }
  }
  // Vestíbulo sur: máquinas de boletos y mapa de la red
  for (const mx of [st.x - 11.5, st.x + 11.5]) {
    box(0x0f172a, 0.8, 1.9, 0.7, mx, -12.15, st.z - 22.2, 'central_ug_ticket_machine');
    box(TEAL, 0.82, 0.28, 0.72, mx, -10.25, st.z - 22.2);
  }
  const map = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex(512, 224, (g) => {
    g.fillStyle = '#f1f5f9'; g.fillRect(0, 0, 512, 224);
    g.fillStyle = '#0f172a'; g.font = 'bold 34px sans-serif'; g.textAlign = 'left'; g.fillText('RED DE METRO', 24, 44);
    const line = (y: number, c: string, t: string) => { g.strokeStyle = c; g.lineWidth = 12; g.beginPath(); g.moveTo(24, y); g.lineTo(480, y); g.stroke(); g.fillStyle = '#0f172a'; g.font = '24px sans-serif'; g.fillText(t, 24, y + 30); };
    line(90, '#1d4ed8', 'L1 elevada'); line(140, '#f97316', 'L2 subterránea'); line(190, '#0f766e', 'L3 Sierra');
    g.fillStyle = '#fff'; g.strokeStyle = '#0f172a'; g.lineWidth = 5; g.beginPath(); g.arc(300, 140, 14, 0, Math.PI * 2); g.fill(); g.stroke();
  }) }));
  map.position.set(st.x + 8.7, -9.9, st.z - 10); map.rotation.y = -Math.PI / 2; add(map);
  // Cartel a la cara sur (visible desde el pasillo de combinación)
  plane(nameTex, 7, 1.75, st.x - 6.5, -8.9, st.z - 23.9, Math.PI);
}
