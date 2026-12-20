import { armendarizPath } from './armendariz';
import { HILL_LINKS, HILL_LOOP, HILL_VILLAGE_LINKS } from './terrain';

/** Red vial: cada vehículo avanza por su carril de un nodo al siguiente. */
interface Node {
  x: number;
  z: number;
  next: number[];
}

const nodes: Node[] = [];
const addNode = (x: number, z: number) => nodes.push({ x, z, next: [] }) - 1;
const link = (a: number, b: number) => {
  nodes[a].next.push(b);
  nodes[b].next.push(a);
};

const XS = [-265, -130, 0, 130, 260, 390];
const ZS = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];
const BRIDGE_XS = [-130, 0, 130, 260];
const grid = XS.map((x) => ZS.map((z) => addNode(x, z)));

// Rotonda de Javier Prado: el nodo central anterior hacía que la IA trazara
// una línea recta por la torre/isleta. Se sustituye por un anillo de circulación.
const roundaboutZ = -195;
const roundaboutCenterX = 0;
const roundaboutCenterNode = grid[XS.indexOf(roundaboutCenterX)][ZS.indexOf(roundaboutZ)];
XS.forEach((x, i) => {
  ZS.forEach((z, j) => {
    if (i + 1 < XS.length) {
      const a = grid[i][j], b = grid[i + 1][j];
      if (a !== roundaboutCenterNode && b !== roundaboutCenterNode) link(a, b);
    }
    const crossesRiver = z === -465;
    if (j + 1 < ZS.length && (!crossesRiver || BRIDGE_XS.includes(x))) {
      const a = grid[i][j], b = grid[i][j + 1];
      if (a !== roundaboutCenterNode && b !== roundaboutCenterNode) link(a, b);
    }
  });
});

const roundaboutRadius = 40;
const roundaboutNodes = Array.from({ length: 12 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 12;
  return addNode(
    roundaboutCenterX + Math.sin(angle) * roundaboutRadius,
    roundaboutZ - Math.cos(angle) * roundaboutRadius
  );
});
roundaboutNodes.forEach((node, i) => link(node, roundaboutNodes[(i + 1) % roundaboutNodes.length]));

// Cuatro accesos enlazados al borde exterior del anillo, sin atravesar su centro.
const roundaboutEntries = [
  { gridNode: grid[XS.indexOf(0)][ZS.indexOf(-325)], x: 0, z: -243.5, ringIndex: 0 },
  { gridNode: grid[XS.indexOf(130)][ZS.indexOf(-195)], x: 48.5, z: -195, ringIndex: 3 },
  { gridNode: grid[XS.indexOf(0)][ZS.indexOf(-65)], x: 0, z: -146.5, ringIndex: 6 },
  { gridNode: grid[XS.indexOf(-130)][ZS.indexOf(-195)], x: -48.5, z: -195, ringIndex: 9 },
];
roundaboutEntries.forEach((entry) => {
  const connector = addNode(entry.x, entry.z);
  link(entry.gridNode, connector);
  link(connector, roundaboutNodes[entry.ringIndex]);
});

// Acceso al aeropuerto
const gate = addNode(-195, -905);
const turnoff = addNode(-195, -855);
const parking = addNode(-35, -905);
link(grid[0][0], turnoff);
link(turnoff, grid[1][0]);
link(turnoff, gate);
link(gate, parking);

// Circuito de Playas y extremo inferior de la Bajada Armendáriz.
const coast = [-855, -500, -150, 150, 225, 325].map((z) => addNode(-335, z));
coast.slice(1).forEach((n, i) => link(coast[i], n));

// Conexión de tráfico por la rampa diagonal real: Lima (-265, 55)
// hasta el circuito de playas (-335, 225), sin teletransportes ni atajos.
const armendarizPts = armendarizPath(8).map(([x, z]) => addNode(x, z));
link(armendarizPts[0], grid[0][ZS.indexOf(65)]);
armendarizPts.slice(1).forEach((n, i) => link(armendarizPts[i], n));
link(armendarizPts[armendarizPts.length - 1], coast[4]);

// Carreteras de los cerros
const loop = HILL_LOOP.map(([x, z]) => addNode(x, z));
loop.forEach((n, i) => link(n, loop[(i + 1) % loop.length]));
HILL_LINKS.forEach((l) => {
  let prev = grid[XS.length - 1][ZS.indexOf(l.cityZ)];
  l.points.forEach(([x, z]) => {
    const n = addNode(x, z);
    link(prev, n);
    prev = n;
  });
  link(prev, loop[l.loopIndex]);
});

// Ramales de tráfico hasta los pórticos exteriores; no atraviesan las plazas.
HILL_VILLAGE_LINKS.forEach((villageLink) => {
  let previous = loop[villageLink.loopIndex];
  villageLink.points.slice(1).forEach(([x, z]) => {
    const current = addNode(x, z);
    link(previous, current);
    previous = current;
  });
});

