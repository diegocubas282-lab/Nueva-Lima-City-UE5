import * as THREE from 'three';

/** Zona de cerros al este de la ciudad, con carreteras curvas. */
export const HILLS_MIN_X = 490;
export const HILLS_MAX_X = 1900;
export const HILLS_MIN_Z = -890;
export const HILLS_MAX_Z = 430;
const BASE_Y = 14;
const CELL = 6;

type Pt = [number, number];

function spline(points: Pt[], closed: boolean, step: number): Pt[] {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    closed,
    'centripetal'
  );
  const n = Math.ceil(curve.getLength() / step);
  const out = curve.getSpacedPoints(n).map((p): Pt => [p.x, p.z]);
  if (closed) out.pop();
  return out;
}

export const HILL_LOOP: Pt[] = spline(
  [
    [640, -195], [780, -440], [1050, -760], [1450, -800], [1780, -560], [1650, -200],
    [1820, 150], [1500, 360], [1150, 170], [880, 360], [660, 195], [770, 0],
  ],
  true,
  24
);

function nearestLoopIndex([x, z]: Pt): number {
  let best = 0;
  HILL_LOOP.forEach(([px, pz], i) => {
    if (Math.hypot(px - x, pz - z) < Math.hypot(HILL_LOOP[best][0] - x, HILL_LOOP[best][1] - z)) best = i;
  });
  return best;
}

/** Accesos desde las avenidas z = -195 y z = 195. */
export const HILL_LINKS = ([[-195, 640], [195, 660]] as Pt[]).map(([z, x]) => {
  const loopIndex = nearestLoopIndex([x, z]);
  const [ex, ez] = HILL_LOOP[loopIndex];
  const points: Pt[] = [];
  for (let px = 414; px < ex - 12; px += 24) {
    const t = THREE.MathUtils.clamp((px - 500) / (ex - 500), 0, 1);
    points.push([px, THREE.MathUtils.lerp(z, ez, t)]);
  }
  return { cityZ: z, loopIndex, points };
});

// Entradas exteriores: las carreteras no cruzan las plazas ni las iglesias.
export const HILL_VILLAGE_GATES = [
  { name: 'Pueblo San Pedro de los Cerros', x: 990, z: -390, gateX: 930, gateZ: -435 },
  { name: 'Villa Santa Rosa', x: 1440, z: -200, gateX: 1500, gateZ: -200 },
  { name: 'Anexo La Huerta', x: 1200, z: -40, gateX: 1200, gateZ: 20 },
] as const;

export const HILL_VILLAGE_LINKS = HILL_VILLAGE_GATES.map((village) => {
  const loopIndex = nearestLoopIndex([village.gateX, village.gateZ]);
  const [sx, sz] = HILL_LOOP[loopIndex];
  const dx = village.gateX - sx;
  const dz = village.gateZ - sz;
  const length = Math.hypot(dx, dz) || 1;
  const middleX = (sx + village.gateX) * 0.5 - (dz / length) * 14;
  const middleZ = (sz + village.gateZ) * 0.5 + (dx / length) * 14;
  const curve = new THREE.CatmullRomCurve3(
    [[sx, sz], [middleX, middleZ], [village.gateX, village.gateZ]].map(
      ([x, z]) => new THREE.Vector3(x, 0, z)
    ),
    false,
    'centripetal'
  );
  const points = curve.getSpacedPoints(Math.max(8, Math.ceil(curve.getLength() / 14)))
    .map((point): Pt => [point.x, point.z]);
  return { ...village, loopIndex, points };
});

// Calles interiores cortas: conectan cada pórtico con el borde de su plaza
// sin atravesar el centro ni cortar entre edificios.
export const HILL_VILLAGE_STREETS: Pt[][] = HILL_VILLAGE_GATES.map((village) => {
  const endX = village.gateX + (village.x - village.gateX) * 0.55;
  const endZ = village.gateZ + (village.z - village.gateZ) * 0.55;
  const curve = new THREE.CatmullRomCurve3(
    [[village.gateX, village.gateZ], [(village.gateX + endX) * 0.5, (village.gateZ + endZ) * 0.5], [endX, endZ]]
      .map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal'
  );
  return curve.getSpacedPoints(Math.max(4, Math.ceil(curve.getLength() / 8)))
    .map((point): Pt => [point.x, point.z]);
});

