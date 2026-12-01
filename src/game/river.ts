import * as THREE from 'three';
import { MOUNTAIN } from './terrain';

type HeightAt = (x: number, z: number) => number;

/** El Río Rímac nace en la montaña, baja por la ladera y cae al cauce de la ciudad. */
export function buildRiverSource(scene: THREE.Scene, water: THREE.Texture, heightAt: HeightAt) {
  const mat = new THREE.MeshStandardMaterial({
    map: water,
    roughness: 0.2,
    metalness: 0.55,
    emissive: 0x075985,
    emissiveIntensity: 0.3,
    side: THREE.DoubleSide,
  });
  const springX = MOUNTAIN.x - 18;
  const mouthX = 405;
  const STEPS = 150;
  const ACROSS = 18;
  const verts: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS; // 0 = manantial, 1 = ciudad
    const x = THREE.MathUtils.lerp(springX, mouthX, t);
    const mid = MOUNTAIN.z + Math.sin(t * Math.PI * 3) * 9 * Math.sin(t * Math.PI);
    const width = 3 + 49 * Math.pow(t, 2.2);
    for (let j = 0; j <= ACROSS; j++) {
      const z = mid + (j / ACROSS - 0.5) * width;
      verts.push(x, heightAt(x, z) + 0.6, z);
      uvs.push(x / 30, z / 30);
      if (i < STEPS && j < ACROSS) {
        const a = i * (ACROSS + 1) + j;
        const b = a + ACROSS + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  // Cascada final hasta el nivel del río en la ciudad
  const base = verts.length / 3;
  [[405, 0.6], [402, -0.6], [399, -3.1]].forEach(([x, y]) => {
    verts.push(x, y, MOUNTAIN.z - 26, x, y, MOUNTAIN.z + 26);
    uvs.push(x / 4, 0, x / 4, 2);
  });
  for (let k = 0; k < 2; k++) {
    const a = base + k * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const river = new THREE.Mesh(geo, mat);
  river.name = 'river';
  scene.add(river);

  // Rocas alrededor del manantial y espuma al pie de la cascada
  const rock = new THREE.MeshStandardMaterial({ color: 0x6b6560, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 11; i++) {
    const a = Math.PI * (-0.75 + (i / 10) * 1.5);
    const x = springX + Math.cos(a) * 6;
    const z = MOUNTAIN.z + Math.sin(a) * 6;
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(2 + (i % 3)), rock);
    mesh.position.set(x, heightAt(x, z) + 0.8, z);
    scene.add(mesh);
  }
  const foam = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.6, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8 + (i % 4) * 0.25), foam);
    mesh.position.set(398.5 + (i % 3) * 0.5, -3.2, MOUNTAIN.z - 25 + i * 3.8);
    scene.add(mesh);
  }
}
