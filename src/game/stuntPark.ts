import * as THREE from 'three';

/**
 * Parque de trucos: lote libre al sur de la ciudad con rampas, quarter pipes, saltos de gap y
 * una mega rampa. La geometría y la colisión salen de la MISMA función de altura (stuntHeightAt),
 * así que lo que se ve es exactamente por donde sube y salta el vehículo.
 */
export const STUNT_PARK = { x0: -112, x1: 72, z0: 385, z1: 528, cx: -20 } as const;

export function inStuntPark(x: number, z: number): boolean {
  return x > STUNT_PARK.x0 - 2 && x < STUNT_PARK.x1 + 2 && z > STUNT_PARK.z0 - 2 && z < STUNT_PARK.z1 + 2;
}

type Kind = 'kicker' | 'landing' | 'quarter' | 'box' | 'pyramid' | 'whoops';
interface Feature {
  kind: Kind;
  x: number; z: number;   // origen del tramo (inicio de la subida / centro para box y pyramid)
  yaw: number;            // 0 = sube hacia +z; π = hacia -z
  w: number;              // ancho total
  len: number;            // largo del tramo
  h: number;              // altura máxima
  deck?: number;          // cubierta plana tras el borde (quarter pipe)
  color: number;
}

const ORANGE = 0xd9822b, STEEL = 0x7c8a99, RED = 0xc2410c, TEAL = 0x2a9d8f, YELLOW = 0xe9b824, PURPLE = 0x7c5cbf;

export const STUNT_FEATURES: Feature[] = [
  // Calentamiento, cerca de la entrada
  { kind: 'kicker', x: -92, z: 408, yaw: 0, w: 8, len: 9, h: 2.2, color: ORANGE },
  { kind: 'landing', x: -92, z: 431, yaw: 0, w: 10, len: 11, h: 1.8, color: STEEL },
  { kind: 'kicker', x: -62, z: 410, yaw: 0, w: 7, len: 7, h: 1.5, color: YELLOW },
  { kind: 'box', x: -32, z: 424, yaw: 0, w: 9, len: 14, h: 1.3, color: TEAL },
  { kind: 'pyramid', x: 0, z: 424, yaw: 0, w: 14, len: 14, h: 1.8, color: PURPLE },
  { kind: 'whoops', x: 32, z: 396, yaw: 0, w: 9, len: 40, h: 0.9, color: STEEL },
  { kind: 'kicker', x: 56, z: 408, yaw: 0, w: 7, len: 8, h: 2.0, color: ORANGE },
  { kind: 'landing', x: 56, z: 430, yaw: 0, w: 9, len: 10, h: 1.6, color: STEEL },
  // Half pipe
  { kind: 'quarter', x: -78, z: 484, yaw: Math.PI, w: 22, len: 5.6, h: 3, deck: 4, color: STEEL },
  { kind: 'quarter', x: -78, z: 496, yaw: 0, w: 22, len: 5.6, h: 3, deck: 4, color: STEEL },
  // Mega rampa con gap
  { kind: 'kicker', x: -4, z: 452, yaw: 0, w: 11, len: 17, h: 6, color: RED },
  { kind: 'landing', x: -4, z: 493, yaw: 0, w: 14, len: 26, h: 5, color: RED },
  // Doble salto
  { kind: 'kicker', x: 38, z: 456, yaw: 0, w: 9, len: 11, h: 3.2, color: ORANGE },
  { kind: 'landing', x: 38, z: 483, yaw: 0, w: 11, len: 14, h: 2.6, color: STEEL },
  // Quarter pipe largo al fondo
  { kind: 'quarter', x: 38, z: 506, yaw: 0, w: 26, len: 5.6, h: 3, deck: 5, color: STEEL },
];

