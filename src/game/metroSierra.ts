import * as THREE from 'three';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/** Línea 3 · Metro Subterráneo: conecta Lima con los pueblos de la sierra por un túnel profundo. */
export const SIERRA_METRO_STATIONS = [
  { name: 'Estación Central', x: 195, z: -260 },
  { name: 'Lima Este', x: 402, z: -236 },
  { name: 'San Pedro de los Cerros', x: 912, z: -472 },
  { name: 'Villa Santa Rosa', x: 1530, z: -196 },
  { name: 'Anexo La Huerta', x: 1190, z: 38 },
];

// 0 Central · 1 Lima Este · 2 San Pedro · 3 Santa Rosa · 4 La Huerta
const SEQUENCE = [0, 1, 2, 3, 4, 3, 2, 1];
const DWELL = 7;
const SPEED = 70;
const legLength = (a: number, b: number) =>
  Math.hypot(SIERRA_METRO_STATIONS[a].x - SIERRA_METRO_STATIONS[b].x, SIERRA_METRO_STATIONS[a].z - SIERRA_METRO_STATIONS[b].z);
const legs = SEQUENCE.map((from, i) => {
  const to = SEQUENCE[(i + 1) % SEQUENCE.length];
  return { from, to, time: legLength(from, to) / SPEED };
});
/** Rumbo del tren en el andén: siempre a lo largo del eje Z (los andenes son largos en Z). */
const dockYaw = (from: number, to: number) => {
  const dz = SIERRA_METRO_STATIONS[to].z - SIERRA_METRO_STATIONS[from].z;
  return dz >= 0 ? -Math.PI / 2 : Math.PI / 2;
};
const lerpAngle = (a: number, b: number, k: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
};
const PERIOD = legs.reduce((sum, l) => sum + DWELL + l.time, 0);

export interface SierraTrainState {
  x: number;
  z: number;
  yaw: number;
  /** Estación donde está detenido, o -1 si va en marcha. */
  station: number;
  next: number;
}

/** Pasillo de combinación L2 ↔ L3 (Estación Central), a la cota de los andenes. */
export const CENTRAL_HUB = { x0: 146, x1: 192, zA: -305, halfA: 3.2, zB0: -303, zB1: -276, xB: 192, halfB: 3.2 };

/** Altura transitable de las escaleras y andenes de la Línea 3. */
export function sierraMetroFloorAt(
  x: number,
  z: number,
  y: number,
  heightAt: (x: number, z: number) => number
): number | null {
  if (Math.abs(y + 12.15) <= 1.5) {
    const h = CENTRAL_HUB;
    if (x >= h.x0 && x <= h.x1 + h.halfB && Math.abs(z - h.zA) <= h.halfA) return -12.15;
    if (Math.abs(x - h.xB) <= h.halfB && z >= h.zB0 - 6 && z <= h.zB1 + 1) return -12.15;
  }
  for (const station of SIERRA_METRO_STATIONS) {
    const stairX = station.x + 5.8;
    const startZ = station.z - 15.5;
    const run = 31;
    const count = 22;
    const platformY = -12.15;
    if (station !== SIERRA_METRO_STATIONS[0] && Math.abs(x - stairX) <= 2.5 && z >= startZ && z <= startZ + run) {
      const index = Math.min(count - 1, Math.max(0, Math.floor((z - startZ) / (run / count))));
      const surfaceY = heightAt(station.x, startZ);
      const stepY = surfaceY - ((surfaceY - platformY) / count) * (index + 1);
      if (Math.abs(y - stepY) <= 1.5) return stepY;
    }
    if (Math.abs(x - station.x) <= 9 && Math.abs(z - station.z) <= 17 && Math.abs(y - platformY) <= 1.5) {
      return platformY;
    }
  }
  return null;
}

/** Instante (dentro del ciclo) en que el tren llega a la estación i por primera vez. */
export function sierraDwellStart(i: number): number {
  let t = 0;
  for (const leg of legs) {
    if (leg.from === i) return t;
    t += DWELL + leg.time;
  }
  return 0;
}

