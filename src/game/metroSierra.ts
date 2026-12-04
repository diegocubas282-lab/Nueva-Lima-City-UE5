import * as THREE from 'three';

type AddCollider = (x: number, y: number, z: number, w: number, h: number, d: number, tag: string) => void;

/** Línea 3 · Metro Subterráneo: conecta Lima con los pueblos de la sierra por un túnel profundo. */
export const SIERRA_METRO_STATIONS = [
  { name: 'Lima Este', x: 402, z: -236 },
  { name: 'San Pedro de los Cerros', x: 912, z: -472 },
  { name: 'Villa Santa Rosa', x: 1530, z: -196 },
  { name: 'Anexo La Huerta', x: 1190, z: 38 },
];

const SEQUENCE = [0, 1, 2, 3, 2, 1];
const DWELL = 7;
const SPEED = 70;
const legLength = (a: number, b: number) =>
  Math.hypot(SIERRA_METRO_STATIONS[a].x - SIERRA_METRO_STATIONS[b].x, SIERRA_METRO_STATIONS[a].z - SIERRA_METRO_STATIONS[b].z);
const legs = SEQUENCE.map((from, i) => {
  const to = SEQUENCE[(i + 1) % SEQUENCE.length];
  return { from, to, time: legLength(from, to) / SPEED };
});
const PERIOD = legs.reduce((sum, l) => sum + DWELL + l.time, 0);

export interface SierraTrainState {
  x: number;
  z: number;
  yaw: number;
  /** Estación donde está detenido, o -1 si va en marcha. */
  station: number;
  next: number;
}

/** Altura transitable de las escaleras y andenes de la Línea 3. */
export function sierraMetroFloorAt(
  x: number,
  z: number,
  y: number,
  heightAt: (x: number, z: number) => number
): number | null {
  for (const station of SIERRA_METRO_STATIONS) {
    const stairX = station.x + 5.8;
    const startZ = station.z - 15.5;
    const run = 31;
    const count = 22;
    const platformY = -12.15;
    if (Math.abs(x - stairX) <= 2.5 && z >= startZ && z <= startZ + run) {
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
  for (const leg of legs) {
    const a = SIERRA_METRO_STATIONS[leg.from];
    const b = SIERRA_METRO_STATIONS[leg.to];
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
    if (t < DWELL) return { x: a.x, z: a.z, yaw, station: leg.from, next: leg.to };
    t -= DWELL;
    if (t < leg.time) {
      const k = t / leg.time;
      const e = k * k * (3 - 2 * k);
      return { x: a.x + (b.x - a.x) * e, z: a.z + (b.z - a.z) * e, yaw, station: -1, next: leg.to };
    }
    t -= leg.time;
  }
  const a = SIERRA_METRO_STATIONS[0];
  return { x: a.x, z: a.z, yaw: 0, station: 0, next: 1 };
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

  const train = templateTrain.clone(true);
  train.name = 'metro-l3-sierra';
  scene.add(train);
  const start = sierraMetroState(0);
  train.position.set(start.x, -11.45, start.z);
  train.rotation.y = start.yaw;
  return train;
}
