import * as THREE from 'three';
import { decorateCentralSurface, decorateCentralUnderground } from './centralStation';
import { decorateSierraStation } from './sierraStations';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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
/** Si la superficie está a más de esto sobre el andén, no hay escalera caminable: se usa ascensor. */
const DEEP_LIMIT = 20;
const deepFlags: boolean[] = [];
const LIFT_OFFSET: Record<number, [number, number]> = { 3: [28, -80], 4: [52, 16] }; // pabellones fuera de la calzada serrana
export const sierraStationIsDeep = (i: number) => !!deepFlags[i];
/** Punto de entrada peatonal en superficie (y cabina del ascensor en el andén) de la estación i. */
export const sierraEntrance = (i: number) => {
  const st = SIERRA_METRO_STATIONS[i];
  if (deepFlags[i]) {
    const off = LIFT_OFFSET[i] ?? [-6, -16]; // se aleja de caminos y aldeas
    return { x: st.x + off[0], z: st.z + off[1] };
  }
  return { x: st.x + 8.0, z: st.z - 19 };
};

const SEQUENCE = [0, 1, 2, 3, 4, 3, 2, 1];
const DWELL = 7;
const SPEED = 70;

/**
 * Trazado real: cada andén es largo en Z, así que el tren entra y sale de cada estación alineado con Z y,
 * entre estaciones, describe una curva suave (Bézier cúbica con tangentes paralelas a los andenes). El túnel
 * se dibuja sobre la misma curva y el rumbo del tren sale de su tangente: ya no hay giros bruscos en sitio.
 */
const DOCK_DIR = [1, -1, 1, 1, 1]; // sentido (±Z) de marcha de ida en el andén de cada estación
interface Curve { pts: Array<[number, number]>; cum: number[]; length: number }
const buildCurve = (i: number): Curve => {
  const a = SIERRA_METRO_STATIONS[i];
  const b = SIERRA_METRO_STATIONS[i + 1];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const k = Math.min(200, Math.max(40, len * 0.55));
  const p1: [number, number] = [a.x, a.z + DOCK_DIR[i] * k];
  const p2: [number, number] = [b.x, b.z - DOCK_DIR[i + 1] * k];
  const pts: Array<[number, number]> = [];
  const N = 240;
  for (let n = 0; n <= N; n++) {
    const t = n / N; const u = 1 - t;
    pts.push([
      u * u * u * a.x + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * b.x,
      u * u * u * a.z + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * b.z,
    ]);
  }
  const cum = [0];
  for (let n = 1; n < pts.length; n++) cum.push(cum[n - 1] + Math.hypot(pts[n][0] - pts[n - 1][0], pts[n][1] - pts[n - 1][1]));
  return { pts, cum, length: cum[cum.length - 1] };
};
const CURVES: Curve[] = [0, 1, 2, 3].map(buildCurve);
/** Punto y rumbo (dx, dz) a una distancia s del inicio de la curva. */
const curveAt = (c: Curve, s: number) => {
  const d = Math.min(c.length, Math.max(0, s));
  let lo = 0; let hi = c.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c.cum[mid] <= d) lo = mid; else hi = mid; }
  const span = c.cum[hi] - c.cum[lo] || 1;
  const f = (d - c.cum[lo]) / span;
  const [x0, z0] = c.pts[lo]; const [x1, z1] = c.pts[hi];
  return { x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, dx: x1 - x0, dz: z1 - z0 };
};
const headingYaw = (dx: number, dz: number) => Math.atan2(-dz, dx);
const legs = SEQUENCE.map((from, i) => {
  const to = SEQUENCE[(i + 1) % SEQUENCE.length];
  const forward = to > from;
  const curve = CURVES[forward ? from : to];
  return { from, to, forward, curve, time: curve.length / SPEED };
});
/** Posición y rumbo sobre una etapa a distancia s desde su estación de salida. */
const legAt = (leg: (typeof legs)[number], s: number) => {
  if (leg.forward) {
    const p = curveAt(leg.curve, s);
    return { x: p.x, z: p.z, yaw: headingYaw(p.dx, p.dz) };
  }
  const p = curveAt(leg.curve, leg.curve.length - s);
  return { x: p.x, z: p.z, yaw: headingYaw(-p.dx, -p.dz) };
};
const lerpAngle = (a: number, b: number, k: number) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
};
void lerpAngle;
const PERIOD = legs.reduce((sum, l) => sum + DWELL + l.time, 0);

/** Estaciones compartidas por los corredores elevados L1 y subterráneo L2. */
export const LINEAR_METRO_STATIONS = [-430, -320, 230] as const;
const LINEAR_METRO_SEQUENCE = [0, 1, 2, 1] as const;
const LINEAR_METRO_DWELL = 7;
const LINEAR_METRO_SPEED = 70;
const LINEAR_METRO_LEGS = LINEAR_METRO_SEQUENCE.map((from, index) => {
  const to = LINEAR_METRO_SEQUENCE[(index + 1) % LINEAR_METRO_SEQUENCE.length];
  return { from, to, distance: Math.abs(LINEAR_METRO_STATIONS[to] - LINEAR_METRO_STATIONS[from]), direction: Math.sign(LINEAR_METRO_STATIONS[to] - LINEAR_METRO_STATIONS[from]) };
});
const LINEAR_METRO_PERIOD = LINEAR_METRO_LEGS.reduce((sum, leg) => sum + LINEAR_METRO_DWELL + leg.distance / LINEAR_METRO_SPEED, 0);