export function sierraMetroState(time: number): SierraTrainState {
  let t = ((time % PERIOD) + PERIOD) % PERIOD;
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const a = SIERRA_METRO_STATIONS[leg.from];
    const b = SIERRA_METRO_STATIONS[leg.to];
    const heading = Math.atan2(-(b.z - a.z), b.x - a.x);
    const startYaw = dockYaw(leg.from, leg.to);
    const nextLeg = legs[(i + 1) % legs.length];
    const endYaw = dockYaw(nextLeg.from, nextLeg.to);
    if (t < DWELL) return { x: a.x, z: a.z, yaw: startYaw, station: leg.from, next: leg.to };
    t -= DWELL;
    if (t < leg.time) {
      const k = t / leg.time;
      const e = k * k * (3 - 2 * k);
      const dist = leg.time * SPEED;
      const lead = Math.min(0.2, 25 / dist);
      const yaw = k < lead ? lerpAngle(startYaw, heading, k / lead) : k > 1 - lead ? lerpAngle(heading, endYaw, (k - (1 - lead)) / lead) : heading;
      return { x: a.x + (b.x - a.x) * e, z: a.z + (b.z - a.z) * e, yaw, station: -1, next: leg.to };
    }
    t -= leg.time;
  }
  const a = SIERRA_METRO_STATIONS[0];
  return { x: a.x, z: a.z, yaw: dockYaw(0, 1), station: 0, next: 1 };
}

/** Segundos hasta que el tren llegue (y abra puertas) en la estación i. 0 si ya está. */
export function sierraSecondsUntilDock(time: number, i: number): number {
  for (let dt = 0; dt < PERIOD; dt += 0.5) if (sierraMetroState(time + dt).station === i) return dt;
  return PERIOD;
}

