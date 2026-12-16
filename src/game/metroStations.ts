import * as THREE from 'three';
import { addSeat } from './seats';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

export interface MetroStationInfo { x: number; z: number; sz: number; entranceX: number; elevated: boolean; name: string; line: 1 | 2 }

const LINE_COLOR: Record<number, { hex: number; css: string }> = {
  1: { hex: 0x1d4ed8, css: '#1d4ed8' },
  2: { hex: 0xf97316, css: '#f97316' },
};

const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: number, rough = 0.7, metal = 0, emissive = 0, ei = 0) => {
  const k = `${c}|${rough}|${metal}|${emissive}|${ei}`;
  let m = mats.get(k);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei }); mats.set(k, m); }
  return m;
};

const stationSignTex = (name: string, line: number, css: string, sub: string) => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8fafc'; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = css; g.fillRect(0, 0, 1024, 26); g.fillRect(0, 230, 1024, 26);
  // insignia de línea
  g.beginPath(); g.arc(128, 128, 82, 0, Math.PI * 2); g.fillStyle = css; g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 110px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(line), 128, 136);
  g.fillStyle = '#0f172a'; g.textAlign = 'left';
  g.font = 'bold 92px sans-serif'; g.fillText(name, 250, 110, 740);
  g.fillStyle = '#475569'; g.font = '600 40px sans-serif'; g.fillText(sub, 252, 182, 740);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};

const ledTex = (lines: string[], css: string) => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#05070d'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = css; g.fillRect(0, 0, 14, 128);
  g.fillStyle = '#fbbf24'; g.font = 'bold 40px monospace'; g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, 30, 34 + i * 56, 470));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

const logoTex = (css: string) => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8fafc'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = css; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.fill();
  g.fillStyle = css; g.font = 'bold 190px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('M', 128, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
};

