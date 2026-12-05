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
    const width = 3 + 55 * Math.pow(t, 2.2);
    for (let j = 0; j <= ACROSS; j++) {
      const z = mid + (j / ACROSS - 0.5) * width;
      // En el tramo final el cauce desciende suavemente hasta el nivel del Rímac urbano
      const join = 1 - THREE.MathUtils.smoothstep(x, 405, 411);
      verts.push(x, THREE.MathUtils.lerp(heightAt(Math.max(x, 405.5), z) + 0.6, -0.08, join), z);
      uvs.push(x / 30, z / 30);
      if (i < STEPS && j < ACROSS) {
        const a = i * (ACROSS + 1) + j;
        const b = a + ACROSS + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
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
}