// Relieve seco y quebrado de la sierra central: lomas amplias, quebradas y crestas.
const rawHills = (x: number, z: number) =>
  28 + 24 * Math.sin(x * 0.0063 + 1.3) * Math.cos(z * 0.0071) +
  13 * Math.sin(x * 0.014 + z * 0.012) + 8 * Math.cos(z * 0.024 - x * 0.011);

const fadeIn = (x: number) => THREE.MathUtils.smoothstep(x, HILLS_MIN_X, HILLS_MIN_X + 130);
const roadHeight = (x: number, z: number) => BASE_Y + fadeIn(x) * (rawHills(x, z) + mountainRise(x, z));

// Muestras finas de todas las carreteras para aplanar el terreno bajo ellas
const roadSamples: Pt[] = [];
function sampleLine(line: Pt[]) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i];
    const [bx, bz] = line[i + 1];
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
    for (let s = 0; s < n; s++) roadSamples.push([ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n]);
  }
}
sampleLine([...HILL_LOOP, HILL_LOOP[0]]);
HILL_LINKS.forEach((l) => sampleLine([[405, l.cityZ], ...l.points, HILL_LOOP[l.loopIndex]]));
HILL_VILLAGE_LINKS.forEach((link) => sampleLine(link.points));
HILL_VILLAGE_STREETS.forEach((street) => sampleLine(street));

/** Gran cerro andino al este de Lima, también origen elevado del río. */
export const MOUNTAIN = { x: 640, z: -380, radius: 285, height: 245 };
const peak = (x: number, z: number, cx: number, cz: number, radius: number, height: number) =>
  height * Math.pow(Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius), 1.35);
const mountainRise = (x: number, z: number) =>
  peak(x, z, MOUNTAIN.x, MOUNTAIN.z, MOUNTAIN.radius, MOUNTAIN.height) +
  peak(x, z, 1120, -650, 360, 205) +
  peak(x, z, 1510, -245, 330, 175) +
  peak(x, z, 1690, 175, 300, 150);

const cols = Math.ceil((HILLS_MAX_X - HILLS_MIN_X) / CELL) + 1;
const rows = Math.ceil((HILLS_MAX_Z - HILLS_MIN_Z) / CELL) + 1;
const roadDist = new Float32Array(cols * rows).fill(1e9);
const roadY = new Float32Array(cols * rows);
const REACH = 58;
for (const [sx, sz] of roadSamples) {
  const y = roadHeight(sx, sz);
  const c0 = Math.max(0, Math.floor((sx - REACH - HILLS_MIN_X) / CELL));
  const c1 = Math.min(cols - 1, Math.ceil((sx + REACH - HILLS_MIN_X) / CELL));
  const r0 = Math.max(0, Math.floor((sz - REACH - HILLS_MIN_Z) / CELL));
  const r1 = Math.min(rows - 1, Math.ceil((sz + REACH - HILLS_MIN_Z) / CELL));
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const i = r * cols + c;
      const d = Math.hypot(HILLS_MIN_X + c * CELL - sx, HILLS_MIN_Z + r * CELL - sz);
      if (d < roadDist[i]) {
        roadDist[i] = d;
        roadY[i] = y;
      }
    }
  }
}

const heights = new Float32Array(cols * rows);
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    const x = HILLS_MIN_X + c * CELL;
    const z = HILLS_MIN_Z + r * CELL;
    const natural = BASE_Y + fadeIn(x) * (rawHills(x, z) + mountainRise(x, z));
    const blend = THREE.MathUtils.smoothstep(roadDist[i], 15, REACH);
    heights[i] = roadDist[i] > REACH ? natural : THREE.MathUtils.lerp(roadY[i], natural, blend);
  }
}

