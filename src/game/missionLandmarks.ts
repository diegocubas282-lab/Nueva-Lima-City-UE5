import * as THREE from 'three';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;
type Ground = (x: number, z: number) => number;

/**
 * Lugares con nombre que las misiones mencionan (Óvalo Habich, Av. Perú, Evitamiento,
 * José Granda, Larco, Gamarra, Costa Verde, patio de contenedores del Callao...).
 * Cada uno tiene un letrero legible y estructura propia para que el jugador reconozca
 * el sitio al llegar. Las coordenadas coinciden con los objetivos de missions.ts.
 */

const signTexture = (lines: string[], bg: string, fg: string, border = '#ffffff') => {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(12, 12, c.width - 24, c.height - 24);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const big = lines.length === 1;
  lines.forEach((t, i) => {
    const size = big ? 118 : i === 0 ? 100 : 56;
    g.font = `bold ${size}px Arial, Helvetica, sans-serif`;
    let s = size; while (g.measureText(t).width > c.width - 90 && s > 20) { s -= 4; g.font = `bold ${s}px Arial, Helvetica, sans-serif`; }
    g.fillText(t, c.width / 2, big ? c.height / 2 : (i === 0 ? 96 : 188));
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

const steel = new THREE.MeshStandardMaterial({ color: 0x8b9096, metalness: 0.6, roughness: 0.5 });

function panel(scene: THREE.Scene, x: number, y: number, z: number, w: number, h: number, tex: THREE.Texture, rotY = 0) {
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.y = rotY; scene.add(m);
  return m;
}

/** Pórtico sobre la calzada: dos postes laterales, viga y cartel verde de carretera. */
function gantry(scene: THREE.Scene, addCollider: AddCollider, gy: Ground, cx: number, cz: number, span: number, lines: string[], tag: string, bg = '#0b6b3a') {
  const base = gy(cx, cz);
  const half = span / 2;
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8, 0.55), steel);
    post.position.set(cx + s * half, base + 4, cz); post.castShadow = true; scene.add(post);
    addCollider(cx + s * half, base + 4, cz, 0.55, 8, 0.55, tag);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 0.55, 0.5, 0.5), steel);
  beam.position.set(cx, base + 7.8, cz); scene.add(beam);
  const w = Math.min(span - 3, 15);
  panel(scene, cx, base + 6.4, cz, w, w / 4, signTexture(lines, bg, '#ffffff'));
}

/** Letrero con dos postes a nivel de peatón (parques, plazas). */
function postSign(scene: THREE.Scene, addCollider: AddCollider, gy: Ground, x: number, z: number, w: number, lines: string[], tag: string, bg: string, fg = '#ffffff', rotY = 0) {
  const base = gy(x, z);
  const cos = Math.cos(rotY), sin = Math.sin(rotY);
  for (const s of [-1, 1]) {
    const px = x + cos * s * (w / 2 - 0.3), pz = z - sin * s * (w / 2 - 0.3);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.22), steel);
    post.position.set(px, base + 1.7, pz); scene.add(post);
    addCollider(px, base + 1.7, pz, 0.3, 3.4, 0.3, tag);
  }
  panel(scene, x, base + 2.6, z, w, w / 4, signTexture(lines, bg, fg), rotY);
}