export function buildSierraMetro(
  scene: THREE.Scene,
  addCollider: AddCollider,
  templateTrain: THREE.Group,
  heightAt: (x: number, z: number) => number
): THREE.Group {
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8a8d8b, roughness: 0.86 });
  const teal = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.3, roughness: 0.45 });
  const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x1f2a36, side: THREE.BackSide, roughness: 0.95 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff1c2 });

  // Túnel y vía entre estaciones consecutivas
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 2.2), glow, 200);
  const dummy = new THREE.Object3D();
  let stripCount = 0;
  const drawn = new Set<string>();
  SEQUENCE.forEach((from, i) => {
    const to = SEQUENCE[(i + 1) % SEQUENCE.length];
    const key = [Math.min(from, to), Math.max(from, to)].join('-');
    if (drawn.has(key)) return;
    drawn.add(key);
    const a = SIERRA_METRO_STATIONS[from];
    const b = SIERRA_METRO_STATIONS[to];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    const cx = (a.x + b.x) / 2;
    const cz = (a.z + b.z) / 2;
    const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, len, 16, 1, true).rotateX(Math.PI / 2), tunnelMat);
    tunnel.position.set(cx, -7.2, cz);
    tunnel.rotation.y = yaw;
    scene.add(tunnel);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.8, len), concrete);
    bed.position.set(cx, -12.1, cz);
    bed.rotation.y = yaw;
    scene.add(bed);
    for (let d = 20; d < len - 10 && stripCount < 200; d += 28) {
      dummy.position.set(a.x + Math.sin(yaw) * d, -2.6, a.z + Math.cos(yaw) * d);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      strips.setMatrixAt(stripCount++, dummy.matrix);
    }
  });
  strips.count = stripCount;
  scene.add(strips);

  // Estaciones: andén subterráneo y pabellón de acceso en superficie
  SIERRA_METRO_STATIONS.forEach((st, index) => {
    const platform = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 34), concrete);
    platform.position.set(st.x, -12.45, st.z);
    scene.add(platform);
    for (const dz of [-14, 14]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2, 0.3, 2), glow);
      lamp.position.set(st.x, -2.4, st.z + dz);
      scene.add(lamp);
    }
    if (index === 0) {
      // Estación Central: sin pabellón propio (hay una manzana encima); se entra por las escaleras de la L2.
      const c = document.createElement('canvas');
      c.width = 512; c.height = 96;
      const g = c.getContext('2d')!;
      g.fillStyle = '#0f766e'; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ESTACIÓN CENTRAL · L3', 256, 50, 490);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
      sg.position.set(st.x, -9.4, st.z - 16.6);
      scene.add(sg);
      // Techo y muros del andén Central (la manzana de arriba queda aislada); el este queda abierto al túnel.
      const shell = new THREE.MeshStandardMaterial({ color: 0x3d4a58, roughness: 0.9 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 34), shell);
      slab.position.set(st.x, -8.6, st.z);
      scene.add(slab);
      const wall = (cx: number, cz: number, w: number, d: number, visible: boolean) => {
        if (visible) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), shell);
          m.position.set(cx, -10.4, cz);
          scene.add(m);
        }
        addCollider(cx, -10.4, cz, w, 3.6, d, 'metro_hub_wall');
      };
      wall(st.x - 9.2, st.z, 0.4, 34, true);
      wall(st.x + 9.2, st.z, 0.4, 34, false);
      wall(st.x, st.z + 17.2, 18.8, 0.4, true);
      wall(st.x + 4.6, st.z - 17.2, 8.8, 0.4, true);
      wall(st.x - 7.6, st.z - 17.2, 2.8, 0.4, true);
      return;
    }
    const y = heightAt(st.x, st.z - 15.5);
    // Escalera física de superficie al andén: 22 peldaños, hueco central abierto
    // y pasamanos laterales. La escalera queda fuera del eje del tren.
    const stairX = st.x + 5.8;
    const stairStartZ = st.z - 15.5;
    const stairRun = 31;
    const stairCount = 22;
    const stairDepth = stairRun / stairCount;
    const platformY = -12.15;
    const rise = (y - platformY) / stairCount;
    const stairWidth = 4.8;
    for (let step = 0; step < stairCount; step++) {
      const topY = y - rise * (step + 1);
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(stairWidth, Math.max(0.12, rise), stairDepth + 0.06),
        concrete
      );
      tread.position.set(stairX, topY - rise * 0.5, stairStartZ + (step + 0.5) * stairDepth);
      tread.receiveShadow = true;
      tread.castShadow = true;
      scene.add(tread);
    }
    const handrailLength = Math.hypot(stairRun, y - platformY);
    const handrailAngle = Math.atan2(y - platformY, stairRun);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, handrailLength), teal);
      rail.position.set(stairX + side * 2.65, (y + platformY) * 0.5 + 0.85, st.z);
      rail.rotation.x = handrailAngle;
      scene.add(rail);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 12), teal);
    roof.position.set(st.x, y + 4.6, st.z);
    roof.castShadow = true;
    scene.add(roof);
    for (const dx of [-8, 8]) for (const dz of [-5, 5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), concrete);
      pillar.position.set(st.x + dx, y + 0.3, st.z + dz);
      pillar.castShadow = true;
      scene.add(pillar);
      addCollider(st.x + dx, y + 2.3, st.z + dz, 0.6, 4.4, 0.6, 'metro_sierra_pillar');
    }
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('METRO L3 · ' + st.name.toUpperCase(), 256, 50, 490);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    sign.position.set(st.x, y + 3.2, st.z + 6.1);
    scene.add(sign);
    void index;
  });

  // Estación Central: pasillo de combinación con L2 (andén x≈113..147, z=-320) y L3
  {
    const h = CENTRAL_HUB;
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xb9bdb8, roughness: 0.8 });
    const stripe = new THREE.MeshBasicMaterial({ color: 0xf5c518 });
    const hubParts: Array<[number, number, number, number]> = [
      [(h.x0 + h.x1 + h.halfB) / 2, h.zA, h.x1 + h.halfB - h.x0, h.halfA * 2],
      [h.xB, (h.zB0 - 6 + h.zB1 + 1) / 2, h.halfB * 2, h.zB1 + 1 - (h.zB0 - 6)],
    ];
    for (const [cx, cz, w, d] of hubParts) {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d), floorMat);
      fl.position.set(cx, -12.4, cz);
      scene.add(fl);
      const ceil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), tunnelMat);
      ceil.position.set(cx, -8.6, cz);
      ceil.material = new THREE.MeshStandardMaterial({ color: 0x2a3441, roughness: 0.9 });
      scene.add(ceil);
      const line = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w : 0.3, 0.05, w > d ? 0.3 : d), stripe);
      line.position.set(cx, -12.13, cz);
      scene.add(line);
    }
    // paredes laterales con colisión para no caer fuera del pasillo
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x3d4a58, roughness: 0.9 });
    const addWall = (cx: number, cz: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), wallMat);
      m.position.set(cx, -10.4, cz);
      scene.add(m);
      addCollider(cx, -10.4, cz, w, 3.6, d, 'metro_hub_wall');
    };
    const xe = h.xB + h.halfB + 0.2; // extremo este
    const xw = h.xB - h.halfB - 0.2; // lado oeste del ramal B
    const zN = h.zA - h.halfA - 0.2;
    const zS = h.zA + h.halfA + 0.2;
    addWall((h.x0 + xe) / 2, zN, xe - h.x0, 0.4); // norte del ramal A
    addWall((h.x0 + xw) / 2, zS, xw - h.x0, 0.4); // sur del ramal A
    addWall(xe, (zN + h.zB1) / 2, 0.4, h.zB1 - zN); // este (cierra A y bordea B)
    addWall(xw, (zS + h.zB1) / 2, 0.4, h.zB1 - zS); // oeste de B
    for (const [px, pz, rot, txt] of [
      [168, h.zA - h.halfA + 0.05, 0, 'COMBINACIÓN  L2 ◄  ► L3'],
      [h.xB - h.halfB + 0.05, -290, Math.PI / 2, 'ANDÉN L3 ►'],
    ] as Array<[number, number, number, string]>) {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 96;
      const g = c.getContext('2d')!;
      g.fillStyle = '#b45309'; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(txt, 256, 50, 490);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
      sg.position.set(px, -9.9, pz);
      sg.rotation.y = rot;
      scene.add(sg);
    }
    for (let x = h.x0 + 6; x < h.x1; x += 12) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 1), glow);
      lamp.position.set(x, -8.85, h.zA);
      scene.add(lamp);
    }
  }

  // Señalización de entradas al metro: baliza luminosa + cartel "BAJAR" (las escaleras quedan bajo la calle)
  const entrances: Array<{ x: number; z: number; label: string; color: number; css: string }> = [
    ...[-430, -320, 230].map((z) => ({ x: 172, z, label: 'METRO L2 · BAJAR [E]', color: 0xc084fc, css: '#7e22ce' })),
    ...SIERRA_METRO_STATIONS.slice(1).map((st) => ({ x: st.x + 5.8, z: st.z - 19, label: 'METRO L3 · BAJAR [E]', color: 0x2dd4bf, css: '#0f766e' })),
  ];
  for (const en of entrances) {
    const gy = heightAt(en.x, en.z);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, 40, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: en.color, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })
    );
    beam.position.set(en.x, gy + 20, en.z);
    scene.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 3.2, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: en.color, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
    ring.position.set(en.x, gy + 0.08, en.z);
    scene.add(ring);
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = en.css; g.fillRect(0, 0, 512, 96);
    g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(en.label, 256, 50, 490);
    const tx = new THREE.CanvasTexture(c);
    tx.colorSpace = THREE.SRGBColorSpace;
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide }));
    sg.position.set(en.x, gy + 5, en.z);
    scene.add(sg);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5, 0.2), concrete);
    post.position.set(en.x, gy + 2.5, en.z);
    scene.add(post);
  }

  const train = templateTrain.clone(true);
  train.name = 'metro-l3-sierra';
  scene.add(train);
  const start = sierraMetroState(0);
  train.position.set(start.x, -11.45, start.z);
  train.rotation.y = start.yaw;
  return train;
}