// Corredor del Metropolitano. En Javier Prado se desvía por el anillo
// de la rotonda; el tramo recto x=0 atravesaba la isleta y provocaba choques.
const brtPoints: Array<[number, number]> = [
  [0, -250], [0, -243.5], [20, -240], [34, -224],
  [40, -195], [34, -166], [20, -150], [0, -146.5],
  [0, -65], [0, 65], [0, 255],
];
const brt = brtPoints.map(([x, z]) => addNode(x, z));
brt.slice(1).forEach((n, i) => link(brt[i], n));
const brtSet = new Set(brt);

export interface Route {
  from: number;
  to: number;
  stuck: number;
  waiting: number;
}

function laneOffset(a: number, b: number): number {
  if (brtSet.has(a)) return 4.8;
  const A = nodes[a];
  const B = nodes[b];
  // En la avenida del Metropolitano los demás van por fuera de las barreras
  return A.x === 0 && B.x === 0 ? 10 : A.x > 400 || B.x > 400 ? 4.5 : 6.5;
}

function distanceToSegment(x: number, z: number, a: number, b: number): number {
  const A = nodes[a];
  const B = nodes[b];
  const dx = B.x - A.x;
  const dz = B.z - A.z;
  const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - A.x - dx * t, z - A.z - dz * t);
}

export function nearestRoute(x: number, z: number, heading: number, bus: boolean): Route {
  let from = 0;
  let to = 0;
  let best = Infinity;
  nodes.forEach((node, a) => {
    if (brtSet.has(a) !== bus) return;
    for (const b of node.next) {
      if (b < a) continue;
      const d = distanceToSegment(x, z, a, b);
      if (d < best) {
        best = d;
        from = a;
        to = b;
      }
    }
  });
  const along = Math.sin(heading) * (nodes[to].x - nodes[from].x) + Math.cos(heading) * (nodes[to].z - nodes[from].z);
  return along >= 0 ? { from, to, stuck: 0, waiting: 0 } : { from: to, to: from, stuck: 0, waiting: 0 };
}

/** Punto del carril derecho a `ahead` metros del nodo `from`. */
function lanePoint(route: Route, ahead: number) {
  const A = nodes[route.from];
  const B = nodes[route.to];
  const len = Math.hypot(B.x - A.x, B.z - A.z);
  const fx = (B.x - A.x) / len;
  const fz = (B.z - A.z) / len;
  const off = laneOffset(route.from, route.to);
  const t = Math.max(0, Math.min(len, ahead));
  return { x: A.x + fx * t - fz * off, z: A.z + fz * t + fx * off, fx, fz, len, off };
}

/** Punto aleatorio sobre una calle (no del corredor del Metropolitano) a minR..maxR del centro dado. */
export function randomRoadSpot(cx: number, cz: number, minR: number, maxR: number, accept?: (x: number, z: number) => boolean): { route: Route; x: number; z: number } | null {
  for (let tries = 0; tries < 60; tries++) {
    const a = Math.floor(Math.random() * nodes.length);
    if (brtSet.has(a) || !nodes[a].next.length) continue;
    const b = nodes[a].next[Math.floor(Math.random() * nodes[a].next.length)];
    if (brtSet.has(b)) continue;
    const t = 0.2 + Math.random() * 0.6;
    const x = nodes[a].x + (nodes[b].x - nodes[a].x) * t;
    const z = nodes[a].z + (nodes[b].z - nodes[a].z) * t;
    const d = Math.hypot(x - cx, z - cz);
    if (d < minR || d > maxR) continue;
    if (accept && !accept(x, z)) continue;
    const route: Route = { from: a, to: b, stuck: 0, waiting: 0 };
    const lane = laneStart(route, x, z);
    return { route, x: lane.x, z: lane.z };
  }
  return null;
}

export function laneStart(route: Route, x: number, z: number) {
  const A = nodes[route.from];
  const p = lanePoint(route, 0);
  const along = (x - A.x) * p.fx + (z - A.z) * p.fz;
  return lanePoint(route, along);
}

/** Devuelve el rumbo para seguir el carril y cuánto falta para doblar. */
export function steer(route: Route, x: number, z: number): { heading: number; turning: boolean; lost: boolean } {
  const A = nodes[route.from];
  let p = lanePoint(route, 0);
  let along = (x - A.x) * p.fx + (z - A.z) * p.fz;
  if (p.len - along < p.off + 3) {
    const choices = nodes[route.to].next.filter((n) => n !== route.from);
    const next = choices.length ? choices[Math.floor(Math.random() * choices.length)] : route.from;
    route.from = route.to;
    route.to = next;
    const B = nodes[route.from];
    p = lanePoint(route, 0);
    along = (x - B.x) * p.fx + (z - B.z) * p.fz;
  }
  const target = lanePoint(route, Math.max(0, along) + 9);
  const here = lanePoint(route, along);
  const heading = Math.atan2(target.x - x, target.z - z);
  return {
    heading,
    turning: p.len - along < 22 || Math.hypot(here.x - x, here.z - z) > 3,
    lost: distanceToSegment(x, z, route.from, route.to) > 30,
  };
}

export function reverseRoute(route: Route) {
  [route.from, route.to] = [route.to, route.from];
}