function buildHabich(scene: THREE.Scene, addCollider: AddCollider, gy: Ground) {
  // Plaza circular en la esquina suroeste del cruce Av. Evitamiento / Av. Habich.
  const cx = -28, cz = -616, base = gy(cx, cz);
  const walk = new THREE.MeshStandardMaterial({ color: 0xb8b2a4, roughness: 0.95 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9a9488, roughness: 0.9 });
  const grass = new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 1 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.3, roughness: 0.4 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5c518, metalness: 0.7, roughness: 0.3, emissive: 0x4a3b00, emissiveIntensity: 0.3 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.14, 48), walk); disc.position.set(cx, base + 0.07, cz); disc.receiveShadow = true; scene.add(disc);
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.2, 0.2, 48), grass); lawn.position.set(cx, base + 0.12, cz); scene.add(lawn);
  const curb = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.22, 8, 48), stone); curb.rotation.x = Math.PI / 2; curb.position.set(cx, base + 0.2, cz); scene.add(curb);
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4.0, 1.3, 32), stone); plinth.position.set(cx, base + 0.8, cz); plinth.castShadow = true; scene.add(plinth);
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 10, 1.5), blue); pillar.position.set(cx, base + 6.4, cz); pillar.castShadow = true; scene.add(pillar);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.28, 12, 36), gold); ring.position.set(cx, base + 9.2, cz); ring.rotation.x = Math.PI / 2 - 0.35; scene.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.2, 12, 36), gold); ring2.position.set(cx, base + 6.6, cz); ring2.rotation.x = Math.PI / 2 + 0.3; scene.add(ring2);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 4), gold); tip.position.set(cx, base + 12.2, cz); scene.add(tip);
  addCollider(cx, base + 0.8, cz, 7.6, 1.6, 7.6, 'ovalo_habich');
  addCollider(cx, base + 6, cz, 1.7, 11, 1.7, 'ovalo_habich');
  // Plaquita y letrero del óvalo, hacia la calle.
  postSign(scene, addCollider, gy, cx + 9, cz - 4.5, 8, ['ÓVALO HABICH', 'Av. Evitamiento · Av. Habich'], 'ovalo_sign', '#1e3a8a');
  // Bancas alrededor de la plaza.
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.85 });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(2, 0.45, 0.6), wood);
    b.position.set(cx + Math.cos(a) * 7.7, base + 0.4, cz + Math.sin(a) * 7.7); b.rotation.y = -a + Math.PI / 2; scene.add(b);
  }
}

function buildContainerYard(scene: THREE.Scene, addCollider: AddCollider, gy: Ground) {
  const cx = -198, zN = -610, zS = -631, w = 104;
  const base = gy(cx, (zN + zS) / 2);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, zN - zS), new THREE.MeshStandardMaterial({ color: 0x6b6f72, roughness: 0.95 }));
  slab.position.set(cx, base + 0.06, (zN + zS) / 2); slab.receiveShadow = true; scene.add(slab);
  const fence = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.5, roughness: 0.7 });
  // Reja norte con portón central de 16 m.
  for (const s of [-1, 1]) {
    const len = (w - 16) / 2;
    const fx = cx + s * (8 + len / 2);
    const f = new THREE.Mesh(new THREE.BoxGeometry(len, 2.6, 0.25), fence); f.position.set(fx, base + 1.3, zN); scene.add(f);
    addCollider(fx, base + 1.3, zN, len, 2.6, 0.25, 'port_fence');
  }
  // Rejas laterales y fondo.
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.6, zN - zS), fence); f.position.set(cx + s * w / 2, base + 1.3, (zN + zS) / 2); scene.add(f);
    addCollider(cx + s * w / 2, base + 1.3, (zN + zS) / 2, 0.25, 2.6, zN - zS, 'port_fence');
  }
  // Contenedores: hileras a lo largo del fondo (z -631..-622), vacío el centro para el combate.
  const colors = [0xb91c1c, 0x1d4ed8, 0x15803d, 0xc2410c, 0x0f766e, 0x6d28d9, 0xca8a04, 0x374151];
  const L = 12, H = 2.6, D = 2.45;
  const geo = new THREE.BoxGeometry(L, H, D);
  let n = 0;
  const stack = (x: number, z: number, levels: number) => {
    for (let k = 0; k < levels; k++) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors[(n++ * 5 + 3) % colors.length], roughness: 0.75, metalness: 0.25 }));
      m.position.set(x, base + 0.12 + H / 2 + k * H, z); m.castShadow = true; scene.add(m);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(L + 0.05, 0.12, D + 0.05), fence);
      rib.position.set(x, base + 0.12 + k * H + H - 0.05, z); scene.add(rib);
    }
    addCollider(x, base + 0.12 + (levels * H) / 2, z, L, levels * H, D, 'container');
  };
  const xsBack = [-240, -227, -214, -201, -188, -175, -162, -149];
  xsBack.forEach((x, i) => { stack(x, zS + 1.4, 1 + ((i * 7) % 3)); stack(x, zS + 4.1, 1 + ((i * 5 + 1) % 3)); });
  // Algunos bloques sueltos hacia los extremos del patio.
  stack(-244, zN - 8.5, 2); stack(-244, zN - 11.2, 1); stack(-152, zN - 8.5, 1); stack(-152, zN - 11.2, 2);
  // Dos grúas pórtico sobre las hileras del fondo.
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6, metalness: 0.3 });
  for (const gx of [-232, -166]) {
    for (const gz of [zS + 0.4, zN - 1.2]) {
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 15, 0.7), craneMat); leg.position.set(gx + s * 5.5, base + 7.5, gz); scene.add(leg);
        addCollider(gx + s * 5.5, base + 7.5, gz, 0.8, 15, 0.8, 'port_crane');
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.8, 0.8), craneMat); top.position.set(gx, base + 15, gz); scene.add(top);
    }
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, zN - zS + 0.4), craneMat); rail.position.set(gx + s * 5.5, base + 15, (zN + zS) / 2 - 0.4); scene.add(rail);
    }
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 3), steel); trolley.position.set(gx, base + 14.2, (zN + zS) / 2 - 0.4); scene.add(trolley);
  }
  // Portón y cartel de entrada.
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 7, 0.7), steel); post.position.set(cx + s * 8.6, base + 3.5, zN); scene.add(post);
    addCollider(cx + s * 8.6, base + 3.5, zN, 0.7, 7, 0.7, 'port_gate');
  }
  panel(scene, cx, base + 6.6, zN, 16, 4, signTexture(['TERMINAL PORTUARIO DEL CALLAO', 'Patio de contenedores · Acceso autorizado'], '#0f2a4a', '#ffffff', '#facc15'));
  const bar = new THREE.Mesh(new THREE.BoxGeometry(17.5, 0.5, 0.5), steel); bar.position.set(cx, base + 8.8, zN); scene.add(bar);
}

