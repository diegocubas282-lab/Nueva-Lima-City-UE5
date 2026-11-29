import * as THREE from 'three';

/** Subterráneo (en una zona aparte, fuera del mapa) y tren elevado, ambos con horario. */
export const UNDER_Z = 1600;
export const isUnderground = (z: number) => z > 1000;

export const SUBWAY_STATIONS = [
  { name: 'Miraflores', x: -240, door: { x: 48, z: 47 } },
  { name: 'Centro de Lima', x: 0, door: { x: 146, z: -47 } },
  { name: 'San Martín de Porres', x: 240, door: { x: 46, z: -578 } },
];
export const ELEVATED_Z = -320;
export const ELEVATED_STATIONS = [
  { name: 'Estación Oeste', x: 160 },
  { name: 'Estación Este', x: 364 },
];

const DWELL = 8;
const TRAVEL = 12;

/** Posición de un tren de ida y vuelta; `stop` es la estación donde está detenido. */
export function trainState(stops: Array<{ x: number }>, time: number) {
  const order = [...stops.keys(), ...[...stops.keys()].slice(1, -1).reverse()];
  const leg = DWELL + TRAVEL;
  const t = time % (leg * order.length);
  const i = Math.floor(t / leg);
  const from = order[i];
  const to = order[(i + 1) % order.length];
  const local = t - i * leg;
  const k = Math.max(0, local - DWELL) / TRAVEL;
  const x = stops[from].x + (stops[to].x - stops[from].x) * k * k * (3 - 2 * k);
  return { x, stop: local < DWELL ? from : null, next: to, forward: stops[to].x > stops[from].x };
}

export const stationExit = (i: number) => ({ x: SUBWAY_STATIONS[i].x - 18, z: UNDER_Z - 7 });
export const stationPlatform = (i: number) => ({ x: SUBWAY_STATIONS[i].x, z: UNDER_Z - 1 });
export const nearestStation = (x: number) =>
  SUBWAY_STATIONS.reduce((best, s, i) => (Math.abs(s.x - x) < Math.abs(SUBWAY_STATIONS[best].x - x) ? i : best), 0);

/** Mantiene dentro del andén a quien está bajo tierra. */
export function clampToPlatform(x: number, z: number): [number, number] {
  const sx = SUBWAY_STATIONS[nearestStation(x)].x;
  return [THREE.MathUtils.clamp(x, sx - 23, sx + 23), THREE.MathUtils.clamp(z, UNDER_Z - 8.2, UNDER_Z + 1.6)];
}

function label(text: string, background: string, width: number): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 50, 490);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, (width * 96) / 512),
    new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide })
  );
}