/** Ciclo de tren con parada real en cada estación; phase permite desfase entre L1 y L2. */
export function linearMetroState(time: number, phase = 0): { z: number; station: number; next: number; direction: 1 | -1 } {
  let t = ((time + phase) % LINEAR_METRO_PERIOD + LINEAR_METRO_PERIOD) % LINEAR_METRO_PERIOD;
  for (const leg of LINEAR_METRO_LEGS) {
    const direction: 1 | -1 = leg.direction >= 0 ? 1 : -1;
    if (t < LINEAR_METRO_DWELL) {
      return { z: LINEAR_METRO_STATIONS[leg.from], station: leg.from, next: leg.to, direction };
    }
    t -= LINEAR_METRO_DWELL;
    const travelTime = leg.distance / LINEAR_METRO_SPEED;
    if (t < travelTime) {
      const k = t / travelTime;
      return { z: LINEAR_METRO_STATIONS[leg.from] + (LINEAR_METRO_STATIONS[leg.to] - LINEAR_METRO_STATIONS[leg.from]) * k, station: -1, next: leg.to, direction };
    }
    t -= travelTime;
  }
  return { z: LINEAR_METRO_STATIONS[0], station: 0, next: 1, direction: 1 };
}

export interface SierraTrainState {
  x: number;
  z: number;
  yaw: number;
  /** Estación donde está detenido, o -1 si va en marcha. */
  station: number;
  next: number;
}

/** Pasillo de combinación L2 ↔ L3 (Estación Central), a la cota de los andenes. */
export const CENTRAL_HUB = { x0: 138.5, x1: 192, zA: -305, halfA: 3.2, zB0: -303, zB1: -276, xB: 192, halfB: 3.2 };

