import { HILL_LINKS, HILL_LOOP, HILL_VILLAGE_GATES, HILL_VILLAGE_LINKS } from './terrain';

type Point = [number, number];
const X_ROADS = [-265, -130, 0, 130, 260, 390];
const Z_ROADS = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];
const BRIDGES = [-130, 0, 130, 260];

function nearestValue(value: number, values: number[]): number {
  return values.reduce((best, candidate) =>
    Math.abs(candidate - value) < Math.abs(best - value) ? candidate : best
  , values[0]);
}

function nearestLoopIndex(x: number, z: number): number {
  let best = 0;
  for (let i = 1; i < HILL_LOOP.length; i++) {
    if (Math.hypot(HILL_LOOP[i][0] - x, HILL_LOOP[i][1] - z) <
        Math.hypot(HILL_LOOP[best][0] - x, HILL_LOOP[best][1] - z)) best = i;
  }
  return best;
}

function pathLength(points: Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return length;
}

function shortestLoopPath(from: number, to: number): Point[] {
  const count = HILL_LOOP.length;
  const forward: Point[] = [];
  const backward: Point[] = [];
  let index = from;
  while (index !== to) { index = (index + 1) % count; forward.push(HILL_LOOP[index]); }
  index = from;
  while (index !== to) { index = (index - 1 + count) % count; backward.push(HILL_LOOP[index]); }
  return pathLength([HILL_LOOP[from], ...forward]) <= pathLength([HILL_LOOP[from], ...backward]) ? forward : backward;
}

function gridRoute(startX: number, startZ: number, targetX: number, targetZ: number): Point[] {
  const startRoadX = nearestValue(startX, X_ROADS);
  const startRoadZ = nearestValue(startZ, Z_ROADS);
  const endRoadX = nearestValue(targetX, X_ROADS);
  const endRoadZ = nearestValue(targetZ, Z_ROADS);
  const points: Point[] = [[startX, startZ]];
  const crossesRimac = (startZ > -358 && targetZ < -402) || (startZ < -402 && targetZ > -358);
  if (crossesRimac) {
    const bridgeX = nearestValue((startX + targetX) * 0.5, BRIDGES);
    points.push([startX, startRoadZ], [bridgeX, startRoadZ], [bridgeX, endRoadZ], [targetX, endRoadZ]);
  } else {
    points.push([startRoadX, startZ], [startRoadX, endRoadZ], [endRoadX, endRoadZ]);
  }
  points.push([targetX, targetZ]);
  return points;
}

function urbanRoute(startX: number, startZ: number, targetX: number, targetZ: number): Point[] {
  const onIsland = (x:number,z:number) => Math.hypot((x + 760) / 100, (z + 220) / 66) <= 1;
  const startsOnIsland = onIsland(startX,startZ);
  const endsOnIsland = onIsland(targetX,targetZ);
  const startsOnCoast = startX < -290;
  const endsOnCoast = targetX < -290;

  if (startsOnIsland && endsOnIsland) return [[startX,startZ],[targetX,targetZ]];
  if (endsOnIsland) {
    const toMainlandDock = startsOnCoast
      ? [[startX,startZ],[-335,startZ],[-335,-220],[-407,-220]] as Point[]
      : [
          ...gridRoute(startX,startZ,-265,55),
          [-314,55],[-314,225],[-335,225],[-335,-220],[-407,-220],
        ] as Point[];
    return [...toMainlandDock,[-650,-220],[targetX,targetZ]];
  }
  if (startsOnIsland) {
    const ferryExit: Point[] = [[startX,startZ],[-650,-220],[-407,-220],[-335,-220]];
    if (targetX < -290) return [...ferryExit,[-335,targetZ],[targetX,targetZ]];
    return [
      ...ferryExit,[-335,225],[-314,225],[-314,55],[-265,55],
      ...gridRoute(-265,55,targetX,targetZ).slice(1),
    ];
  }
  if (startsOnCoast && endsOnCoast) {
    return [[startX,startZ],[-335,startZ],[-335,targetZ],[targetX,targetZ]];
  }
  if (endsOnCoast) {
    return [
      ...gridRoute(startX,startZ,-265,55),
      [-314,55],[-314,225],[-335,225],[-335,targetZ],[targetX,targetZ],
    ];
  }
  if (startsOnCoast) {
    return [
      [startX,startZ],[-335,startZ],[-335,225],[-314,225],[-314,55],[-265,55],
      ...gridRoute(-265,55,targetX,targetZ).slice(1),
    ];
  }
  return gridRoute(startX,startZ,targetX,targetZ);
}

export function buildWaypointRoute(startX: number, startZ: number, targetX: number, targetZ: number): Point[] {
  const startInSierra = startX >= 490;
  const targetInSierra = targetX >= 490;
  if (!startInSierra && !targetInSierra) return urbanRoute(startX, startZ, targetX, targetZ);

  if (targetInSierra) {
    const villageIndex = HILL_VILLAGE_GATES.findIndex((village) =>
      Math.hypot(targetX - village.x, targetZ - village.z) < 85 ||
      Math.hypot(targetX - village.gateX, targetZ - village.gateZ) < 24
    );
    const destination: Point = villageIndex >= 0
      ? [HILL_VILLAGE_GATES[villageIndex].gateX, HILL_VILLAGE_GATES[villageIndex].gateZ]
      : [targetX, targetZ];
    const targetLoopIndex = villageIndex >= 0 ? HILL_VILLAGE_LINKS[villageIndex].loopIndex : nearestLoopIndex(destination[0], destination[1]);
    const points: Point[] = [[startX, startZ]];
    if (startInSierra) {
      const startLoopIndex = nearestLoopIndex(startX, startZ);
      points.push(HILL_LOOP[startLoopIndex], ...shortestLoopPath(startLoopIndex, targetLoopIndex));
    } else {
      const entry = HILL_LINKS.reduce((best, candidate) =>
        Math.hypot(startX - 414, startZ - candidate.cityZ) < Math.hypot(startX - 414, startZ - best.cityZ) ? candidate : best
      , HILL_LINKS[0]);
      points.push(...urbanRoute(startX, startZ, 414, entry.cityZ).slice(1));
      points.push(...entry.points, HILL_LOOP[entry.loopIndex]);
      points.push(...shortestLoopPath(entry.loopIndex, targetLoopIndex));
    }
    if (villageIndex >= 0) points.push(...HILL_VILLAGE_LINKS[villageIndex].points.slice(1));
    else points.push(destination);
    return points;
  }

  const exit = HILL_LINKS.reduce((best, candidate) =>
    Math.hypot(targetX - 414, targetZ - candidate.cityZ) < Math.hypot(targetX - 414, targetZ - best.cityZ) ? candidate : best
  , HILL_LINKS[0]);
  const startLoopIndex = nearestLoopIndex(startX, startZ);
  return [
    [startX, startZ],
    HILL_LOOP[startLoopIndex],
    ...shortestLoopPath(startLoopIndex, exit.loopIndex),
    ...[...exit.points].reverse(),
    ...urbanRoute(414, exit.cityZ, targetX, targetZ).slice(1),
  ];
}