// Terraza de cada pueblo: la plaza, los adoquines y los puestos se apoyan sobre un plano nivelado que se
// funde con la ladera. Sin esto la malla del cerro asomaba entre los paños de la plaza en las pendientes.
const VILLAGE_TERRACE = { hw: 33, hd: 30, blend: 18 };
for (const v of HILL_VILLAGE_GATES) {
  const sampleAt = (x: number, z: number) => {
    const c = THREE.MathUtils.clamp(Math.round((x - HILLS_MIN_X) / CELL), 0, cols - 1);
    const r = THREE.MathUtils.clamp(Math.round((z - HILLS_MIN_Z) / CELL), 0, rows - 1);
    return heights[r * cols + c];
  };
  let sum = 0; let n = 0;
  for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) { sum += sampleAt(v.x + ix * 20, v.z + iz * 18); n++; }
  const y = sum / n;
  const reachX = VILLAGE_TERRACE.hw + VILLAGE_TERRACE.blend; const reachZ = VILLAGE_TERRACE.hd + VILLAGE_TERRACE.blend;
  const c0 = Math.max(0, Math.floor((v.x - reachX - HILLS_MIN_X) / CELL)); const c1 = Math.min(cols - 1, Math.ceil((v.x + reachX - HILLS_MIN_X) / CELL));
  const r0 = Math.max(0, Math.floor((v.z - reachZ - HILLS_MIN_Z) / CELL)); const r1 = Math.min(rows - 1, Math.ceil((v.z + reachZ - HILLS_MIN_Z) / CELL));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const x = HILLS_MIN_X + c * CELL; const z = HILLS_MIN_Z + r * CELL;
    const dx = Math.max(Math.abs(x - v.x) - VILLAGE_TERRACE.hw, 0);
    const dz = Math.max(Math.abs(z - v.z) - VILLAGE_TERRACE.hd, 0);
    const d = Math.hypot(dx, dz);
    if (d >= VILLAGE_TERRACE.blend) continue;
    const t = d / VILLAGE_TERRACE.blend;
    const w = 1 - t * t * (3 - 2 * t);
    const i = r * cols + c;
    heights[i] = heights[i] + (y - heights[i]) * w;
  }
}

/** Pozos de acceso (escalera helicoidal) del Metro L3 en la sierra: lejos de la pista y sobre una terraza nivelada. */
export const SIERRA_SHAFTS: Record<number, { x: number; z: number }> = {
  2: { x: 792, z: -592 },
  3: { x: 1505, z: -257 },
  4: { x: 1137, z: 132 },
};
export const SHAFT_TERRACE = { flat: 22, blend: 8 };
/** Semilado del recorte cuadrado de la malla del cerro bajo el pabellón de cada pozo. */
export const SHAFT_HOLE_HALF = 8.9;
for (const sh of Object.values(SIERRA_SHAFTS)) {
  const sampleAt = (x: number, z: number) => {
    const c = THREE.MathUtils.clamp(Math.round((x - HILLS_MIN_X) / CELL), 0, cols - 1);
    const r = THREE.MathUtils.clamp(Math.round((z - HILLS_MIN_Z) / CELL), 0, rows - 1);
    return heights[r * cols + c];
  };
  let sum = 0; let n = 0;
  for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) { sum += sampleAt(sh.x + ix * 8, sh.z + iz * 8); n++; }
  const y = sum / n;
  const reach = SHAFT_TERRACE.flat + SHAFT_TERRACE.blend;
  const c0 = Math.max(0, Math.floor((sh.x - reach - HILLS_MIN_X) / CELL)); const c1 = Math.min(cols - 1, Math.ceil((sh.x + reach - HILLS_MIN_X) / CELL));
  const r0 = Math.max(0, Math.floor((sh.z - reach - HILLS_MIN_Z) / CELL)); const r1 = Math.min(rows - 1, Math.ceil((sh.z + reach - HILLS_MIN_Z) / CELL));
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const d = Math.max(Math.hypot(HILLS_MIN_X + c * CELL - sh.x, HILLS_MIN_Z + r * CELL - sh.z) - SHAFT_TERRACE.flat, 0);
    if (d >= SHAFT_TERRACE.blend) continue;
    const t = d / SHAFT_TERRACE.blend;
    const w = 1 - t * t * (3 - 2 * t);
    const i = r * cols + c;
    heights[i] = heights[i] + (y - heights[i]) * w;
  }
}

