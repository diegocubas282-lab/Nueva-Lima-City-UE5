import * as THREE from 'three';

/** Avión comercial genérico para el prólogo. La nariz apunta a +z. */
export function createAirliner(): THREE.Group {
  const plane = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.3 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.5 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    plane.add(mesh);
    return mesh;
  };
  add(new THREE.CapsuleGeometry(2, 22, 8, 16).rotateX(Math.PI / 2), white, 0, 0, 0);
  add(new THREE.BoxGeometry(30, 0.4, 4.5), white, 0, -0.5, 0);
  add(new THREE.BoxGeometry(11, 0.3, 2.4), white, 0, 0.5, -11);
  add(new THREE.BoxGeometry(0.4, 6, 3.4), accent, 0, 4, -11.5);
  [-7, 7].forEach((x) => add(new THREE.CylinderGeometry(1, 0.85, 4, 20).rotateX(Math.PI / 2), dark, x, -1.8, 0.8));
  [-2, 2].forEach((x) => add(new THREE.BoxGeometry(0.1, 0.5, 20), dark, x * 0.98, 0.5, 0));
  return plane;
}

export const PROLOGUE_DURATION = 50;