function buildCostaVerde(scene: THREE.Scene, addCollider: AddCollider, gy: Ground) {
  // Pórtico sobre el circuito de playas en el punto de las misiones (-335,-150).
  gantry(scene, addCollider, gy, -335, -150, 26, ['CIRCUITO DE PLAYAS', 'Costa Verde · Magdalena – San Miguel'], 'costa_gantry', '#0b5d8a');
  const sandY = gy(-360, -150);
  const wood = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  const red = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
  // Torre de salvavidas (puesto costero) sobre la arena.
  const tx = -358, tz = -142;
  for (const dx of [-1.3, 1.3]) for (const dz of [-1.3, 1.3]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 0.2), wood); leg.position.set(tx + dx, sandY + 1.5, tz + dz); scene.add(leg);
  }
  const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 3.4), wood); cab.position.set(tx, sandY + 4.1, tz); scene.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), red); roof.position.set(tx, sandY + 5.3, tz); scene.add(roof);
  addCollider(tx, sandY + 1.6, tz, 3, 3.2, 3, 'lifeguard_tower');
  panel(scene, tx, sandY + 4.2, tz + 1.72, 2.8, 0.7, signTexture(['SALVAVIDAS'], '#dc2626', '#ffffff'));
  // Sombrillas y sillas de playa.
  const colors = [0xef4444, 0xfacc15, 0x38bdf8, 0xf97316];
  [[-366, -158], [-372, -150], [-366, -132], [-374, -166], [-380, -140]].forEach(([x, z], i) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), wood); pole.position.set(x, sandY + 1.2, z); scene.add(pole);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.6, 0.55, 10), new THREE.MeshStandardMaterial({ color: colors[i % 4], roughness: 0.8 })); top.position.set(x, sandY + 2.5, z); scene.add(top);
  });
  // Letrero peatonal del puesto costero.
  postSign(scene, addCollider, gy, -352, -150.5, 7, ['PUESTO COSTERO', 'Circuito de Playas'], 'costa_sign', '#0b5d8a', '#ffffff', Math.PI / 2);
}

