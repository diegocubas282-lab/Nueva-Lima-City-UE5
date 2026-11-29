import * as THREE from 'three';
import { DIAGONAL_AVENUES } from './roads';

const XS = [-265, -130, 0, 130, 260, 390];
const ZS = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];

/** Distancia al borde de la pista más cercana. */
function distanceToAvenue(x: number, z: number): number {
  let best = Math.min(...XS.map((rx) => Math.abs(x - rx) - 14), ...ZS.map((rz) => Math.abs(z - rz) - 14));
  for (const points of DIAGONAL_AVENUES) {
    for (let i = 0; i + 1 < points.length; i++) {
      const [ax, az] = points[i];
      const dx = points[i + 1][0] - ax;
      const dz = points[i + 1][1] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - 12);
    }
  }
  return best;
}

export interface Footprint {
  x: number;
  z: number;
  w: number;
  d: number;
}

const HOUSE = 7;
const BUCKET = 24;
const grid = new Map<string, Array<{ x: number; z: number; h: number }>>();

/** Casa que toca el punto (con holgura `radius`), o undefined. */
export function houseAt(x: number, y: number, z: number, radius = 0) {
  const gx = Math.floor(x / BUCKET);
  const gz = Math.floor(z / BUCKET);
  const reach = HOUSE / 2 + radius;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const hit = grid
        .get(`${gx + i},${gz + j}`)
        ?.find((h) => Math.abs(x - h.x) < reach && Math.abs(z - h.z) < reach && y < h.h && y > -1.7);
      if (hit) return { x: hit.x, z: hit.z, half: HOUSE / 2 };
    }
  }
  return undefined;
}

function windowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e8e4dc';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#334155';
  for (const x of [8, 40]) for (const y of [8, 36]) ctx.fillRect(x, y, 16, 18);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Barrios con manzanas en distintos ángulos que rellenan el espacio entre avenidas. */
export function buildNeighborhoods(
  scene: THREE.Scene,
  occupied: Footprint[],
  keepClear: Array<[number, number]>,
  streetMaterial: THREE.Material
) {
  grid.clear();
  // Todo lo ya construido (parques, plazas, pista de aterrizaje, locales) queda libre
  const box = new THREE.Box3();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    box.setFromObject(mesh);
    const w = box.max.x - box.min.x;
    const d = box.max.z - box.min.z;
    if (w < 130 && d < 130 && box.max.y > 0.5 && box.min.y < 4 && w * d > 1) {
      occupied.push({ x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, w, d });
    }
  });
  let seed = 11;
  const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const wallGeo = new THREE.BoxGeometry(1, 1, 1);
  const wallMat = new THREE.MeshStandardMaterial({ map: windowTexture(), roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const palette = [0xf1d9b5, 0xd9896a, 0x9cc3d5, 0xe9c46a, 0xf4f1ea, 0xb5c99a, 0xd8a7b1, 0xc7a27c];
  const roofs = [0x8a4b38, 0x6b7280, 0x94613f, 0x4b5563];
  const angles = [0, 0.5, -0.38, 0.78, -0.65, 0.22, -0.18, 1.05];
  const clear = (x: number, z: number, margin: number) =>
    distanceToAvenue(x, z) > margin &&
    !(z > -420 && z < -340) &&
    !occupied.some((o) => Math.abs(x - o.x) < o.w / 2 + margin && Math.abs(z - o.z) < o.d / 2 + margin) &&
    !(x > 26 && x < 104 && z > -39 && z < 39) &&
    !(x > 22 && x < 108 && z > -573 && z < -487) &&
    !keepClear.some(([kx, kz]) => Math.hypot(x - kx, z - kz) < margin + 5);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const streetVerts: number[] = [];

  for (let i = 0; i + 1 < XS.length; i++) {
    for (let j = 0; j + 1 < ZS.length; j++) {
      const x0 = XS[i];
      const x1 = XS[i + 1];
      const z0 = ZS[j];
      const z1 = ZS[j + 1];
      const angle = angles[(i * 3 + j * 5) % angles.length];
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const toWorld = (u: number, v: number): [number, number] => [
        (x0 + x1) / 2 + u * cos + v * sin,
        (z0 + z1) / 2 - u * sin + v * cos,
      ];
      const inside = (x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1;
      const houses: Array<[number, number, number]> = [];

      for (let v = -100; v <= 100; v += 21) {
        // Calle local, dibujada solo en los tramos libres
        for (let u = -100; u < 100; u += 6) {
          const [ax, az] = toWorld(u, v);
          const [bx, bz] = toWorld(u + 6, v);
          if (!inside(ax, az) || !clear(ax, az, 1) || !clear(bx, bz, 1)) continue;
          const nx = sin * 2.4;
          const nz = cos * 2.4;
          streetVerts.push(
            ax - nx, 0.035, az - nz, ax + nx, 0.035, az + nz, bx - nx, 0.035, bz - nz,
            ax + nx, 0.035, az + nz, bx + nx, 0.035, bz + nz, bx - nx, 0.035, bz - nz
          );
        }
        for (let u = -100; u <= 100; u += 8.6) {
          for (const side of [-6.4, 6.4]) {
            const [x, z] = toWorld(u, v + side);
            if (!inside(x, z) || !clear(x, z, 4.6) || houseAt(x, 0, z, HOUSE / 2 + 0.6)) continue;
            const h = 4 + Math.floor(rand() * rand() * 4) * 3;
            houses.push([x, z, h]);
            const key = `${Math.floor(x / BUCKET)},${Math.floor(z / BUCKET)}`;
            const list = grid.get(key);
            if (list) list.push({ x, z, h });
            else grid.set(key, [{ x, z, h }]);
          }
        }
      }
      if (!houses.length) continue;

      const walls = new THREE.InstancedMesh(wallGeo, wallMat, houses.length);
      const tops = new THREE.InstancedMesh(wallGeo, roofMat, houses.length);
      houses.forEach(([x, z, h], n) => {
        dummy.rotation.set(0, angle, 0);
        dummy.position.set(x, h / 2, z);
        dummy.scale.set(HOUSE, h, HOUSE);
        dummy.updateMatrix();
        walls.setMatrixAt(n, dummy.matrix);
        walls.setColorAt(n, color.setHex(palette[Math.floor(rand() * palette.length)]));
        dummy.position.y = h + 0.25;
        dummy.scale.set(HOUSE + 0.5, 0.5, HOUSE + 0.5);
        dummy.updateMatrix();
        tops.setMatrixAt(n, dummy.matrix);
        tops.setColorAt(n, color.setHex(roofs[Math.floor(rand() * roofs.length)]));
      });
      for (const mesh of [walls, tops]) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        scene.add(mesh);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(streetVerts, 3));
  geo.computeVertexNormals();
  const streets = new THREE.Mesh(geo, streetMaterial);
  streets.receiveShadow = true;
  streets.name = 'streets';
  scene.add(streets);
}
