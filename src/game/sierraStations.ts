import * as THREE from 'three';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

export interface StationShell { cx: number; z0: number; z1: number; w: number; y0: number; roofY: number; /** +1 si la entrada mira a +z, -1 si mira a -z */ dir?: 1 | -1 }

const mats = new Map<number, THREE.MeshStandardMaterial>();
const mat = (c: number, rough = 0.8, metal = 0) => {
  const key = c * 10 + (metal ? 1 : 0);
  let m = mats.get(key);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal }); mats.set(key, m); }
  return m;
};

const signTex = (text: string, fg: string, bg: string, sub?: string) => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(6, 6, 500, 116);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${sub ? 54 : 62}px sans-serif`; g.fillText(text, 256, sub ? 48 : 66, 480);
  if (sub) { g.font = '600 28px sans-serif'; g.fillText(sub, 256, 96, 480); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/**
 * Cada estación de la Línea 3 tiene identidad propia, acorde a su entorno:
 *  1 Lima Este: urbana y moderna · 2 San Pedro: andina de piedra y teja · 3 Villa Santa Rosa: colonial con arcos y campanario ·
 *  4 La Huerta: rural, madera, tanque de agua y puestos de cosecha.
 */
export function decorateSierraStation(scene: THREE.Scene, addCollider: AddCollider, index: number, s: StationShell) {
  const add = (m: THREE.Mesh, cast = true) => { m.castShadow = cast; scene.add(m); return m; };
  const box = (c: number, w: number, h: number, d: number, x: number, y: number, z: number, solid = false, tag = 'sierra_station_prop', rough = 0.8, metal = 0) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, rough, metal)));
    m.position.set(x, y + h / 2, z);
    if (solid) addCollider(x, y + h / 2, z, w, h, d, tag);
    return m;
  };
  const cyl = (c: number, r: number, h: number, x: number, y: number, z: number, solid = false, rt?: number, seg = 14) => {
    const m = add(new THREE.Mesh(new THREE.CylinderGeometry(rt ?? r, r, h, seg), mat(c)));
    m.position.set(x, y + h / 2, z);
    if (solid) addCollider(x, y + h / 2, z, r * 2, h, r * 2, 'sierra_station_prop');
    return m;
  };
  const label = (text: string, fg: string, bg: string, w: number, h: number, x: number, y: number, z: number, sub?: string, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(text, fg, bg, sub), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  };
  /** Techo a dos aguas sobre la losa existente. */
  const gable = (c: number, rise: number, overhang: number, thick = 0.22) => {
    const hw = s.w / 2 + overhang; const len = s.z1 - s.z0 + overhang * 2;
    const ang = Math.atan2(rise, hw); const plane = Math.hypot(hw, rise);
    for (const side of [-1, 1]) {
      const m = add(new THREE.Mesh(new THREE.BoxGeometry(plane, thick, len), mat(c, 0.7)));
      m.position.set(s.cx + side * hw / 2, s.roofY + rise / 2 + 0.2, (s.z0 + s.z1) / 2);
      m.rotation.z = -side * ang;
    }
    // Hastiales triangulares (frente y fondo)
    const shape = new THREE.Shape(); shape.moveTo(-hw, 0); shape.lineTo(hw, 0); shape.lineTo(0, rise); shape.closePath();
    for (const z of [s.z0 - overhang + 0.05, s.z1 + overhang - 0.05]) {
      const g = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(0xe8dcc3, 0.9));
      g.material.side = THREE.DoubleSide; g.position.set(s.cx, s.roofY + 0.2, z); scene.add(g);
    }
  };
  const D = s.dir ?? 1;
  const front = D > 0 ? s.z1 : s.z0;
  const { cx, y0, roofY, w } = s;
  const hw = w / 2;

  if (index === 1) {
    // ───── Lima Este: moderna, vidrio y acero, pilón luminoso ─────
    box(0x1e293b, w + 0.8, 0.3, 39.6, cx, roofY + 0.3, (s.z0 + s.z1) / 2, false, 'x', 0.4, 0.6); // cornisa de acero
    for (let i = 0; i < 7; i++) box(0x334155, 0.28, 0.9, 38, cx - hw + 0.6 + i * ((w - 1.2) / 6), roofY + 0.55, (s.z0 + s.z1) / 2, false, 'x', 0.4, 0.5); // costillas
    box(0xf97316, w + 0.4, 0.24, 0.3, cx, roofY - 0.1, front + D * 0.2); // franja naranja frontal
    // Pilón con el logo L3
    box(0x0f172a, 1.2, 8.5, 1.2, cx + hw + 2.6, y0, front - D * 1.2, true, 'x', 0.4, 0.4);
    label('L3', '#ffffff', '#f97316', 1.15, 1.15, cx + hw + 2.6, y0 + 7.2, front - D * 0.55);
    label('LIMA ESTE', '#ffffff', '#0f172a', 1.15, 0.5, cx + hw + 2.6, y0 + 6.3, front - D * 0.55);
    // Bicicletero, paradero y bancas
    for (let i = 0; i < 4; i++) { box(0x94a3b8, 0.06, 0.8, 0.8, cx - hw - 1.6, y0, front - D * 4 - i * 1.1, false, 'x', 0.3, 0.8); }
    box(0x94a3b8, 0.06, 0.06, 4.6, cx - hw - 1.6, y0 + 0.8, front - D * 6.3, false, 'x', 0.3, 0.8);
    box(0x334155, 3.6, 0.1, 1.6, cx + hw + 3, y0 + 2.5, front + D * 3.5, true, 'x', 0.5, 0.6);
    box(0x334155, 0.08, 2.5, 0.08, cx + hw + 1.3, y0, front + D * 4.2); box(0x334155, 0.08, 2.5, 0.08, cx + hw + 4.7, y0, front + D * 4.2);
    box(0x7dd3fc, 3.4, 1.4, 0.05, cx + hw + 3, y0 + 1.1, front + D * 4.3, false, 'x', 0.1);
    return;
  }

  if (index === 2) {
    // ───── San Pedro de los Cerros: andina, piedra y teja ─────
    box(0x7d6f5d, w + 0.6, 1.2, s.z1 - s.z0 + 0.6, cx, y0, (s.z0 + s.z1) / 2, false, 'x', 0.95); // zócalo de piedra
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) box(0x6b5d4c + ((i + j) % 3) * 0x080808, 1.7, 0.35, 0.12, cx - hw + 1.2 + i * 2.0, y0 + 0.15 + j * 0.38, front + D * 0.05, false, 'x', 0.95);
    gable(0xb4532a, 3.0, 1.0); // teja andina
    // Vigas de madera y pórtico de entrada
    for (const sx of [-1, 1]) box(0x5a3a22, 0.5, 4.3, 0.5, cx + sx * 3.2, y0, front + D * 1.3, true, 'x', 0.9);
    box(0x5a3a22, 7.2, 0.5, 0.6, cx, y0 + 4.0, front + D * 1.3);
    for (let i = 0; i < 6; i++) box(0x5a3a22, 0.22, 0.22, 3.0, cx - hw + 1.5 + i * 3.1, roofY - 0.4, front + D * 0.8, false, 'x', 0.9); // aleros
    // Cartel tallado y llama estilizada
    label('SAN PEDRO', '#fde68a', '#5a3a22', 6.4, 1.5, cx, y0 + 5.2, front + D * 1.65, 'de los Cerros');
    box(0xe7e1d3, 0.75, 0.5, 0.3, cx - hw - 2.2, y0 + 0.9, front - D * 1.2); cyl(0xe7e1d3, 0.1, 0.9, cx - hw - 2.0, y0 + 1.4, front - D * 1.1); cyl(0xe7e1d3, 0.1, 0.9, cx - hw - 2.4, y0 + 1.4, front - D * 1.1);
    box(0xe7e1d3, 0.18, 0.7, 0.18, cx - hw - 2.0, y0 + 2.2, front - D * 1.1); box(0xe7e1d3, 0.3, 0.22, 0.2, cx - hw - 2.0, y0 + 2.8, front - D * 1.1);
    // Muro bajo de piedra, jardineras de papas y banderola multicolor
    box(0x7d6f5d, 0.8, 0.8, 6, cx + hw + 1.4, y0, front + D * 3, true, 'x', 0.95);
    box(0x7d6f5d, 0.8, 0.8, 6, cx - hw - 1.4, y0, front + D * 3, true, 'x', 0.95);
    ['#dc2626', '#facc15', '#16a34a', '#2563eb', '#f97316', '#9333ea'].forEach((c, i) => box(parseInt(c.slice(1), 16), 0.7, 1.0, 0.05, cx - 3.5 + i * 1.4, y0 + 3.0 - Math.abs(i - 2.5) * 0.06, front + D * 1.6));
    return;
  }

  if (index === 3) {
    // ───── Villa Santa Rosa: colonial, arcada, campanario y teja ─────
    box(0xf0e6cf, w + 0.5, 0.9, s.z1 - s.z0 + 0.5, cx, y0, (s.z0 + s.z1) / 2, false, 'x', 0.9); // zócalo claro
    gable(0xc2552d, 2.6, 0.9);
    // Arcada frontal
    const nArc = 5; const span = (w - 1.2) / nArc;
    for (let i = 0; i <= nArc; i++) box(0xf6efe0, 0.55, 3.7, 0.55, cx - hw + 0.6 + i * span, y0, front + D * 1.4, true, 'x', 0.85);
    for (let i = 0; i < nArc; i++) {
      const x = cx - hw + 0.6 + (i + 0.5) * span;
      const arch = add(new THREE.Mesh(new THREE.TorusGeometry(span / 2 - 0.28, 0.22, 8, 18, Math.PI), mat(0xf6efe0, 0.85)));
      arch.position.set(x, y0 + 3.7, front + D * 1.4);
      box(0xf6efe0, span, 0.7, 0.5, x, y0 + 4.0, front + D * 1.4, false, 'x', 0.85);
    }
    box(0xe0b64a, w + 0.4, 0.3, 0.6, cx, y0 + 4.7, front + D * 1.4); // cornisa ocre
    // Campanario en la esquina con campana y cruz
    const tx = cx - hw - 1.8; const tz = front - D * 1.5;
    box(0xf6efe0, 2.6, 8.6, 2.6, tx, y0, tz, true, 'x', 0.85);
    box(0xe0b64a, 2.9, 0.3, 2.9, tx, y0 + 6.2, tz);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0xf6efe0, 0.3, 1.8, 0.3, tx + sx * 1.1, y0 + 6.5, tz + sz * 1.1);
    cyl(0xb7791f, 0.42, 0.7, tx, y0 + 6.6, tz, false, 0.12, 12);
    const roofTower = add(new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.9, 4), mat(0xc2552d, 0.7))); roofTower.position.set(tx, y0 + 9.3, tz); roofTower.rotation.y = Math.PI / 4;
    box(0x5a3a22, 0.12, 1.0, 0.12, tx, y0 + 10.2, tz); box(0x5a3a22, 0.55, 0.12, 0.12, tx, y0 + 10.6, tz);
    label('VILLA SANTA ROSA', '#7c2d12', '#f6e7c1', 6.6, 1.4, cx, y0 + 5.6, front + D * 1.75, 'Estación · Línea 3');
    // Faroles de hierro y macetas
    for (const sx of [-1, 1]) { cyl(0x1f2937, 0.05, 2.6, cx + sx * (hw + 1.4), y0, front + D * 3, false); box(0xfde68a, 0.32, 0.4, 0.32, cx + sx * (hw + 1.4), y0 + 2.6, front + D * 3); }
    for (let i = 0; i < 4; i++) { cyl(0xa8552f, 0.3, 0.55, cx - 5.5 + i * 3.7, y0, front + D * 2.2, false, 0.4, 10); const f = add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), mat([0xdc2626, 0xf97316, 0xfacc15, 0xdb2777][i], 0.9))); f.position.set(cx - 5.5 + i * 3.7, y0 + 0.75, front + D * 2.2); }
    return;
  }

  if (index === 4) {
    // ───── Anexo La Huerta: rural, listones de madera, techo verde y tanque de agua ─────
    for (let i = 0; i < 24; i++) if (Math.abs(cx - hw + 0.4 + i * (w - 0.8) / 23 - cx) > 4) box(i % 2 ? 0x8a5a33 : 0x7a4b28, 0.5, 4.2, 0.1, cx - hw + 0.4 + i * (w - 0.8) / 23, y0, front + D * 0.12, false, 'x', 0.9);
    gable(0x2f7a4a, 2.2, 0.8, 0.2);
    box(0x3b2416, w + 0.4, 0.3, 0.3, cx, y0 + 4.45, front + D * 0.3);
    // Tanque de agua elevado
    const tx = cx + hw + 2.6; const tz = front - D * 4;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0x5a3a22, 0.22, 5.2, 0.22, tx + sx * 0.9, y0, tz + sz * 0.9, true, 'x', 0.9);
    cyl(0x4b7fa6, 1.5, 2.0, tx, y0 + 5.2, tz, false, 1.5, 18);
    const lid = add(new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.7, 18), mat(0x2f4f6a, 0.6))); lid.position.set(tx, y0 + 7.55, tz);
    box(0x5a3a22, 0.1, 0.1, 5.0, tx - 0.9, y0 + 5.0, tz + 2.5);
    // Cajones de cosecha, sacos, carretilla y espantapájaros
    for (let i = 0; i < 6; i++) { box(0xb08968, 0.9, 0.5, 0.7, cx - hw + 1.2 + (i % 3) * 1.0, y0 + Math.floor(i / 3) * 0.5, front + D * 2.6, true, 'x', 0.9); box([0xdc2626, 0xf97316, 0x65a30d][i % 3], 0.8, 0.15, 0.6, cx - hw + 1.2 + (i % 3) * 1.0, y0 + 0.5 + Math.floor(i / 3) * 0.5, front + D * 2.6); }
    for (let i = 0; i < 3; i++) { const sack = add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), mat(0xd9c9a0, 0.95))); sack.scale.set(1, 0.9, 0.8); sack.position.set(cx + 1.2 + i * 0.9, y0 + 0.4, front + D * 2.7); }
    box(0x5a3a22, 0.12, 2.0, 0.12, cx + hw - 2, y0, front + D * 3.4); box(0x5a3a22, 1.6, 0.1, 0.1, cx + hw - 2, y0 + 1.5, front + D * 3.4);
    const head = add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat(0xe8dcc3, 0.9))); head.position.set(cx + hw - 2, y0 + 2.15, front + D * 3.4);
    box(0xd9b25a, 0.55, 0.12, 0.55, cx + hw - 2, y0 + 2.3, front + D * 3.4);
    label('ANEXO LA HUERTA', '#ecfccb', '#3f2a17', 6.6, 1.3, cx, y0 + 5.0, front + D * 0.6, 'Estación · Línea 3');
    return;
  }
}
