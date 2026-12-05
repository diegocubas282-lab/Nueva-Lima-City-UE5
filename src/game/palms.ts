import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LIMA_BUILDINGS, WORLD_COLLIDERS, groundHeightAt, isOnBridge } from './world';

const X_ROADS = [-265, -130, 0, 130, 260, 390];
const Z_ROADS = [-855, -725, -595, -465, -325, -195, -65, 65, 195, 325];

/** Palmeras en las veredas de las avenidas (estética de postal costera tipo Vice City). Sin colisión. */
export function buildPalmTrees(scene: THREE.Scene): void {
  // Tronco: tres tramos ligeramente curvados
  const trunkParts: THREE.BufferGeometry[] = [];
  const segs = 4;
  for (let i = 0; i < segs; i++) {
    const r0 = 0.3 - i * 0.04;
    const g = new THREE.CylinderGeometry(r0 - 0.04, r0, 1.9, 7, 1);
    g.translate(0, 0.95 + i * 1.85, 0);
    g.rotateZ(0);
    const bend = new THREE.Matrix4().makeRotationZ(0.045 * i);
    g.applyMatrix4(bend);
    trunkParts.push(g);
  }
  const trunkGeo = mergeGeometries(trunkParts)!;
  // Copa: hojas alargadas caídas
  const leafParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.18);
    shape.quadraticCurveTo(2.2, 0.55, 4.4, -0.2);
    shape.quadraticCurveTo(2.2, 0.1, 0, 0.18);
    const leaf = new THREE.ShapeGeometry(shape, 4);
    leaf.rotateX(-Math.PI / 2); // hoja horizontal en XZ, extendida sobre +X
    const pos = leaf.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      pos.setY(k, x * 0.38 - x * x * 0.105); // sube y luego cae
    }
    leaf.computeVertexNormals();
    leaf.rotateY((i / 9) * Math.PI * 2 + (i % 2) * 0.2);
    leaf.translate(0, 7.6, 0);
    leafParts.push(leaf);
  }
  const leafGeo = mergeGeometries(leafParts)!;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7d2c, roughness: 0.8, side: THREE.DoubleSide });

  const nearRoadOther = (x: number, z: number, onX: boolean, line: number) => {
    for (const rx of X_ROADS) if (!(onX && rx === line) && Math.abs(x - rx) < 12.5 && z > -870 && z < 340) return true;
    for (const rz of Z_ROADS) if (!(!onX && rz === line) && Math.abs(z - rz) < 12.5 && x > -280 && x < 405) return true;
    return false;
  };
  const blocked = (x: number, z: number) => {
    for (const b of LIMA_BUILDINGS) {
      if (Math.abs(x - b.x) < b.w / 2 + 3 && Math.abs(z - b.z) < b.d / 2 + 3) return true;
    }
    for (const c of WORLD_COLLIDERS) {
      if (c.y > 6 || c.y + c.h < -1) continue;
      if (Math.abs(x - c.x) < c.w / 2 + 3.5 && Math.abs(z - c.z) < c.d / 2 + 3.5) return true;
    }
    // Estaciones de metro, bajadas y entradas
    for (const sz of [-430, -337, -320, 230]) if (x > 100 && x < 330 && Math.abs(z - sz) < 14) return true;
    return false;
  };

  const spots: Array<[number, number, number]> = [];
  const place = (x: number, z: number, seed: number) => {
    if (x < -270 || x > 400 || z < -860 || z > 335) return;
    const h = groundHeightAt(x, z);
    if (h < -0.5 || h > 3 || isOnBridge(x, z)) return;
    if (z > -420 && z < -340 && x > -340 && x < 410) return; // cauce del Rímac
    if (blocked(x, z)) return;
    spots.push([x, z, seed]);
  };
  let seed = 1;
  for (const rx of X_ROADS) {
    for (let z = -850; z < 330; z += 32) {
      if (nearRoadOther(rx + 12, z, true, rx)) continue;
      place(rx + 12.2, z + (seed % 5), seed++);
      place(rx - 12.2, z + 16 + (seed % 5), seed++);
    }
  }
  for (const rz of Z_ROADS) {
    for (let x = -260; x < 400; x += 34) {
      if (nearRoadOther(x, rz + 11, false, rz)) continue;
      place(x + (seed % 5), rz + 11.2, seed++);
      place(x + 17 + (seed % 5), rz - 11.2, seed++);
    }
  }

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const crowns = new THREE.InstancedMesh(leafGeo, leafMat, spots.length);
  const d = new THREE.Object3D();
  spots.forEach(([x, z, s], i) => {
    const sc = 0.85 + ((s * 37) % 40) / 100;
    d.position.set(x, groundHeightAt(x, z), z);
    d.rotation.set(0, (s * 2.399) % (Math.PI * 2), 0);
    d.scale.set(sc, sc, sc);
    d.updateMatrix();
    trunks.setMatrixAt(i, d.matrix);
    crowns.setMatrixAt(i, d.matrix);
  });
  trunks.name = 'palmeras-troncos';
  crowns.name = 'palmeras-copas';
  trunks.castShadow = crowns.castShadow = true;
  scene.add(trunks, crowns);
}