/** Identidad visual de las estaciones de la L1 (elevada, azul) y L2 (subterránea, naranja). */
export function decorateMetroStation(scene: THREE.Scene, addCollider: AddCollider, s: MetroStationInfo) {
  const col = LINE_COLOR[s.line];
  const add = <T extends THREE.Object3D>(o: T, cast = true) => { (o as any).castShadow = cast; scene.add(o); return o; };
  const box = (c: number, w: number, h: number, d: number, x: number, yBase: number, z: number, solid = '', rough = 0.7, metal = 0, em = 0, ei = 0) => {
    const m = add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c, rough, metal, em, ei)));
    m.position.set(x, yBase + h / 2, z);
    if (solid) addCollider(x, yBase + h / 2, z, w, h, d, solid);
    return m;
  };
  const plane = (tex: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0, emissive = 0.9) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: emissive, roughness: 0.5 }));
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
  };
  const sub = s.elevated ? 'Línea 1 · Andén elevado' : 'Línea 2 · Andén subterráneo';

  // ---------- Entrada de superficie ----------
  const ex = s.entranceX, ez = s.sz;
  // Faja de color de la línea sobre el techo + aleros
  box(col.hex, 13.2, 0.28, 0.35, ex, 3.95, ez - 4.6, '', 0.5);
  box(col.hex, 13.2, 0.28, 0.35, ex, 3.95, ez + 4.6, '', 0.5);
  // Pórtico con letrero grande
  for (const dz of [-1, 1]) box(0x334155, 0.35, 4.6, 0.35, ex - 6.2, 0, ez + dz * 4.2, '', 0.5, 0.5);
  const gate = plane(stationSignTex(s.name, s.line, col.css, sub), 7.6, 1.9, ex, 5.3, ez - 4.55);
  plane(stationSignTex(s.name, s.line, col.css, sub), 7.6, 1.9, ex, 5.3, ez + 4.55, Math.PI);
  void gate;
  box(0x1e293b, 7.8, 0.16, 0.12, ex, 6.3, ez - 4.55, '', 0.5, 0.6);
  box(0x1e293b, 7.8, 0.16, 0.12, ex, 4.3, ez - 4.55, '', 0.5, 0.6);
  // Tótem "M" iluminado
  box(0x1e293b, 0.5, 5.2, 0.5, ex + 7.4, 0, ez - 5.6, 'metro_totem', 0.4, 0.6);
  const logo = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.7, 0.25), new THREE.MeshBasicMaterial({ map: logoTex(col.css) }));
  logo.position.set(ex + 7.4, 5.9, ez - 5.6); logo.rotation.y = Math.PI / 4; scene.add(logo);
  box(col.hex, 0.9, 0.12, 0.9, ex + 7.4, 5.2, ez - 5.6, '', 0.5);
  // Maquinas de boletos / recarga (junto a la entrada)
  for (const dz of [-2.2, 2.2]) {
    box(0x0f172a, 0.7, 1.7, 0.6, ex + 4.4, 0.35, ez + dz, '', 0.4, 0.5);
    box(col.hex, 0.72, 0.25, 0.62, ex + 4.4, 1.8, ez + dz, '', 0.5);
    plane(ledTex(['RECARGA', 'TARJETA'], col.css), 0.6, 0.3, ex + 4.05, 1.25, ez + dz, -Math.PI / 2, 0.8);
  }
  // Maceteros y bicicletero afuera
  for (const dz of [-6.2, 6.2]) {
    box(0x78716c, 1.1, 0.7, 1.1, ex - 2, 0, ez + dz, 'metro_planter', 0.9);
    const bush = add(new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), mat(0x2f7d32, 0.95)));
    bush.position.set(ex - 2, 1.25, ez + dz); bush.scale.y = 0.8;
  }
  for (let i = 0; i < 5; i++) {
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 6, 12, Math.PI), mat(0x94a3b8, 0.3, 0.8)));
    ring.position.set(ex + 3 + i * 0.7, 0.35, ez + 7.3); ring.rotation.y = Math.PI / 2;
  }
  // Panel publicitario lateral iluminado
  box(0x0f172a, 0.2, 2.3, 3.2, ex + 8.6, 0.5, ez + 1, 'metro_adpanel', 0.5, 0.4);
  const ad = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.0), new THREE.MeshBasicMaterial({ map: ledTex(['METRO DE LIMA', `LÍNEA ${s.line} · c/4 min`], col.css) }));
  ad.position.set(ex + 8.72, 1.65, ez + 1); ad.rotation.y = Math.PI / 2; scene.add(ad);

  if (s.elevated) {
    // ---------- Andén elevado: bóveda + mobiliario ----------
    const x = s.x, z = s.z, py = 15.8;
    // Bóveda translúcida de acero sobre la marquesina
    const vault = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 12, 28, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xbfe9ee, transparent: true, opacity: 0.38, roughness: 0.15, metalness: 0.2, side: THREE.DoubleSide }));
    vault.scale.set(13.4, 2.8, 1);
    vault.position.set(x, 20.55, z); scene.add(vault);
    // Costillas de acero
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 28, Math.PI), mat(0x334155, 0.4, 0.7));
      rib.scale.set(13.4, 2.8, 1); rib.position.set(x, 20.55, z + i * 2.9); scene.add(rib);
    }
    // Cartel de estación colgante (visible desde ambas vías)
    for (const dz of [-1, 1]) plane(stationSignTex(s.name, s.line, col.css, 'Andén elevado'), 7.4, 1.85, x, 19.2, z + dz * 6.05, dz > 0 ? 0 : Math.PI);
    // Pantallas LED con próximo tren
    for (const side of [-1, 1]) {
      box(0x0f172a, 0.12, 0.7, 2.0, x + side * 11.9, 18.55, z + 3.4, '', 0.4, 0.5);
      const led = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), new THREE.MeshBasicMaterial({ map: ledTex([`L${s.line} ${side > 0 ? 'NORTE' : 'SUR'}`, 'PRÓX. 2 min'], col.css) }));
      led.position.set(x + side * (11.9 - 0.07), 18.55 + 0.35, z + 3.4); led.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(led);
    }
    // Respaldos de las bancas, basureros, publicidad y cámaras
    for (const side of [-1, 1]) {
      box(0x334155, 5.2, 0.55, 0.1, x + side * 9.1, py + 0.5, z + 0.5 * side, '', 0.5, 0.45);
      box(0x1f2937, 0.5, 0.8, 0.5, x + side * 10.7, py, z - 3.5, 'metro_bin', 0.6, 0.3);
      box(col.hex, 0.52, 0.12, 0.52, x + side * 10.7, py + 0.8, z - 3.5, '', 0.5);
      box(0x0f172a, 0.18, 2.1, 2.6, x + side * 12.6, py, z - 1.0, '', 0.5, 0.4);
      const ad2 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.8), new THREE.MeshBasicMaterial({ map: ledTex(['MIRAFLORES', 'CIUDAD 24h'], col.css) }));
      ad2.position.set(x + side * 12.48, py + 1.15, z - 1.0); ad2.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; scene.add(ad2);
      // Franja podotáctil de seguridad junto a la línea amarilla
      const tact = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 29), mat(0xd4a017, 0.95));
      tact.position.set(x + side * 3.85, 15.82, z); scene.add(tact);
      // Poste con cámara
      box(0x1f2937, 0.1, 1.5, 0.1, x + side * 12.2, 18.1, z + 5.0, '', 0.5, 0.5);
      box(0x0b0f14, 0.35, 0.18, 0.18, x + side * 12.2, 19.5, z + 5.0, '', 0.4, 0.5);
    }
    // Zócalo de color de la línea en la marquesina
    box(col.hex, 27.2, 0.3, 0.2, x, 20.1, z - 6.0, '', 0.5);
    box(col.hex, 27.2, 0.3, 0.2, x, 20.1, z + 6.0, '', 0.5);
    // Luces fluorescentes bajo la marquesina
    for (const dx of [-8, 0, 8]) box(0xfff4d6, 2.6, 0.06, 0.25, x + dx, 20.1, z, '', 0.3, 0, 0xfff4d6, 1.2);
  } else {
    // ---------- Andén subterráneo: muros de azulejo, bóvedas y señalética ----------
    buildUndergroundShell(scene, addCollider, s);
    const x = s.x, z = s.z, py = -12.2;
    // Muro de azulejo del lado oeste (el este queda libre para la escalera)
    box(0xe7edf0, 0.2, 4.0, 29, x - 16.4, py, z, '', 0.35);
    box(col.hex, 0.24, 0.5, 29, x - 16.3, py + 1.1, z, '', 0.5);
    for (let i = -3; i <= 3; i++) box(0xcbd5e1, 0.06, 4.0, 0.08, x - 16.28, py, z + i * 4, '', 0.4);
    // Nombre de estación repetido en el muro
    for (const dz of [-9, 0, 9]) plane(stationSignTex(s.name, s.line, col.css, 'Línea 2'), 4.8, 1.2, x - 16.25, py + 2.9, z + dz, Math.PI / 2);
    // Vigas de techo con luz
    for (let i = -3; i <= 3; i++) {
      box(0x374151, 30, 0.3, 0.5, x, -7.6, z + i * 4, '', 0.6, 0.4);
      box(0xfff4d6, 2.4, 0.05, 0.3, x - 6, -7.78, z + i * 4, '', 0.3, 0, 0xfff4d6, 1.3);
      box(0xfff4d6, 2.4, 0.05, 0.3, x + 6, -7.78, z + i * 4, '', 0.3, 0, 0xfff4d6, 1.3);
    }
    // Columnas forradas con bandas de color y pantallas LED
    for (const dz of [-10, -3.5, 3.5, 10]) {
      box(0xdbe4ea, 0.9, 4.6, 0.9, x - 11, py, z + dz, 'metro_l2_column', 0.4);
      box(col.hex, 0.94, 0.4, 0.94, x - 11, py + 1.6, z + dz, '', 0.5);
    }
    for (const dz of [-6.8, 6.8]) {
      box(0x0f172a, 2.1, 0.75, 0.12, x - 11, -8.7, z + dz, '', 0.4, 0.5);
      const led = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.62), new THREE.MeshBasicMaterial({ map: ledTex([`L${s.line} → ${s.name.slice(0, 14).toUpperCase()}`, 'PRÓX. 3 min'], col.css) }));
      led.position.set(x - 11, -8.7, z + dz + 0.07); scene.add(led);
    }
    // Bancas con respaldo, basureros, máquinas y mapa de la red
    for (const dz of [-6, 6]) {
      box(0x475569, 0.7, 0.5, 4.2, x - 13.5, py, z + dz, 'metro_l2_bench', 0.5, 0.3);
      box(0x475569, 0.1, 0.55, 4.2, x - 13.9, py + 0.5, z + dz, '', 0.5, 0.3);
      for (const o of [-1.2, 1.2]) addSeat(scene, x - 13.4, py, z + dz + o, Math.PI / 2, 'Banca · Metro');
    }
    box(0x1f2937, 0.5, 0.8, 0.5, x - 13.5, py, z + 0.5, 'metro_bin', 0.6, 0.3);
    box(0x0f172a, 0.6, 1.8, 0.7, x - 12.8, py, z - 11.5, 'metro_ticket_machine', 0.4, 0.5);
    box(col.hex, 0.62, 0.25, 0.72, x - 12.8, py + 1.8, z - 11.5, '', 0.5);
    const netMap = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.6), new THREE.MeshBasicMaterial({ map: ledTex(['RED METRO LIMA', 'L1 · L2 · L3 SIERRA'], col.css) }));
    netMap.position.set(x - 16.26, py + 1.6, z + 4.5); netMap.rotation.y = Math.PI / 2; scene.add(netMap);
    // Franja podotáctil
    for (const side of [-1, 1]) {
      const tact = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 29), mat(0xd4a017, 0.95));
      tact.position.set(x + side * 6.4, py + 0.03, z); scene.add(tact);
    }
  }
}