/** Comisaría PNP Lima Centro: patrulleros y agentes que crea engine.ts. */
export const POLICE_STATION = {
  x: 190, z: -97,
  cars: [[172, -82, Math.PI / 2], [181, -82, Math.PI / 2], [190, -82, Math.PI / 2]] as Array<[number, number, number]>,
  officers: [[190, -88.5], [184, -91], [198, -87]] as Array<[number, number]>,
};

/** Punto donde despierta el jugador al morir: frente a la entrada de Emergencia. */
/** Plazas de ambulancia junto a la marquesina: [x, z, ángulo]. */
export const HOSPITAL_AMBULANCES: Array<[number, number, number]> = [[176, -498, 0], [180.5, -498, 0]];
export const HOSPITAL_SPAWN = { x: 195, z: -496 } as const;

function buildHospital(scene: THREE.Scene, addCollider: AddCollider, gy: Ground) {
  const base = gy(195, -520);
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1e6fb8, roughness: 0.6 });
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.95 });
  const redM = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6, emissive: 0x450a0a, emissiveIntensity: 0.4 });
  // Bloque de Emergencia: sala de recepción hueca y transitable (x 184..206, z -523..-513).
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xcfe3ee, roughness: 0.5, metalness: 0.1 });
  const RH = 5; // altura interior
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, tag?: string) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, base + y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    if (tag) addCollider(x, base + y, z, w, h, d, tag);
    return m;
  };
  box(195, 0.08, -518, 21.6, 0.16, 9.6, floorMat);
  box(184, RH / 2, -518, 0.4, RH, 10, wallMat, 'hospital');
  box(206, RH / 2, -518, 0.4, RH, 10, wallMat, 'hospital');
  // Fachada sur con puerta central de 6 m.
  for (const s of [-1, 1]) box(195 + s * 6.5, RH / 2, -513, 8, RH, 0.4, wallMat, 'hospital');
  box(195, RH + 1.5, -513, 22, 2.6, 0.4, wallMat, 'hospital');
  box(195, RH + 0.15, -518, 22, 0.4, 10.4, wallMat); // techo
  box(195, RH + 2.9, -518, 22.2, 1.2, 10.4, blue);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff7e0 });
  for (const lx of [188, 195, 202]) box(lx, RH - 0.12, -518, 2.6, 0.1, 2.6, lampMat);
  // Mostrador de recepción, camillas, sillas de espera y cruz al fondo.
  box(195, 0.55, -520, 7, 1.1, 1.0, blue, 'hospital');
  box(195, 1.12, -520, 7.2, 0.1, 1.2, wallMat);
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
  for (const bx of [186.4, 203.6]) for (const bz of [-520, -516.8]) {
    box(bx, 0.55, bz, 1.0, 0.18, 2.0, bedMat, 'hospital');
    box(bx, 0.9, bz, 0.95, 0.12, 1.9, blue);
  }
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x1e6fb8, roughness: 0.7 });
  for (const cx of [190, 192, 198, 200]) { box(cx, 0.4, -515, 1.2, 0.8, 0.5, chairMat); }
  const crossIn = new THREE.Group();
  crossIn.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 0.1), redM)); crossIn.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.6, 0.1), redM));
  crossIn.position.set(195, base + 3.4, -522.8); scene.add(crossIn);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 10), blue); canopy.position.set(195, base + 5.6, -508); canopy.castShadow = true; scene.add(canopy);
  for (const dx of [-10, 10]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.6, 0.6), white); pil.position.set(195 + dx, base + 2.8, -503.5); scene.add(pil);
    addCollider(195 + dx, base + 2.8, -503.5, 0.7, 5.6, 0.7, 'hospital');
  }
  panel(scene, 195, base + 6.4, -503.1, 14, 2.2, signTexture(['EMERGENCIA'], '#b91c1c', '#ffffff'));
  panel(scene, 195, base + 6.4, -503.1 - 0.02, 14, 2.2, signTexture(['EMERGENCIA'], '#b91c1c', '#ffffff'), Math.PI);
  // Las ambulancias conducibles se crean desde engine.ts (HOSPITAL_AMBULANCES).
  // Acceso vehicular desde la avenida hasta la marquesina.
  const drive = new THREE.Mesh(new THREE.BoxGeometry(14, 0.1, 36), asphalt); drive.position.set(195, base + 0.05, -489); drive.receiveShadow = true; scene.add(drive);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, 34), new THREE.MeshBasicMaterial({ color: 0xf8fafc })); stripe.position.set(195, base + 0.12, -489); scene.add(stripe);
  // Letrero y cruces en la fachada sur del cuerpo principal.
  panel(scene, 170, base + 11, -522.9, 16, 4, signTexture(['HOSPITAL', 'Metropolitano · Lima Norte'], '#ffffff', '#1e6fb8', '#1e6fb8'));
  const cross = (x: number, y: number, z: number, size: number, rotY = 0) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.34, 0.3), redM));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(size * 0.34, size, 0.3), redM));
    g.position.set(x, y, z); g.rotation.y = rotY; scene.add(g);
  };
  cross(220, base + 10.5, -522.8, 5);
  cross(195, base + 9.4, -512.7, 3.6);
  // Cruz alta sobre la azotea, visible desde lejos, y helipuerto.
  cross(180, base + 19, -523.5, 7);
  cross(180, base + 19, -546.5, 7, Math.PI);
  const pad = document.createElement('canvas'); pad.width = pad.height = 256;
  const g = pad.getContext('2d')!; g.fillStyle = '#3b3f44'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#facc15'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#facc15'; g.font = 'bold 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 138);
  const padTex = new THREE.CanvasTexture(pad); padTex.colorSpace = THREE.SRGBColorSpace;
  const heli = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 0.25, 36), [new THREE.MeshStandardMaterial({ color: 0x3b3f44 }), new THREE.MeshBasicMaterial({ map: padTex }), new THREE.MeshStandardMaterial({ color: 0x3b3f44 })]);
  heli.position.set(215, base + 15.55, -535); scene.add(heli);
  // Ambulancias estacionadas bajo la marquesina (cajas simples con cruz) no se agregan:
  // los vehículos reales se crean desde engine.ts; aquí solo la estructura.
  // Carteles de orientación en la avenida.
  postSign(scene, addCollider, gy, 165, -470.5, 8, ['HOSPITAL', 'Emergencias 24 h'], 'sign_hospital', '#1e6fb8');
}

