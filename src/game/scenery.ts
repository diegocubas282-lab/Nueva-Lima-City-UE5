import * as THREE from 'three';
import { houseAt } from './houses';
import { DIAGONAL_AVENUES } from './roads';
import { hillHeightAt } from './terrain';

/** Tono del suelo entre la ciudad (x = 405) y la sierra (x = 490). */
export function paintFoothill(geometry: THREE.BufferGeometry, offsetX: number) {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const urban = new THREE.Color(0xa59a8c);
  const earth = new THREE.Color(0xc2ad84);
  const grass = new THREE.Color(0xc9d1a8);
  const tone = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offsetX;
    const noise = Math.sin(pos.getZ(i) * 0.07 + x * 0.11) * 0.12 * Math.sin(Math.PI * THREE.MathUtils.clamp((x - 405) / 85, 0, 1));
    const t = THREE.MathUtils.clamp((x - 405) / 85 + noise, 0, 1);
    if (t < 0.5) tone.copy(urban).lerp(earth, t * 2);
    else tone.copy(earth).lerp(grass, t * 2 - 1);
    tone.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Vegetación que aumenta hacia la sierra y árboles en las veredas de la ciudad. */
export function buildScenery(scene: THREE.Scene, blocked: (x: number, z: number) => boolean) {
  let seed = 23;
  const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const dummy = new THREE.Object3D();
  const scatter = (
    geo: THREE.BufferGeometry,
    color: number,
    spots: Array<[number, number, number]>,
    lift: number
  ) => {
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }), spots.length);
    spots.forEach(([x, y, z], i) => {
      const s = 0.75 + rand() * 0.55;
      dummy.position.set(x, y + lift * s, z);
      dummy.scale.setScalar(s);
      dummy.rotation.y = rand() * Math.PI * 2;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  };

  const foothill = (count: number): Array<[number, number, number]> => {
    const out: Array<[number, number, number]> = [];
    for (let i = 0; i < count * 4 && out.length < count; i++) {
      const x = 410 + Math.sqrt(rand()) * 180; // más densidad hacia el este
      const z = -870 + rand() * 1280;
      if (Math.abs(Math.abs(z) - 195) < 15 || Math.abs(z + 380) < 36 || blocked(x, z)) continue;
      const y = x > 490 ? hillHeightAt(x, z) : Math.max(0, ((x - 405) / 85) * 14);
      out.push([x, y, z]);
    }
    return out;
  };
  scatter(new THREE.IcosahedronGeometry(1), 0x5f7f3f, foothill(900), 0.5);
  scatter(new THREE.DodecahedronGeometry(1.1), 0x8b8378, foothill(260), 0.4);
  scatter(new THREE.ConeGeometry(2, 6.5, 8), 0x3f6b3a, foothill(240), 2.9);

  // Árboles en las veredas
  const trees: Array<[number, number, number]> = [];
  const nearDiagonal = (x: number, z: number) =>
    DIAGONAL_AVENUES.some((line) =>
      line.some(([ax, az], i) => {
        if (i + 1 === line.length) return false;
        const dx = line[i + 1][0] - ax;
        const dz = line[i + 1][1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
        return Math.hypot(x - ax - dx * t, z - az - dz * t) < 13.5;
      })
    );
  const xs = [-130, 130, 260];
  const zs = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];
  const allX = [-265, -130, 0, 130, 260, 390];
  const add = (x: number, z: number) => {
    if (!nearDiagonal(x, z) && !houseAt(x, 0, z, 1.5) && !blocked(x, z) && !(z > -425 && z < -335)) trees.push([x, 0, z]);
  };
  for (const x of xs) {
    for (let z = -850; z < 320; z += 19) {
      if (zs.every((rz) => Math.abs(z - rz) > 18)) [-14.6, 14.6].forEach((d) => add(x + d, z));
    }
  }
  for (const z of zs) {
    for (let x = -255; x < 380; x += 19) {
      if (allX.every((rx) => Math.abs(x - rx) > 18)) [-14.6, 14.6].forEach((d) => add(x, z + d));
    }
  }
  scatter(new THREE.CylinderGeometry(0.16, 0.22, 2.6, 6), 0x6b4a2f, trees, 1.3);
  seed = 23;
  scatter(new THREE.IcosahedronGeometry(1.35, 1), 0x4d7c45, trees, 3.2);
}