export function roadDistanceAt(x: number, z: number): number {
  const c = THREE.MathUtils.clamp(Math.round((x - HILLS_MIN_X) / CELL), 0, cols - 1);
  const r = THREE.MathUtils.clamp(Math.round((z - HILLS_MIN_Z) / CELL), 0, rows - 1);
  return roadDist[r * cols + c];
}

export function hillHeightAt(x: number, z: number): number {
  const fx = THREE.MathUtils.clamp((x - HILLS_MIN_X) / CELL, 0, cols - 1.001);
  const fz = THREE.MathUtils.clamp((z - HILLS_MIN_Z) / CELL, 0, rows - 1.001);
  const c = Math.floor(fx);
  const r = Math.floor(fz);
  const tx = fx - c;
  const tz = fz - r;
  const i = r * cols + c;
  const a = heights[i] + (heights[i + 1] - heights[i]) * tx;
  const b = heights[i + cols] + (heights[i + cols + 1] - heights[i + cols]) * tx;
  return a + (b - a) * tz;
}

export function buildHills(
  scene: THREE.Scene,
  groundTexture: THREE.Texture,
  heightAt: (x: number, z: number) => number,
  roadTexture?: THREE.Texture
): THREE.MeshStandardMaterial {
  const w = (cols - 1) * CELL;
  const d = (rows - 1) * CELL;
  const geo = new THREE.PlaneGeometry(w, d, cols - 1, rows - 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(HILLS_MIN_X + w / 2, 0, HILLS_MIN_Z + d / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    uv.setXY(i, pos.getX(i) / 18, pos.getZ(i) / 18);
  }
  // Recorte de los pozos del metro: las celdas que tocan el pabellón se quitan; la plaza de la estación las cubre.
  {
    const idx = geo.index!;
    const keep: number[] = [];
    const shafts = Object.values(SIERRA_SHAFTS);
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      const xs = [pos.getX(a), pos.getX(b), pos.getX(c)], zs = [pos.getZ(a), pos.getZ(b), pos.getZ(c)];
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
      const cut = shafts.some((sh) => x1 > sh.x - SHAFT_HOLE_HALF && x0 < sh.x + SHAFT_HOLE_HALF && z1 > sh.z - SHAFT_HOLE_HALF && z0 < sh.z + SHAFT_HOLE_HALF);
      if (!cut) keep.push(a, b, c);
    }
    geo.setIndex(keep);
  }
  geo.computeVertexNormals();
  // Cumbre rocosa
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0xb7a17a);
  const stone = new THREE.Color(0x77716b);
  const tone = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    tone.copy(grass).lerp(stone, THREE.MathUtils.smoothstep(pos.getY(i), 85, 155)).toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const hillGrassTexture = groundTexture.clone();
  hillGrassTexture.wrapS = THREE.RepeatWrapping;
  hillGrassTexture.wrapT = THREE.RepeatWrapping;
  hillGrassTexture.repeat.set(1, 1);
  hillGrassTexture.needsUpdate = true;
  const ground = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: hillGrassTexture, vertexColors: true, roughness: 0.96 })
  );
  ground.receiveShadow = true;
  scene.add(ground);

  const mountainRoadTexture = roadTexture?.clone();
  if (mountainRoadTexture) {
    mountainRoadTexture.wrapS = THREE.RepeatWrapping;
    mountainRoadTexture.wrapT = THREE.RepeatWrapping;
    mountainRoadTexture.repeat.set(1, 1);
    mountainRoadTexture.needsUpdate = true;
  }
  const asphalt = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: mountainRoadTexture,
    roughness: 0.82, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const paint = new THREE.MeshStandardMaterial({
    color: 0xfacc15, roughness: 0.6, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8,
  });
  const ribbon = (line: Pt[], width: number, lift: number, mat: THREE.Material) => {
    const verts: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    const fine: Pt[] = [];
    for (let i = 0; i + 1 < line.length; i++) {
      for (let s = 0; s < 6; s++) {
        fine.push([
          line[i][0] + ((line[i + 1][0] - line[i][0]) * s) / 6,
          line[i][1] + ((line[i + 1][1] - line[i][1]) * s) / 6,
        ]);
      }
    }
    fine.push(line[line.length - 1]);
    let along = 0;
    let previous: Pt | null = null;
    fine.forEach(([x, z], i) => {
      const [ax, az] = fine[Math.max(0, i - 1)];
      const [bx, bz] = fine[Math.min(fine.length - 1, i + 1)];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / len) * (width / 2);
      const nz = ((bx - ax) / len) * (width / 2);
      verts.push(x + nx, heightAt(x + nx, z + nz) + lift, z + nz, x - nx, heightAt(x - nx, z - nz) + lift, z - nz);
      if (previous) along += Math.hypot(x - previous[0], z - previous[1]);
      previous = [x, z];
      uvs.push(0, along / 8, 1, along / 8);
      if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const roadLines: Array<{ line: Pt[]; width: number }> = [
    { line: [...HILL_LOOP, HILL_LOOP[0]], width: 18 },
    ...HILL_LINKS.map((l) => ({ line: [[405, l.cityZ], ...l.points, HILL_LOOP[l.loopIndex]] as Pt[], width: 18 })),
    ...HILL_VILLAGE_LINKS.map((link) => ({ line: link.points, width: 12 })),
    ...HILL_VILLAGE_STREETS.map((line) => ({ line, width: 10 })),
  ];
  roadLines.forEach(({ line, width }) => {
    // En los cruces, la interpolación del terreno entre celdas de 6 m puede
    // sobresalir ligeramente sobre la calzada. Se deja una holgura uniforme
    // para que el relieve no tape el asfalto ni las uniones de las vías.
    ribbon(line, width, 0.48, asphalt);
    ribbon(line, 0.35, 0.56, paint);
  });

  // Árboles para dar escala y referencia a las distancias
  const COUNT = 900;
  const trees = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.2, 7, 9, 3),
    new THREE.MeshStandardMaterial({ color: 0x3f6b3a, roughness: 0.9 }),
    COUNT
  );
  const m = new THREE.Matrix4();
  let placed = 0;
  for (let i = 0; placed < COUNT && i < 6000; i++) {
    const x = HILLS_MIN_X + 40 + ((i * 0.618034) % 1) * (w - 60);
    const z = HILLS_MIN_Z + 10 + ((i * 0.754877) % 1) * (d - 20);
    const c = Math.round((x - HILLS_MIN_X) / CELL);
    const r = Math.round((z - HILLS_MIN_Z) / CELL);
    // No plantar árboles dentro de plazas, calles ni manzanas de los pueblos.
    const insideVillage = HILL_VILLAGE_GATES.some((village) => Math.hypot(village.x - x, village.z - z) < 118);
    if (roadDist[r * cols + c] < 18 || insideVillage || (x < MOUNTAIN.x && Math.abs(z - MOUNTAIN.z) < 30)) continue;
    m.makeTranslation(x, hillHeightAt(x, z) + 3.2, z);
    trees.setMatrixAt(placed++, m);
  }
  trees.count = placed;
  const tint = new THREE.Color();
  for (let i = 0; i < placed; i++) trees.setColorAt(i, tint.setHSL(0.24 + (i % 7) * 0.018, 0.35, 0.55 + (i % 5) * 0.08));
  trees.computeBoundingSphere();
  scene.add(trees);
  return asphalt;
}