function buildPoliceStation(scene: THREE.Scene, addCollider: AddCollider, gy: Ground) {
  const cx = 190, base = gy(cx, -95);
  const wall = new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.85 });
  const green = new THREE.MeshStandardMaterial({ color: 0x1f4d36, roughness: 0.7 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xb9c0c6, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.8 });
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material, tag?: string) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, base + y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    if (tag) addCollider(x, base + y, z, w, h, d, tag);
    return m;
  };
  // Estacionamiento al frente.
  box(cx, 0.05, -82.5, 40, 0.1, 9, new THREE.MeshStandardMaterial({ color: 0x4a4f54, roughness: 0.95 }));
  // Cuerpo principal de dos pisos al fondo.
  box(cx, 4, -101, 38, 8, 14, wall, 'comisaria');
  box(cx, 8.25, -101, 39, 0.5, 15, green);
  box(cx, 5.2, -93.9, 38.2, 0.8, 0.3, green);
  const win = new THREE.MeshStandardMaterial({ color: 0x35546b, roughness: 0.2, metalness: 0.4 });
  for (let i = 0; i < 7; i++) for (const y of [2.6, 6.1]) box(cx - 15 + i * 5, y, -93.8, 2.6, 1.5, 0.12, win);
  // Recepción hueca y transitable al frente (x 180..200, z -94..-87).
  box(cx, 0.08, -90.5, 19.6, 0.16, 6.6, floorMat);
  box(cx - 10, 2.2, -90.5, 0.4, 4.4, 7, wall, 'comisaria');
  box(cx + 10, 2.2, -90.5, 0.4, 4.4, 7, wall, 'comisaria');
  for (const s2 of [-1, 1]) box(cx + s2 * 6.5, 2.2, -87, 7, 4.4, 0.4, wall, 'comisaria');
  box(cx, 3.9, -87, 20, 1.0, 0.4, wall, 'comisaria');
  box(cx, 4.55, -90.5, 20.8, 0.4, 7.4, green);
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff7e0 });
  box(cx - 4, 4.3, -90.5, 2.4, 0.08, 2.4, lamp); box(cx + 4, 4.3, -90.5, 2.4, 0.08, 2.4, lamp);
  box(cx, 0.55, -92, 6, 1.1, 0.9, green, 'comisaria');          // mostrador
  box(cx - 7.5, 0.4, -92.8, 3, 0.8, 0.7, dark);                  // banca
  // Calabozo con rejas a la derecha del fondo.
  for (let i = 0; i < 6; i++) box(cx + 14 + i * 0.9, 1.3, -93.7, 0.08, 2.6, 0.08, dark);
  // Letrero principal y escudo.
  panel(scene, cx, base + 6.2, -86.7, 16, 3.2, signTexture(['COMISARÍA', 'PNP · Lima Centro'], '#1f4d36', '#ffffff', '#d4af37'));
  panel(scene, cx, base + 6.2, -86.72, 16, 3.2, signTexture(['COMISARÍA', 'PNP · Lima Centro'], '#1f4d36', '#ffffff', '#d4af37'), Math.PI);
  // Asta con bandera del Perú.
  const poleX = 175, poleZ = -86;
  box(poleX, 5, poleZ, 0.14, 10, 0.14, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 }), 'comisaria');
  const fc = document.createElement('canvas'); fc.width = 192; fc.height = 128;
  const g = fc.getContext('2d')!; g.fillStyle = '#d91023'; g.fillRect(0, 0, 192, 128); g.fillStyle = '#ffffff'; g.fillRect(64, 0, 64, 128);
  const ft = new THREE.CanvasTexture(fc); ft.colorSpace = THREE.SRGBColorSpace;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.8), new THREE.MeshBasicMaterial({ map: ft, side: THREE.DoubleSide }));
  flag.position.set(poleX + 1.4, base + 9, poleZ); scene.add(flag);
  // Conos y barrera ligera frente al estacionamiento.
  const cone = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
  for (const x of [168, 212]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8), cone); c.position.set(x, base + 0.4, -78.5); scene.add(c); }
  postSign(scene, addCollider, gy, 214, -80.5, 6, ['COMISARÍA', 'Policía Nacional'], 'sign_comisaria', '#1f4d36');
}