function boxIn(parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function createSubwayTrain(): THREE.Group {
  const train = new THREE.Group();
  train.name = 'metro-subterraneo';
  const body = new THREE.MeshBasicMaterial({ color: 0xd1d5db });
  const stripe = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  const glass = new THREE.MeshBasicMaterial({ color: 0xfde68a });
  const dark = new THREE.MeshBasicMaterial({ color: 0x1f2937 });
  for (const car of [-11.2, 0, 11.2]) {
    boxIn(train, 10.8, 2.7, 3, body, car, 1.9, 0);
    boxIn(train, 10.85, 0.4, 3.06, stripe, car, 1.15, 0);
    boxIn(train, 9, 0.5, 2.4, dark, car, 0.35, 0);
    for (let w = -3.6; w <= 3.6; w += 2.4) boxIn(train, 1.5, 0.9, 3.04, glass, car + w, 2.3, 0);
  }
  return train;
}

export function buildRail(scene: THREE.Scene) {
  const basic = (color: number) => new THREE.MeshBasicMaterial({ color });
  const wall = basic(0x334155);
  const tile = basic(0x94a3b8);
  const floor = basic(0x111827);
  const platform = basic(0x64748b);
  const yellow = basic(0xfacc15);
  const lamp = basic(0xfef9c3);
  const rail = basic(0x9ca3af);

  // Túnel
  boxIn(scene, 580, 0.2, 18, floor, 0, -0.35, UNDER_Z - 0.5);
  boxIn(scene, 580, 7, 0.4, wall, 0, 3.2, UNDER_Z - 9.3);
  boxIn(scene, 580, 7, 0.4, wall, 0, 3.2, UNDER_Z + 8.3);
  boxIn(scene, 580, 0.3, 18, floor, 0, 6.8, UNDER_Z - 0.5);
  for (const end of [-290, 290]) boxIn(scene, 0.4, 7, 18, wall, end, 3.2, UNDER_Z - 0.5);
  for (const dz of [3.8, 6.2]) boxIn(scene, 578, 0.15, 0.18, rail, 0, -0.15, UNDER_Z + dz);
  for (let x = -280; x <= 280; x += 14) boxIn(scene, 5, 0.12, 0.5, lamp, x, 6.55, UNDER_Z + 1);

  SUBWAY_STATIONS.forEach((station, i) => {
    boxIn(scene, 48, 0.3, 11.4, platform, station.x, -0.15, UNDER_Z - 3.4);
    boxIn(scene, 48, 0.05, 0.35, yellow, station.x, 0.03, UNDER_Z + 2);
    boxIn(scene, 48, 3.4, 0.2, tile, station.x, 1.7, UNDER_Z - 9);
    for (let dx = -20; dx <= 20; dx += 10) boxIn(scene, 0.6, 6.6, 0.6, tile, station.x + dx, 3.2, UNDER_Z - 8.6);
    const name = label(station.name.toUpperCase(), '#b91c1c', 12);
    name.position.set(station.x + 3, 4.4, UNDER_Z - 8.7);
    scene.add(name);
    const exit = stationExit(i);
    for (let s = 0; s < 7; s++) boxIn(scene, 3, 0.3, 0.45, tile, exit.x, 0.15 + s * 0.3, UNDER_Z - 7.6 - s * 0.2);
    const out = label('SALIDA ↑', '#15803d', 4);
    out.position.set(exit.x, 3.4, UNDER_Z - 8.7);
    scene.add(out);

    // Entrada en la calle
    const door = station.door;
    const green = basic(0x15803d);
    for (const dx of [-1.8, 1.8]) {
      boxIn(scene, 0.25, 1.1, 3.4, green, door.x + dx, 0.55, door.z);
      boxIn(scene, 0.2, 3.4, 0.2, green, door.x + dx, 1.7, door.z - 1.7);
    }
    boxIn(scene, 3.4, 0.08, 3.2, floor, door.x, 0.1, door.z);
    const sign = label('M  METRO', '#b91c1c', 4.2);
    sign.position.set(door.x, 3.5, door.z - 1.7);
    scene.add(sign);
  });

  const subwayTrain = createSubwayTrain();
  subwayTrain.position.set(SUBWAY_STATIONS[0].x, 0, UNDER_Z + 5);
  scene.add(subwayTrain);

  // Vía elevada con columnas y andenes
  const concrete = new THREE.MeshStandardMaterial({ color: 0xaab2bd, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.7 });
  const from = ELEVATED_STATIONS[0].x - 14;
  const to = ELEVATED_STATIONS[1].x + 14;
  boxIn(scene, to - from, 0.5, 4.6, concrete, (from + to) / 2, 7.65, ELEVATED_Z).castShadow = true;
  for (const dz of [-1.2, 1.2]) boxIn(scene, to - from, 0.16, 0.18, steel, (from + to) / 2, 7.98, ELEVATED_Z + dz);
  for (let x = from + 3; x <= to; x += 26) boxIn(scene, 1.1, 7.4, 1.1, concrete, x, 3.7, ELEVATED_Z + 0);
  ELEVATED_STATIONS.forEach((station) => {
    boxIn(scene, 24, 0.35, 3, concrete, station.x, 7.75, ELEVATED_Z + 3.8);
    boxIn(scene, 24, 0.25, 4, steel, station.x, 11.6, ELEVATED_Z + 3.8);
    for (const dx of [-10, 10]) boxIn(scene, 0.25, 3.6, 0.25, steel, station.x + dx, 9.7, ELEVATED_Z + 5);
    const name = label(station.name.toUpperCase(), '#0f766e', 9);
    name.position.set(station.x, 10.8, ELEVATED_Z + 5.4);
    scene.add(name);
  });

  return subwayTrain;
}