/** Altura transitable de las escaleras y andenes de la Línea 3. */
export function sierraMetroFloorAt(
  x: number,
  z: number,
  y: number,
  heightAt: (x: number, z: number) => number
): number | null {
  if (y <= -10.65 && y >= -20.15) {
    const h = CENTRAL_HUB;
    if (x >= h.x0 && x <= h.x1 + h.halfB && Math.abs(z - h.zA) <= h.halfA) return -12.15;
    if (Math.abs(x - h.xB) <= h.halfB && z >= h.zB0 - 6 && z <= h.zB1 + 1) return -12.15;
    // Gran sala subterránea de Estación Central L3: andenes, vestíbulo
    // y boca de conexión con el pasillo de intercambio L2/L3.
    if (x >= 181 && x <= 209 && z >= -286 && z <= -238) return -12.15;
    if (x >= 188.8 && x <= 196 && z >= -309 && z <= -275) return -12.15;
  }
  for (let stationIndex = 1; stationIndex < SIERRA_METRO_STATIONS.length; stationIndex++) {
    const station = SIERRA_METRO_STATIONS[stationIndex];
    if (deepFlags[stationIndex]) {
      const en = sierraEntrance(stationIndex);
      const surfaceY = heightAt(en.x, en.z);
      const drop = surfaceY - (-12.15);
      // La explanada superior une la puerta con el primer tramo de la escalera.
      if (Math.abs(x - en.x) <= 4.8 && z >= en.z && z <= en.z + 10 &&
          y <= surfaceY + 1.5 && y >= surfaceY - 8) return surfaceY;
      const run = 17.5;
      const xFlights = [en.x - 3.0, en.x + 3.0];
      for (let flight = 0; flight < 2; flight++) {
        const inFlight = Math.abs(x - xFlights[flight]) <= 2.0;
        if (!inFlight) continue;
        const progress = flight === 0
          ? (en.z + 10 - z) / run
          : (z - (en.z - 7.5)) / run;
        if (progress < 0 || progress > 1) continue;
        const floorY = surfaceY - drop * (flight * 0.5 + progress * 0.5);
        if (Math.abs(y - floorY) <= 1.5) return floorY;
      }
      if (Math.abs(x - en.x) <= 4.8 && Math.abs(z - (en.z - 7.5)) <= 1.5 && y <= surfaceY - drop/2 + 1.5 && y >= surfaceY - drop/2 - 8) return surfaceY - drop/2;
      // Pasillo subterráneo continuo entre el descanso de la escalera y el andén.
      // El pasillo parte del final del segundo tramo, no del descanso intermedio.
      const ax = en.x + 3.0, az = en.z + 10;
      const bx = station.x + 6.2, bz = station.z + 12;
      const vx = bx - ax, vz = bz - az;
      const lenSq = vx * vx + vz * vz;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / lenSq)) : 0;
      const nearestX = ax + vx * t, nearestZ = az + vz * t;
      if (y <= -10.65 && y >= -20.15 && Math.hypot(x - nearestX, z - nearestZ) <= 3.25) return -12.15;
    }
    const stairX = station.x + 8.0;
    const startZ = station.z - 19;
    const run = 31;
    const platformY = -12.15;
    const surfaceY = heightAt(stairX, startZ);
    const count = Math.max(22, Math.ceil((surfaceY - platformY) / 0.18));
    if (station !== SIERRA_METRO_STATIONS[0] && surfaceY <= DEEP_LIMIT && Math.abs(x - stairX) <= 2.5 && z >= startZ && z <= startZ + run) {
      const index = Math.min(count - 1, Math.max(0, Math.floor((z - startZ) / (run / count))));
      const stepY = surfaceY - ((surfaceY - platformY) / count) * (index + 1);
      if (y <= stepY + 1.5 && y >= stepY - 8) return stepY;
    }
    // Solo los andenes laterales son suelo: nunca se eleva al jugador sobre el gálibo de las vías.
    if (Math.abs(x - station.x) >= 3.45 && Math.abs(x - station.x) <= 9.2 && Math.abs(z - station.z) <= 19 && y <= platformY + 1.5 && y >= platformY - 8) {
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
    if (t < DWELL) {
      // Detenido: en los extremos de la línea el tren invierte su marcha a mitad de la parada.
      const prev = legs[(i + legs.length - 1) % legs.length];
      const arrival = legAt(prev, prev.curve.length);
      const departure = legAt(leg, 0);
      const yaw = t < DWELL * 0.5 ? arrival.yaw : departure.yaw;
      return { x: departure.x, z: departure.z, yaw, station: leg.from, next: leg.to };
    }
    t -= DWELL;
    if (t < leg.time) {
      const k = t / leg.time;
      const e = k * k * (3 - 2 * k);
      const p = legAt(leg, e * leg.curve.length);
      return { x: p.x, z: p.z, yaw: p.yaw, station: -1, next: leg.to };
    }
    t -= leg.time;
  }
  const p = legAt(legs[0], 0);
  return { x: p.x, z: p.z, yaw: p.yaw, station: 0, next: 1 };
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

  // Túnel y vía entre estaciones consecutivas, siguiendo la curva del trazado
  const strips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 2.2), glow, 400);
  const dummy = new THREE.Object3D();
  let stripCount = 0;
  const tunnelGeos: THREE.BufferGeometry[] = [];
  const bedGeos: THREE.BufferGeometry[] = [];
  const SEG = 10;
  for (const curve of CURVES) {
    let nextStrip = 20;
    for (let d = 0; d < curve.length; d += SEG) {
      const p0 = curveAt(curve, d);
      const p1 = curveAt(curve, Math.min(curve.length, d + SEG));
      const sx = p1.x - p0.x; const sz = p1.z - p0.z;
      const segLen = Math.hypot(sx, sz);
      if (segLen < 0.01) continue;
      const yaw = Math.atan2(sx, sz);
      const mx = (p0.x + p1.x) / 2; const mz = (p0.z + p1.z) / 2;
      const tg = new THREE.CylinderGeometry(5.2, 5.2, segLen * 1.12, 20, 1, true).rotateX(Math.PI / 2).rotateY(yaw).translate(mx, -7.2, mz);
      tunnelGeos.push(tg);
      const bg = new THREE.BoxGeometry(7.2, 0.8, segLen * 1.12).rotateY(yaw).translate(mx, -12.1, mz);
      bedGeos.push(bg);
      if (d >= nextStrip && stripCount < 400) {
        nextStrip += 28;
        dummy.position.set(mx, -2.6, mz);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        strips.setMatrixAt(stripCount++, dummy.matrix);
      }
    }
  }
  const tunnelMesh = new THREE.Mesh(mergeGeometries(tunnelGeos, false)!, tunnelMat);
  scene.add(tunnelMesh);
  const bedMesh = new THREE.Mesh(mergeGeometries(bedGeos, false)!, concrete);
  scene.add(bedMesh);
  strips.count = stripCount;
  scene.add(strips);

  // Estaciones: andén subterráneo y pabellón de acceso en superficie
  const l3SeatSpots = (scene.userData.metroSeatSpots ??= []) as Array<{ line: 1 | 2 | 3; x:number; y:number; z:number; yaw:number; station:number }>;
  const l3WallMat = new THREE.MeshStandardMaterial({color:0x344454,roughness:0.84});
  const l3PanelMat = new THREE.MeshStandardMaterial({color:0x0f766e,metalness:0.28,roughness:0.48});
  const l3LampMat = new THREE.MeshBasicMaterial({color:0xffe9b4});
  SIERRA_METRO_STATIONS.forEach((st, index) => {
    // Andenes laterales amplios: el centro permanece libre para las vías y el gálibo del tren.
    for (const side of [-1, 1]) {
      const platform = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.5, 38), concrete);
      platform.position.set(st.x + side * 6.2, -12.4, st.z);
      platform.receiveShadow = true;
      platform.name = 'metro-l3-anden-transitable';
      scene.add(platform);
      const safetyEdge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 36), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.75 }));
      safetyEdge.position.set(st.x + side * 3.55, -12.11, st.z);
      scene.add(safetyEdge);
      for (const dz of [-12, 12]) {
        const bx=st.x+side*6.5,bz=st.z+dz;
        const bench=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.18,0.65),teal);
        bench.position.set(bx,-11.96,bz); bench.castShadow=true; scene.add(bench);
        const back=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.72,0.14),teal);
        back.position.set(bx,-11.53,bz-side*0.38); back.castShadow=true; scene.add(back);
        for(const lx of [-0.82,0.82]) {
          const leg=new THREE.Mesh(new THREE.BoxGeometry(0.12,0.48,0.12),l3WallMat);
          leg.position.set(bx+lx,-12.02,bz); scene.add(leg);
        }
        l3SeatSpots.push({line:3,x:bx,y:-12.15,z:bz,yaw:side>0?Math.PI/2:-Math.PI/2,station:index});
      }
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.24, 17), teal);
      canopy.position.set(st.x + side * 6.2, -7.25, st.z - 7);
      scene.add(canopy);
      const wall=new THREE.Mesh(new THREE.BoxGeometry(0.26,5.8,37),l3WallMat);
      wall.position.set(st.x+side*9.0,-9.25,st.z); scene.add(wall);
      for(const dz of [-15,-5,5,15]) {
        const panel=new THREE.Mesh(new THREE.BoxGeometry(0.12,1.2,3.2),l3PanelMat);
        panel.position.set(st.x+side*8.82,-9.25,st.z+dz); scene.add(panel);
      }
      const led=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.1,34),l3LampMat);
      led.position.set(st.x+side*8.65,-6.65,st.z); scene.add(led);
      for (const dz of [-16, 16]) {
        const column = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.7, 0.28), teal);
        column.position.set(st.x + side * 8.6, -9.6, st.z + dz);
        scene.add(column);
      }
    }
    const roofStation=new THREE.Mesh(new THREE.BoxGeometry(18.8,0.38,39),l3WallMat);
    roofStation.position.set(st.x,-7.25,st.z); scene.add(roofStation);
    for(const dz of [-15,-7,1,9,16]) {
      const lamp=new THREE.Mesh(new THREE.BoxGeometry(1.5,0.08,2.6),l3LampMat);
      lamp.position.set(st.x,-7.02,st.z+dz); scene.add(lamp);
    }
    for (const dz of [-14, 14]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(2, 0.3, 2), glow);
      lamp.position.set(st.x, -2.4, st.z + dz);
      scene.add(lamp);
    }
    if (index === 0) {
      // Gran terminal de superficie de Estación Central: reemplaza el parque genérico
      // por un edificio reconocible, con acceso abierto alineado al punto de descenso.
      const gy = heightAt(st.x, st.z - 19);
      const hallMat = new THREE.MeshStandardMaterial({ color: 0xd8dedf, roughness: 0.72 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x70b8c8, metalness: 0.18, roughness: 0.22, transparent: true, opacity: 0.72 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x263746, metalness: 0.45, roughness: 0.42 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.3, roughness: 0.48 });
      const cx = st.x, cz = st.z, w = 54, d = 46, h = 11;
      const floor = new THREE.Mesh(new THREE.BoxGeometry(w - 1, 0.28, d - 1), concrete);
      floor.position.set(cx, gy + 0.08, cz); // el piso visible lo construye decorateCentralSurface (con el vano de la escalera)
      const addSurfaceWall = (x:number,z:number,ww:number,dd:number,material:THREE.Material,tag:string) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww,h,dd),material);
        mesh.position.set(x,gy+h/2,z); mesh.castShadow=true; mesh.receiveShadow=true; scene.add(mesh);
        addCollider(x,gy+h/2,z,ww,h,dd,tag);
      };
      // Fachada sur con vano central de 8 m para entrar directamente al vestíbulo.
      addSurfaceWall(cx - 12.6, cz - d/2, 28.8, 0.8, hallMat, 'central_station_front_west');
      addSurfaceWall(cx + 19.4, cz - d/2, 17.2, 0.8, hallMat, 'central_station_front_east');
      addSurfaceWall(cx, cz + d/2, w, 0.8, hallMat, 'central_station_rear');
      addSurfaceWall(cx - w/2, cz, 0.8, d, hallMat, 'central_station_west');
      addSurfaceWall(cx + w/2, cz, 0.8, d, hallMat, 'central_station_east');
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w+2,0.8,d+2),roofMat);
      roof.position.set(cx,gy+h+0.25,cz); roof.castShadow=true; scene.add(roof);
      // Marquesina de entrada y pórtico de vidrio.
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(18,0.45,7),darkMat);
      canopy.position.set(cx,gy+5.6,cz-d/2-2.8); scene.add(canopy);
      for (const dx of [-8.2,8.2]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7,6.2,0.7),darkMat);
        pillar.position.set(cx+dx,gy+3.1,cz-d/2-2.8); scene.add(pillar);
        addCollider(cx+dx,gy+3.1,cz-d/2-2.8,0.7,6.2,0.7,'central_station_entry_pillar');
      }
      for (const z of [cz-13,cz+13]) {
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.12,6.2,18),glassMat);
        glass.position.set(cx,gy+3.6,z); scene.add(glass);
      }
      // Vestíbulo visible desde el acceso: mostradores, mapa, luminarias y señalética.
      const desk = new THREE.Mesh(new THREE.BoxGeometry(12,1.1,2.2),darkMat);
      desk.position.set(cx+13,gy+0.65,cz+8); scene.add(desk);
      const mapBoard = new THREE.Mesh(new THREE.BoxGeometry(0.22,4.2,7),glassMat);
      mapBoard.position.set(cx-19,gy+4.2,cz+2); scene.add(mapBoard);
      for (const dx of [-18,-6,6,18]) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(2.4,0.12,1.2),l3LampMat);
        lamp.position.set(cx+dx,gy+h-0.65,cz); scene.add(lamp);
      }
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(30,2.4,0.35),darkMat);
      fascia.position.set(cx,gy+8.2,cz-d/2-0.48); scene.add(fascia);
      const surfaceSignCanvas = document.createElement('canvas');
      surfaceSignCanvas.width = 1024; surfaceSignCanvas.height = 192;
      const surfaceSignCtx = surfaceSignCanvas.getContext('2d')!;
      surfaceSignCtx.fillStyle = '#123b46'; surfaceSignCtx.fillRect(0,0,1024,192);
      surfaceSignCtx.fillStyle = '#ffffff'; surfaceSignCtx.font = 'bold 76px sans-serif';
      surfaceSignCtx.textAlign = 'center'; surfaceSignCtx.textBaseline = 'middle';
      surfaceSignCtx.fillText('ESTACIÓN CENTRAL',512,82);
      surfaceSignCtx.font = '32px sans-serif'; surfaceSignCtx.fillText('METRO L2  ·  METRO L3  ·  CONEXIONES',512,148);
      const surfaceSignTexture = new THREE.CanvasTexture(surfaceSignCanvas);
      surfaceSignTexture.colorSpace = THREE.SRGBColorSpace;
      const surfaceSign = new THREE.Mesh(new THREE.PlaneGeometry(27,5),new THREE.MeshBasicMaterial({map:surfaceSignTexture}));
      surfaceSign.position.set(cx,gy+8.2,cz-d/2-0.68); surfaceSign.rotation.y = Math.PI; scene.add(surfaceSign);
      const c = document.createElement('canvas');
      c.width = 512; c.height = 96;
      const g = c.getContext('2d')!;
      g.fillStyle = '#0f766e'; g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('ESTACIÓN CENTRAL · L3', 256, 50, 490);
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map: tx }));
      sg.position.set(st.x, -9.4, st.z - 16.6);
      scene.add(sg);
      // Estación Central L3: recinto subterráneo amplio, con piso propio,
      // techo y muros sólidos. La boca sur queda abierta hacia el pasillo L2/L3.
      const shell = new THREE.MeshStandardMaterial({ color: 0x3d4a58, roughness: 0.9 });
      const floorMat = new THREE.MeshStandardMaterial({ color: 0x777f83, roughness: 0.88 });
      const slab = new THREE.Mesh(new THREE.BoxGeometry(28, 0.42, 48), shell);
      slab.position.set(st.x, -8.6, st.z - 2);
      scene.add(slab);
      const centralUnderFloor = new THREE.Mesh(new THREE.BoxGeometry(27.2, 0.42, 47.2), floorMat);
      centralUnderFloor.position.set(st.x, -12.38, st.z - 2);
      centralUnderFloor.receiveShadow = true;
      centralUnderFloor.name = 'estacion-central-l3-piso-subterraneo';
      scene.add(centralUnderFloor);
      const wall = (cx: number, cz: number, w: number, d: number, visible = true) => {
        if (visible) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.6, d), shell);
          m.position.set(cx, -10.4, cz);
          m.castShadow = true;
          m.receiveShadow = true;
          scene.add(m);
        }
        addCollider(cx, -12.2, cz, w, 3.6, d, 'metro_hub_wall');
      };
      wall(st.x - 13.8, st.z - 2, 0.4, 48, true);
      wall(st.x + 13.8, st.z - 2, 0.4, 48, true);
      wall(st.x, st.z + 22, 28, 0.4, true);
      // Muro sur segmentado: deja un vano ancho alineado con el pasillo de combinación.
      wall(st.x - 9.6, st.z - 26, 8.8, 0.4, true);
      wall(st.x + 9.6, st.z - 26, 8.8, 0.4, true);
      // Bancas y señalización interior sin invadir el corredor central.
      const benchMat = new THREE.MeshStandardMaterial({ color: 0x263746, metalness: 0.28, roughness: 0.62 });
      for (const x of [st.x - 9, st.x + 9]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.48, 1.25), benchMat);
        bench.position.set(x, -11.9, st.z + 7);
        scene.add(bench);
        const back = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.15, 0.18), benchMat);
        back.position.set(x, -11.25, st.z + 7.55);
        scene.add(back);
      }
      // Escalera central de acceso al recinto subterráneo: 70 peldaños continuos.
      const centralStairMat = new THREE.MeshStandardMaterial({ color: 0x8b9295, roughness: 0.88 });
      const centralNosingMat = new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.6 });
      const centralSteps = 70, centralLength = 19, centralRise = 12.15 / centralSteps;
      for (let step = 0; step < centralSteps; step++) {
        const topY = -centralRise * (step + 1);
        const tread = new THREE.Mesh(new THREE.BoxGeometry(5.4, centralRise, centralLength / centralSteps + 0.035), centralStairMat);
        tread.position.set(201, topY - centralRise / 2, -279 + (step + 0.5) * centralLength / centralSteps);
        tread.receiveShadow = true;
        scene.add(tread);
        const nosing = new THREE.Mesh(new THREE.BoxGeometry(5.32, 0.035, centralLength / centralSteps + 0.02), centralNosingMat);
        nosing.position.set(201, topY - 0.012, tread.position.z);
        scene.add(nosing);
      }
      const centralRailMat = new THREE.MeshStandardMaterial({ color: 0x9aa8ad, metalness: 0.78, roughness: 0.28 });
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 19.2), centralRailMat);
        rail.position.set(201 + side * 2.35, -5.2, -269.5);
        rail.rotation.x = Math.atan2(12.15, 19);
        scene.add(rail);
        for (let post = 0; post <= 8; post++) {
          const pz = -278.5 + post * 2.35;
          const py = -12.15 * ((pz + 279) / 19);
          const support = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.0, 0.09), centralRailMat);
          support.position.set(201 + side * 2.35, py + 0.5, pz);
          scene.add(support);
        }
      }
      for (const side of [-1, 1]) {
        const stairWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 12.6, 19.2), shell);
        stairWall.position.set(201 + side * 2.95, -5.85, -269.5);
        scene.add(stairWall);
        addCollider(201 + side * 2.95, -12.15, -269.5, 0.32, 12.6, 19.2, 'metro_central_stair_wall');
      }
      decorateCentralSurface(scene, addCollider, { cx, cz, gy, w, d, h });
      decorateCentralUnderground(scene, addCollider, st);
      return;
    }
    const y = heightAt(st.x, st.z - 15.5);
    deepFlags[index] = y > DEEP_LIMIT;
    if (deepFlags[index]) {
      // Estación de superficie cerrada: el acceso al andén es una escalera interior en U,
      // con dos tramos largos y descanso intermedio (sin ascensor ni pozo exterior).
      const en = sierraEntrance(index);
      const sx = en.x;
      const sz = en.z;
      const gy = heightAt(sx, sz);
      const drop = gy - (-12.15);
      const shell = new THREE.MeshStandardMaterial({ color: 0xd6d0c2, roughness: 0.82 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x253746, metalness: 0.45, roughness: 0.48 });
      const glass = new THREE.MeshStandardMaterial({ color: 0x80c9df, transparent: true, opacity: 0.38, roughness: 0.2 });
      // Suelo en dos bandas laterales: el hueco central queda abierto para ver y recorrer la escalera.
      for (const side of [-1, 1]) {
        const floor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 38), concrete);
        floor.position.set(sx + side * 7.25, gy - 0.15, sz + 1);
        floor.receiveShadow = true; scene.add(floor);
      }
      const roof = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.42, 38.6), teal);
      roof.position.set(sx, gy + 5.2, sz + 1); roof.castShadow = true; scene.add(roof);
      // Muros laterales y posterior; frente abierto hacia la vereda.
      for (const side of [-1, 1]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 5.1, 38), shell);
        wall.position.set(sx + side * 8.8, gy + 2.55, sz + 1); scene.add(wall);
        addCollider(sx + side * 8.8, gy, sz + 1, 0.42, 5.1, 38, 'metro_sierra_station_wall');
        const window = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 18), glass);
        window.position.set(sx + side * 8.55, gy + 2.9, sz + 1); scene.add(window);
      }
      const rear = new THREE.Mesh(new THREE.BoxGeometry(18, 5.1, 0.42), shell);
      rear.position.set(sx, gy + 2.55, sz - 18); scene.add(rear);
      addCollider(sx, gy, sz - 18, 18, 5.1, 0.42, 'metro_sierra_station_rear');
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(12, 1.05, 0.28), teal);
      fascia.position.set(sx, gy + 4.25, sz + 20.1); scene.add(fascia);
      // Dos tramos paralelos con descanso central. Cada peldaño conserva una huella transitable.
      const run = 17.5, count = Math.max(34, Math.ceil(drop / 0.18));
      const halfCount = Math.ceil(count / 2);
      const stepRun = run / halfCount;
      const stairWidth = 3.4;
      const xFlights = [sx - 3.0, sx + 3.0];
      for (let flight = 0; flight < 2; flight++) {
        for (let step = 0; step < halfCount; step++) {
          const progress = (flight * halfCount + step + 1) / (halfCount * 2);
          const topY = gy - drop * progress;
          const tread = new THREE.Mesh(new THREE.BoxGeometry(stairWidth, Math.max(0.14, drop/(halfCount*2)), stepRun + 0.08), concrete);
          const treadZ = flight === 0
            ? sz + 10 - (step + 0.5) * stepRun
            : sz - 7.5 + (step + 0.5) * stepRun;
          tread.position.set(xFlights[flight], topY - drop/(halfCount*4), treadZ);
          tread.castShadow = true; tread.receiveShadow = true; scene.add(tread);
          const nosing = new THREE.Mesh(new THREE.BoxGeometry(stairWidth - 0.12, 0.035, stepRun * 0.32), new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.6 }));
          nosing.position.set(xFlights[flight], topY - 0.012, treadZ - (flight === 0 ? 1 : -1) * stepRun * 0.38);
          scene.add(nosing);
        }
      }
      const landing = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.28, 2.2), concrete);
      landing.position.set(sx, gy - drop/2 - 0.14, sz - 7.5); scene.add(landing);
      // Descansillo de superficie: cubre la distancia entre la entrada y el primer peldaño.
      const surfaceLanding = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.3, 10.2), concrete);
      surfaceLanding.position.set(sx, gy - 0.15, sz + 5.0);
      surfaceLanding.receiveShadow = true;
      scene.add(surfaceLanding);
      // Muros de contención de la caja de escalera profunda.
      for (const side of [-1, 1]) {
        const shaftWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, drop + 0.5, 38), shell);
        shaftWall.position.set(sx + side * 5.15, (gy - 12.15) / 2, sz + 1);
        scene.add(shaftWall);
        addCollider(sx + side * 5.15, -12.4, sz + 1, 0.32, drop + 0.5, 38, 'metro_l3_deep_stair_wall');
      }
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, run), dark);
        rail.position.set(sx + side * 4.95, gy - drop*0.25 + 0.52, sz + 1.25);
        rail.rotation.x = Math.atan2(drop/2, run); scene.add(rail);
      }
      const sign = (label: string, y: number, z: number) => {
        const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#0f766e'; ctx.fillRect(0,0,512,96);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 34px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label,256,48,490);
        const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8,1.5),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
        mesh.position.set(sx,y,z); scene.add(mesh);
      };
      sign('METRO L3 · ' + st.name.toUpperCase(), gy + 4.4, sz + 20.25);
      sign('ANDÉN · LÍNEA 3', -8.6, sz - 17.7);
      // Pasillo subterráneo cerrado desde el descanso hasta el andén lateral.
      // El corredor subterráneo conecta con el pie del segundo tramo de la escalera en U.
      const corridorAX = en.x + 3.0, corridorAZ = en.z + 10;
      const corridorBX = st.x + 6.2, corridorBZ = st.z + 12;
      const corridorDX = corridorBX - corridorAX, corridorDZ = corridorBZ - corridorAZ;
      const corridorLength = Math.hypot(corridorDX, corridorDZ);
      const corridorYaw = Math.atan2(corridorDX, corridorDZ);
      const corridorMidX = (corridorAX + corridorBX) / 2, corridorMidZ = (corridorAZ + corridorBZ) / 2;
      const corridorFloor = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.32, corridorLength), concrete);
      corridorFloor.position.set(corridorMidX, -12.31, corridorMidZ);
      corridorFloor.rotation.y = corridorYaw;
      corridorFloor.receiveShadow = true;
      scene.add(corridorFloor);
      for (const side of [-1, 1]) {
        const offsetX = Math.cos(corridorYaw) * side * 3.4;
        const offsetZ = -Math.sin(corridorYaw) * side * 3.4;
        const corridorWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.0, corridorLength), shell);
        corridorWall.position.set(corridorMidX + offsetX, -10.15, corridorMidZ + offsetZ);
        corridorWall.rotation.y = corridorYaw;
        scene.add(corridorWall);
        // Los colliders son AABB: dividir el muro diagonal en tramos cortos evita
        // una caja gigante que bloquee media estación o deje huecos atravesables.
        const segmentCount = Math.max(1, Math.ceil(corridorLength / 4));
        const segmentLength = corridorLength / segmentCount;
        for (let segment = 0; segment < segmentCount; segment++) {
          const along = (segment + 0.5) * segmentLength;
          const centerX = corridorAX + (corridorDX / corridorLength) * along + offsetX;
          const centerZ = corridorAZ + (corridorDZ / corridorLength) * along + offsetZ;
          const aabbW = Math.abs(Math.cos(corridorYaw)) * 0.32 + Math.abs(Math.sin(corridorYaw)) * segmentLength;
          const aabbD = Math.abs(Math.sin(corridorYaw)) * 0.32 + Math.abs(Math.cos(corridorYaw)) * segmentLength;
          addCollider(centerX, -12.15, centerZ, aabbW, 4.0, aabbD, 'metro_l3_deep_corridor_wall');
        }
      }
      // Plataformas laterales y cerramiento del andén profundo.
      for (const side of [-1, 1]) {
        const platform = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.32, 38), concrete);
        platform.position.set(st.x + side * 6.2, -12.31, st.z);
        platform.receiveShadow = true;
        scene.add(platform);
        const platformWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 4.0, 40), shell);
        platformWall.position.set(st.x + side * 10.2, -10.15, st.z);
        scene.add(platformWall);
        addCollider(st.x + side * 10.2, -12.15, st.z, 0.32, 4.0, 40, 'metro_l3_deep_platform_wall');
      }
      // El volumen queda contenido en la parcela de la estación, sin invadir las calles.
      decorateSierraStation(scene, addCollider, index, { cx: sx, z0: sz - 18, z1: sz + 20, w: 18.6, y0: gy, roofY: gy + 5.4 });
      return;
    }
    // Escalera física de superficie al andén: 22 peldaños, hueco central abierto
    // y pasamanos laterales. La escalera queda fuera del eje del tren.
    const stairX = st.x + 8.0;
    const stairStartZ = st.z - 19;
    const stairRun = 31;
    const stairY = heightAt(stairX, stairStartZ);
    const platformY = -12.15;
    // La primera huella coincide con la puerta y la última invade el andén lateral.
    const stairCount = Math.max(22, Math.ceil((stairY - platformY) / 0.18));
    const stairDepth = stairRun / stairCount;
    const rise = (stairY - platformY) / stairCount;
    const stairWidth = 4.8;
    for (let step = 0; step < stairCount; step++) {
      const topY = stairY - rise * (step + 1);
      const tread = new THREE.Mesh(
        new THREE.BoxGeometry(stairWidth, Math.max(0.12, rise), stairDepth + 0.06),
        concrete
      );
      tread.position.set(stairX, topY - rise * 0.5, stairStartZ + (step + 0.5) * stairDepth);
      tread.receiveShadow = true;
      tread.castShadow = true;
      scene.add(tread);
      const nosing = new THREE.Mesh(new THREE.BoxGeometry(stairWidth - 0.12, 0.035, 0.07), new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.6 }));
      nosing.position.set(stairX, topY - 0.012, tread.position.z - stairDepth * 0.47);
      scene.add(nosing);
    }
    const handrailLength = Math.hypot(stairRun, stairY - platformY);
    const handrailAngle = Math.atan2(stairY - platformY, stairRun);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, handrailLength), teal);
      rail.position.set(stairX + side * 2.65, (stairY + platformY) * 0.5 + 0.85, stairStartZ + stairRun * 0.5);
      rail.rotation.x = handrailAngle;
      rail.castShadow = true;
      scene.add(rail);
      for (let post = 0; post <= 7; post++) {
        const pz = stairStartZ + post * (stairRun / 7);
        const progress = post / 7;
        const support = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.1), teal);
        support.position.set(stairX + side * 2.65, stairY - (stairY - platformY) * progress + 0.48, pz);
        scene.add(support);
      }
    }
    // Cerramiento del andén L3 bajo tierra. Las paredes tienen colisión real;
    // el hueco de la escalera permanece abierto para subir y bajar caminando.
    const undergroundWallMat = new THREE.MeshStandardMaterial({ color: 0x344454, roughness: 0.86 });
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 4.0, 40), undergroundWallMat);
      const wallX = side < 0 ? st.x - 10.2 : st.x + 15.2;
      sideWall.position.set(wallX, -10.15, st.z);
      scene.add(sideWall);
      addCollider(wallX, -12.15, st.z, 0.38, 4.0, 40, 'metro_l3_underground_side_wall');
    }
    for (const end of [-1, 1]) {
      const endWall = new THREE.Mesh(new THREE.BoxGeometry(20.5, 4.0, 0.38), undergroundWallMat);
      endWall.position.set(st.x, -10.15, st.z + end * 20.1);
      scene.add(endWall);
      addCollider(st.x, -12.15, st.z + end * 20.1, 20.5, 4.0, 0.38, 'metro_l3_underground_end_wall');
    }
    // Dos andenes físicos laterales a la misma cota que el suelo de movimiento.
    for (const side of [-1, 1]) {
      const platform = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.32, 38), concrete);
      platform.position.set(st.x + side * 6.2, -12.31, st.z);
      platform.receiveShadow = true;
      platform.name = 'metro-l3-plataforma-subterranea';
      scene.add(platform);
    }
    // Pabellón alargado: cubre toda la escalera y la mantiene dentro de la estación.
    const roof = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.5, 39), teal);
    roof.position.set(stairX, stairY + 4.6, st.z);
    roof.castShadow = true;
    scene.add(roof);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.38, 4.2, 38), new THREE.MeshStandardMaterial({color:0xd8d2c5,roughness:0.82}));
      wall.position.set(stairX + side * 7.35, stairY + 2.1, st.z);
      wall.castShadow = true; scene.add(wall);
      addCollider(stairX + side * 7.35, stairY, st.z, 0.38, 4.2, 38, 'metro_sierra_station_side');
    }
    for (const dx of [-7, 7]) for (const dz of [-18, 18]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), concrete);
      pillar.position.set(stairX + dx, stairY + 2.1, st.z + dz);
      pillar.castShadow = true;
      scene.add(pillar);
      addCollider(stairX + dx, stairY, st.z + dz, 0.6, 4.2, 0.6, 'metro_sierra_pillar');
    }
    decorateSierraStation(scene, addCollider, index, { cx: stairX, z0: st.z - 19.5, z1: st.z + 19.5, w: 15.5, y0: stairY, roofY: stairY + 4.85, dir: -1 });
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

  // Boca de escalera visible: rampa oscura con peldaños pintados y barandas (la calle tapa la escalera real)
  const stairDecal = (x0: number, x1: number, z0: number, z1: number, along: 'x' | 'z', color: number) => {
    const segs = 14;
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 512;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `rgba(${200 - i * 9},${205 - i * 9},${210 - i * 9},1)`;
      g.fillRect(8, i * 32 + 2, 112, 5);
    }
    g.fillStyle = '#fbbf24';
    g.fillRect(0, 0, 8, 512); g.fillRect(120, 0, 8, 512);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const w = along === 'z' ? x1 - x0 : z1 - z0;
    const len = along === 'z' ? z1 - z0 : x1 - x0;
    const geo = new THREE.PlaneGeometry(w, len, 1, segs).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    for (let i = 0; i < pos.count; i++) {
      const wx = along === 'z' ? cx + pos.getX(i) : cx - pos.getZ(i);
      const wz = along === 'z' ? cz + pos.getZ(i) : cz + pos.getX(i);
      pos.setY(i, heightAt(wx, wz) + 0.22);
    }
    if (along === 'x') {
      // la textura corre a lo largo de X (de la calle hacia abajo = hacia -X)
      geo.rotateY(Math.PI / 2);
      const p2 = geo.attributes.position;
      for (let i = 0; i < p2.count; i++) p2.setY(i, heightAt(cx + p2.getX(i), cz + p2.getZ(i)) + 0.22);
    }
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.position.set(cx, 0, cz);
    scene.add(m);
    const railMat = new THREE.MeshStandardMaterial({ color: color, metalness: 0.4, roughness: 0.4 });
    for (const side of [-1, 1]) {
      const rl = along === 'z' ? len : len;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(along === 'z' ? 0.12 : rl, 0.12, along === 'z' ? rl : 0.12), railMat);
      const rx = along === 'z' ? cx + side * (w / 2 + 0.1) : cx;
      const rz = along === 'z' ? cz : cz + side * (w / 2 + 0.1);
      rail.position.set(rx, heightAt(rx, rz) + 1.0, rz);
      scene.add(rail);
      for (let k = 0; k <= 6; k++) {
        const t = k / 6 - 0.5;
        const px = along === 'z' ? rx : cx + t * len;
        const pz = along === 'z' ? cz + t * len : rz;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1, 0.1), railMat);
        post.position.set(px, heightAt(px, pz) + 0.5, pz);
        scene.add(post);
      }
    }
  };
  for (const z of [-430, -337, 230]) stairDecal(147, 166, z - 2.4, z + 2.4, 'x', 0xc084fc);
  SIERRA_METRO_STATIONS.forEach((st, i) => {
    if (i === 0 || deepFlags[i]) return;
    stairDecal(st.x + 5.8 - 2.4, st.x + 5.8 + 2.4, st.z - 15.5, st.z + 15.5, 'z', 0x2dd4bf);
  });

  // Señalización de entradas al metro: baliza luminosa + cartel "BAJAR" (las escaleras quedan bajo la calle)
  const entrances: Array<{ x: number; z: number; label: string; color: number; css: string }> = [
    ...[-430, -337, 230].map((z) => ({ x: 172, z, label: 'METRO L2 · BAJAR [E]', color: 0xc084fc, css: '#7e22ce' })),
    ...SIERRA_METRO_STATIONS.slice(1).map((st, k) => ({ ...sierraEntrance(k + 1), label: deepFlags[k + 1] ? 'METRO L3 · ASCENSOR [E]' : 'METRO L3 · BAJAR [E]', color: 0x2dd4bf, css: '#0f766e' })),
  ];
  for (const en of entrances) {
    const gy = heightAt(en.x, en.z);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, 40, 20, 1, true),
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