function featureHeight(f: Feature, x: number, z: number): number {
  const dx = x - f.x, dz = z - f.z;
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const hw = f.w / 2;
  switch (f.kind) {
    case 'kicker': {
      if (Math.abs(lx) > hw || lz < 0 || lz > f.len) return 0;
      const t = lz / f.len;
      const edge = Math.min(1, (hw - Math.abs(lx)) / 0.5);
      return f.h * Math.pow(t, 1.55) * edge;
    }
    case 'landing': {
      if (Math.abs(lx) > hw || lz < 0 || lz > f.len) return 0;
      const t = lz / f.len;
      const edge = Math.min(1, (hw - Math.abs(lx)) / 0.5);
      return f.h * Math.pow(1 - t, 1.25) * edge;
    }
    case 'quarter': {
      // Arco cóncavo de radio ~2.2h, luego cubierta plana, luego caída vertical.
      const R = f.h * 2.2;
      const arc = Math.sqrt(R * R - (R - f.h) * (R - f.h));
      const lenArc = arc;
      const deck = f.deck ?? 4;
      if (Math.abs(lx) > hw || lz < 0 || lz > lenArc + deck) return 0;
      if (lz <= lenArc) return R - Math.sqrt(Math.max(0, R * R - lz * lz));
      return f.h;
    }
    case 'box': {
      if (Math.abs(lx) > hw || Math.abs(lz) > f.len / 2 + 5) return 0;
      const top = f.len / 2 - 1.5;
      const a = Math.abs(lz);
      if (a <= top) return f.h;
      return Math.max(0, f.h * (1 - (a - top) / (5 + 1.5)));
    }
    case 'pyramid': {
      const nx = Math.abs(lx) / (f.w / 2), nz = Math.abs(lz) / (f.len / 2);
      const m = Math.max(nx, nz);
      return m >= 1 ? 0 : f.h * (1 - m);
    }
    case 'whoops': {
      if (Math.abs(lx) > hw || lz < 0 || lz > f.len) return 0;
      const period = 8;
      const phase = (lz % period) / period;
      const bump = Math.sin(phase * Math.PI);
      return f.h * bump * bump * Math.min(1, (hw - Math.abs(lx)) / 0.5);
    }
  }
}

function featureLength(f: Feature): number {
  if (f.kind === 'quarter') {
    const R = f.h * 2.2;
    return Math.sqrt(R * R - (R - f.h) * (R - f.h)) + (f.deck ?? 4);
  }
  return f.len;
}

/** Altura del terreno del parque (0 fuera de las rampas). */
export function stuntHeightAt(x: number, z: number): number {
  if (!inStuntPark(x, z)) return 0;
  let h = 0;
  for (const f of STUNT_FEATURES) {
    if (Math.abs(x - f.x) > f.w + f.len + 8 || Math.abs(z - f.z) > f.w + f.len + 8) continue;
    const v = featureHeight(f, x, z);
    if (v > h) h = v;
  }
  return h;
}

function colorAt(x: number, z: number): [number, number, number, number] {
  let best = 0, col = 0, h = 0;
  for (const f of STUNT_FEATURES) {
    const v = featureHeight(f, x, z);
    if (v > 0.002 && v >= h) { h = v; col = f.color; best = 1; }
    else if (f.kind === 'quarter' && v === 0) { /* fuera */ }
  }
  void featureLength;
  const c = new THREE.Color(col);
  return best ? [c.r, c.g, c.b, h] : [0.15, 0.16, 0.18, 0];
}