export function buildMissionLandmarks(scene: THREE.Scene, addCollider: AddCollider, gy: Ground) {
  // Avenidas con pórtico: coinciden con los puntos de las misiones.
  gantry(scene, addCollider, gy, -130, -672, 26, ['AV. PERÚ', 'Sector industrial · Callao'], 'sign_peru');
  gantry(scene, addCollider, gy, 0, -562, 34, ['AV. EVITAMIENTO', 'Hacia Óvalo Habich'], 'sign_evitamiento');
  gantry(scene, addCollider, gy, 130, -548, 22, ['AV. JOSÉ GRANDA', 'San Martín de Porres'], 'sign_granda');
  gantry(scene, addCollider, gy, -130, 210, 26, ['AV. LARCO', 'Miraflores'], 'sign_larco');
  gantry(scene, addCollider, gy, 260, -84, 26, ['GAMARRA', 'Emporio comercial · La Victoria'], 'sign_gamarra', '#9a1b1b');
  postSign(scene, addCollider, gy, 62, -498, 9, ['PARQUE MAYTA CÁPAC', 'Sector Habich'], 'sign_mayta', '#14532d');
  postSign(scene, addCollider, gy, 65, -38, 9, ['PARQUE KENNEDY', 'Miraflores'], 'sign_kennedy', '#14532d');
  buildHabich(scene, addCollider, gy);
  buildContainerYard(scene, addCollider, gy);
  buildCostaVerde(scene, addCollider, gy);
  buildHospital(scene, addCollider, gy);
  buildPoliceStation(scene, addCollider, gy);
}