/**
 * Recinto cerrado del andén subterráneo L2: techo, muros y cierres con colisión,
 * y túnel de escalera con paredes y techo inclinado. Solo hay dos pasos: la escalera
 * (x=147) y, en Estación Central, el pasillo de combinación con la L3.
 */
function buildUndergroundShell(scene: THREE.Scene, addCollider: AddCollider, s: MetroStationInfo) {
  const wallMat = mat(0xcfd6da, 0.7);
  const ceilMat = mat(0x56606b, 0.85);
  const central = s.z === -320;
  const x = s.x, stz = s.sz;
  const zMin = central ? s.z - 23 : s.z - 17;
  const zMax = s.z + 17;
  const FLOOR = -12.2, H = 5.0, CY = FLOOR + H / 2;
  const wall = (cx: number, cz: number, w: number, d: number, tag: string) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wallMat);
    m.position.set(cx, CY, cz); m.receiveShadow = true; scene.add(m);
    addCollider(cx, CY, cz, w, H, d, tag);
  };
  // Techo del andén
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(34.8, 0.4, zMax - zMin + 0.8), ceilMat);
  ceil.position.set(x, FLOOR + H + 0.2, (zMin + zMax) / 2); scene.add(ceil);
  // Muro oeste completo
  wall(x - 17.2, (zMin + zMax) / 2, 0.4, zMax - zMin + 0.8, 'metro_l2_west_wall');
  // Cierres norte y sur (el norte de Central deja pasar el pasillo L2/L3)
  wall(central ? x - 2.6 : x, zMax + 0.2, central ? 29.6 : 34.8, 0.4, 'metro_l2_end_wall');
  wall(x, zMin - 0.2, 34.8, 0.4, 'metro_l2_end_wall');
  // Muro este con vanos: escalera (siempre) y pasillo de combinación (Central)
  const openings: Array<[number, number]> = [[stz - 2.9, stz + 2.9]];
  if (central) openings.push([-308.6, -301.4]);
  openings.sort((a, b) => a[0] - b[0]);
  let cursor = zMin;
  for (const [a, b] of [...openings, [zMax, zMax] as [number, number]]) {
    if (a > cursor + 0.1) wall(x + 17.2, (cursor + a) / 2, 0.4, a - cursor, 'metro_l2_east_wall');
    cursor = Math.max(cursor, b);
  }
  // Dintel sobre los vanos (se ve el techo continuo)
  for (const [a, b] of openings) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.0, b - a), wallMat);
    lintel.position.set(x + 17.2, FLOOR + H - 0.5, (a + b) / 2); scene.add(lintel);
  }
  // Túnel de la escalera: paredes con colisión y techo escalonado, recortados al nivel de la calle
  const run = 19, rise = 12.15, x0 = x + 17;
  for (const side of [-1, 1]) addCollider(x0 + run / 2, FLOOR + rise / 2, stz + side * 2.75, run + 0.4, rise + 2, 0.3, 'metro_l2_stair_wall');
  const N = 19;
  for (let i = 0; i < N; i++) {
    const cx = x0 + i + 0.5;
    const yc = FLOOR + 0.05 + rise * ((i + 0.5) / N);
    const bottom = yc - 0.4;
    const top = Math.min(yc + 3.4, -0.08);
    if (top - bottom > 0.3) for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.02, top - bottom, 0.3), wallMat);
      w.position.set(cx, (top + bottom) / 2, stz + side * 2.75); scene.add(w);
    }
    if (yc + 3.4 < -0.4) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.3, 5.8), ceilMat);
      r.position.set(cx, yc + 3.4, stz); scene.add(r);
      if (i % 4 === 2) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.4), mat(0xfff4d6, 0.3, 0, 0xfff4d6, 1.3));
        l.position.set(cx, yc + 3.2, stz); scene.add(l);
      }
    }
  }
}