function makeLabelTexture(text: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#111827'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#facc15'; g.fillRect(0, 0, 1024, 14); g.fillRect(0, 242, 1024, 14);
  g.fillStyle = '#f8fafc'; g.font = 'bold 92px sans-serif'; g.textAlign = 'center';
  g.fillText(text, 512, 130);
  g.fillStyle = '#facc15'; g.font = 'bold 46px sans-serif';
  g.fillText(sub, 512, 200);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildStuntPark(isSoftwareGl: boolean): THREE.Group {
  const group = new THREE.Group();
  group.name = 'parque-de-trucos';
  const { x0, x1, z0, z1 } = STUNT_PARK;
  const step = isSoftwareGl ? 1 : 0.7;
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
  geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = stuntHeightAt(x, z);
    pos.setY(i, h + 0.02);
    const [r, g, b, hh] = colorAt(x, z);
    // Franjas pintadas: líneas amarillas cada 3 m en el suelo y bordes más claros en rampas
    const stripe = hh === 0 && (Math.abs((z - z0) % 24) < 0.18 || Math.abs((x - x0) % 30) < 0.18) ? 1 : 0;
    const shade = 0.92 + 0.08 * Math.sin(x * 0.9) * Math.sin(z * 0.9) + (hh > 0 ? Math.min(0.12, hh * 0.02) : 0);
    colors[i * 3] = stripe ? 0.75 : r * shade * 0.8;
    colors[i * 3 + 1] = stripe ? 0.55 : g * shade * 0.8;
    colors[i * 3 + 2] = stripe ? 0.04 : b * shade * 0.8;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }));
  ground.receiveShadow = true;
  ground.name = 'parque-trucos-suelo';
  group.add(ground);

  // Explanada que rodea el parque (evita ver el vacío más allá del borde sur de la ciudad)
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(760, 260), new THREE.MeshStandardMaterial({ color: 0x59605c, roughness: 1 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(90, -0.06, 385 + 130);
  apron.receiveShadow = true;
  group.add(apron);

  // Pórtico de entrada con letrero
  const gx = STUNT_PARK.cx, gz = z0 + 7;
  const postMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.6, metalness: 0.5 });
  for (const sx of [-9, 9]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.5, 0.6), postMat);
    p.position.set(gx + sx, 3.75, gz);
    p.castShadow = true;
    group.add(p);
  }
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(18.6, 4.6),
    new THREE.MeshBasicMaterial({ map: makeLabelTexture('MOTO PARK', 'ZONA DE TRUCOS · NUEVA LIMA') })
  );
  sign.position.set(gx, 6.2, gz - 0.35);
  sign.rotation.y = Math.PI;
  group.add(sign);
  const sign2 = sign.clone();
  sign2.position.z = gz + 0.35;
  sign2.rotation.y = 0;
  group.add(sign2);

  // Postes de luz con cabezal emisivo (sin luces reales: costo cero)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.7 });
  const poles: Array<[number, number]> = [[-105, 392], [-105, 460], [-105, 520], [65, 392], [65, 460], [65, 520], [-20, 520], [-45, 392], [10, 392]];
  for (const [px, pz] of poles) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 9, 8), poleMat);
    pole.position.set(px, 4.5, pz);
    group.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 0.7), headMat);
    head.position.set(px, 9.1, pz);
    group.add(head);
  }

  // Barreras de llantas y conos en los bordes y delante de los obstáculos
  const tireGeo = new THREE.TorusGeometry(0.42, 0.18, 8, 14);
  tireGeo.rotateX(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
  const tireSpots: Array<[number, number]> = [];
  for (let x = x0 + 2; x <= x1 - 2; x += 1.2) tireSpots.push([x, z1 - 1]);
  for (let z = z0 + 14; z <= z1 - 3; z += 1.2) { tireSpots.push([x0 + 1, z]); tireSpots.push([x1 - 1, z]); }
  const tires = new THREE.InstancedMesh(tireGeo, tireMat, tireSpots.length * 2);
  const m4 = new THREE.Matrix4();
  let ti = 0;
  for (const [x, z] of tireSpots) for (let k = 0; k < 2; k++) {
    m4.makeTranslation(x, 0.18 + k * 0.36, z);
    tires.setMatrixAt(ti++, m4);
  }
  tires.castShadow = true;
  group.add(tires);

  const coneGeo = new THREE.ConeGeometry(0.22, 0.6, 8);
  coneGeo.translate(0, 0.3, 0);
  const cones = new THREE.InstancedMesh(coneGeo, new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }), 40);
  let ci = 0;
  for (let i = 0; i < 10; i++) {
    for (const [cxp, czp] of [[-113 + 0, 0], [0, 0]] as Array<[number, number]>) void cxp, void czp;
  }
  for (let i = -3; i <= 3; i++) {
    m4.makeTranslation(gx + i * 2.4, 0, z0 + 3); cones.setMatrixAt(ci++, m4);
  }
  cones.count = ci;
  group.add(cones);

  // Banderines a lo largo del acceso
  const flagColors = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6];
  const flags = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.7, 0.45), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 60);
  let fi = 0;
  for (let i = 0; i < 60; i++) {
    const x = x0 + 4 + i * ((x1 - x0 - 8) / 59);
    m4.makeTranslation(x, 6.5 + Math.sin(i * 0.7) * 0.15, z0 + 12);
    flags.setMatrixAt(fi, m4);
    flags.setColorAt(fi, new THREE.Color(flagColors[i % 4]));
    fi++;
  }
  group.add(flags);
  const wire = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 8, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0x111827 }));
  wire.position.set((x0 + x1) / 2, 6.7, z0 + 12);
  group.add(wire);
  for (const sx of [x0 + 4, x1 - 4]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 7, 8), poleMat);
    p.position.set(sx, 3.5, z0 + 12);
    group.add(p);
  }

  return group;
}
