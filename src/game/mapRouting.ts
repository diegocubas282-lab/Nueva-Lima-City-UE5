/** GPS: camino más corto sobre las vías que realmente existen en el mapa. */
import { armendarizPath } from './armendariz';
import { AIRPORT_ROADS } from './airportLayout';
import { HILL_LINKS, HILL_LOOP, HILL_VILLAGE_LINKS } from './terrain';

type Point = [number, number];

export const X_ROADS = [-265, -130, 0, 130, 260, 390];
export const Z_ROADS = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];
const BRIDGES = [-130, 0, 130, 260];

const nodes: Point[] = [];
const edges: Array<Array<{ to: number; cost: number }>> = [];
const segments: Array<[number, number]> = [];
const ids = new Map<string, number>();

function node([x, z]: Point): number {
  const key = `${Math.round(x)},${Math.round(z)}`;
  let id = ids.get(key);
  if (id === undefined) {
    id = nodes.push([x, z]) - 1;
    edges.push([]);
    ids.set(key, id);
  }
  return id;
}

function road(line: Point[], weight = 1) {
  for (let i = 0; i + 1 < line.length; i++) {
    const a = node(line[i]);
    const b = node(line[i + 1]);
    if (a === b) continue;
    const cost = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]) * weight;
    edges[a].push({ to: b, cost });
    edges[b].push({ to: a, cost });
    segments.push([a, b]);
  }
}

// Avenidas. El Rímac (entre z=-465 y z=-325) solo se cruza por los puentes.
for (const x of X_ROADS) {
  const zs = x === -265 ? [...Z_ROADS.slice(0, 7), 55, ...Z_ROADS.slice(7)] : Z_ROADS;
  for (let i = 0; i + 1 < zs.length; i++) {
    if (zs[i] === -465 && !BRIDGES.includes(x)) continue;
    if (x === 0 && (zs[i] === -195 || zs[i + 1] === -195)) continue; // la rotonda sustituye el cruce
    road([[x, zs[i]], [x, zs[i + 1]]]);
  }
}
for (const z of Z_ROADS) {
  // El desvío al aeropuerto parte la avenida z=-855
  const xs = z === -855 ? [-265, -195, ...X_ROADS.slice(1)] : X_ROADS;
  if (z === -195) {
    // Rotonda de Javier Prado: la avenida no atraviesa la torre, entra al anillo y lo rodea.
    for (let i = 0; i + 1 < xs.length; i++) if (xs[i] !== 0 && xs[i + 1] !== 0) road([[xs[i], z], [xs[i + 1], z]]);
  } else road(xs.map((x): Point => [x, z]));
}
{
  const R = 40, cz = -195;
  const ring: Point[] = Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 12;
    return [Math.sin(a) * R, cz - Math.cos(a) * R];
  });
  road([...ring, ring[0]]);
  // Accesos: norte (z=-325), este (x=130), sur (z=-65) y oeste (x=-130) enlazan con el anillo
  road([[0, -325], [0, -243.5], ring[0]]);
  road([[130, cz], [48.5, cz], ring[3]]);
  road([[0, -65], [0, -146.5], ring[6]]);
  road([[-130, cz], [-48.5, cz], ring[9]]);
}
// Costa Verde, bajada Armendáriz, muelle, ferry e isla
road([[-335, -855], [-335, -500], [-335, -220], [-335, -150], [-335, 150], [-335, 225], [-335, 325]]);
road(armendarizPath(8));
road([[-335, -220], [-386, -220], [-428, -220]]);
road([[-428, -220], [-639, -220]], 1.5);
road([[-639, -220], [-661, -220], [-702, -220]]);
// Sendero circular de la isla (mismo trazado que el camino dibujado)
road(Array.from({ length: 25 }, (_, i): Point => {
  const t = (i / 24) * Math.PI * 2;
  return [-760 + Math.cos(t) * 58, -220 + Math.sin(t) * 42];
}));
AIRPORT_ROADS.forEach((line) => road(line));
// Sierra
road([...HILL_LOOP, HILL_LOOP[0]]);
HILL_LINKS.forEach((l) => road([[390, l.cityZ], ...l.points, HILL_LOOP[l.loopIndex]]));
HILL_VILLAGE_LINKS.forEach((l) => road([HILL_LOOP[l.loopIndex], ...l.points.slice(1)]));

/** Zonas separadas por el agua o el acantilado: el acceso a pie no puede saltar entre ellas. */
function zone([x, z]: Point): string {
  if (x < -600) return 'isla';
  if (x < -300) return 'costa';
  if (x < 405 && z > -405 && z < -355) return 'rio';
  if (x < 405) return z < -380 ? 'norte' : 'sur';
  return 'sierra';
}

interface Snap {
  point: Point;
  a: number;
  b: number;
}

function snap(p: Point): Snap {
  let best: Snap | null = null;
  let bestDistance = Infinity;
  const from = zone(p);
  for (const [a, b] of segments) {
    const [ax, az] = nodes[a];
    const [bx, bz] = nodes[b];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz)));
    const point: Point = [ax + dx * t, az + dz * t];
    const to = zone(point);
    if (from !== 'rio' && to !== from) continue;
    const distance = Math.hypot(p[0] - point[0], p[1] - point[1]);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { point, a, b };
    }
  }
  return best ?? { point: p, a: 0, b: 0 };
}

export function buildWaypointRoute(startX: number, startZ: number, targetX: number, targetZ: number): Point[] {
  const start = snap([startX, startZ]);
  const goal = snap([targetX, targetZ]);
  const ends: Point[] = [[startX, startZ], start.point];
  const tail: Point[] = [goal.point, [targetX, targetZ]];
  if ((start.a === goal.a && start.b === goal.b) || (start.a === goal.b && start.b === goal.a)) return [...ends, ...tail];

  const distanceTo = (p: Point, n: number) => Math.hypot(p[0] - nodes[n][0], p[1] - nodes[n][1]);
  const cost = nodes.map(() => Infinity);
  const previous = nodes.map(() => -1);
  const open = new Set<number>([start.a, start.b]);
  cost[start.a] = distanceTo(start.point, start.a);
  cost[start.b] = distanceTo(start.point, start.b);
  while (open.size) {
    let u = -1;
    for (const n of open) if (u < 0 || cost[n] < cost[u]) u = n;
    open.delete(u);
    for (const { to, cost: step } of edges[u]) {
      if (cost[u] + step < cost[to]) {
        cost[to] = cost[u] + step;
        previous[to] = u;
        open.add(to);
      }
    }
  }
  const last = cost[goal.a] + distanceTo(goal.point, goal.a) <= cost[goal.b] + distanceTo(goal.point, goal.b) ? goal.a : goal.b;
  const path: Point[] = [];
  for (let n = last; n >= 0; n = previous[n]) path.unshift(nodes[n]);
  return [...ends, ...path, ...tail];
}

/** Tramos de la red vial, para auditorías de transitabilidad. */
export const roadSegments = (): Array<[Point, Point]> => segments.map(([a, b]) => [nodes[a], nodes[b]]);
