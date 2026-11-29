import * as THREE from 'three';

/**
 * Segunda capa de acabado urbano: señalización horizontal y mobiliario de
 * parques. Son elementos estáticos, agrupados con InstancedMesh para evitar
 * cientos de llamadas de dibujo y sin alterar la red de colisiones.
 */
export function buildUrbanPresentation(scene: THREE.Scene): void {
  const paint = new THREE.MeshStandardMaterial({
    color: 0xe9ecef,
    roughness: 0.82,
    metalness: 0.02,
  });
  const verticalStripe = new THREE.BoxGeometry(13, 0.045, 0.62);
  const horizontalStripe = new THREE.BoxGeometry(0.62, 0.045, 13);
  const vertical = new THREE.InstancedMesh(verticalStripe, paint, 0);
  const horizontal = new THREE.InstancedMesh(horizontalStripe, paint, 0);

  const xs = [-265, -130, 0, 130, 260, 390];
  const zs = [-855, -725, -595, -325, -195, -65, 65, 195, 325];
  const vMatrices: THREE.Matrix4[] = [];
  const hMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (const x of xs) {
    for (const z of zs) {
      // Cinco franjas por cruce, fuera del área de la avenida transversal.
      for (let stripe = 0; stripe < 5; stripe++) {
        const offset = 14.1 + stripe * 1.25;
        dummy.position.set(x, 0.095, z + offset);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        vMatrices.push(dummy.matrix.clone());

        dummy.position.set(x + offset, 0.095, z);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        hMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const vCrossings = new THREE.InstancedMesh(verticalStripe, paint, vMatrices.length);
  const hCrossings = new THREE.InstancedMesh(horizontalStripe, paint, hMatrices.length);
  vMatrices.forEach((matrix, index) => vCrossings.setMatrixAt(index, matrix));
  hMatrices.forEach((matrix, index) => hCrossings.setMatrixAt(index, matrix));
  vCrossings.name = 'urban-crosswalks-north-south';
  hCrossings.name = 'urban-crosswalks-east-west';
  vCrossings.instanceMatrix.needsUpdate = true;
  hCrossings.instanceMatrix.needsUpdate = true;
  vCrossings.receiveShadow = false;
  hCrossings.receiveShadow = false;
  scene.add(vCrossings, hCrossings);

  const wood = new THREE.MeshStandardMaterial({ color: 0x684b36, roughness: 0.88 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.68, roughness: 0.42 });
  const binMat = new THREE.MeshStandardMaterial({ color: 0x256b59, roughness: 0.72 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.92 });

  const addBench = (x: number, z: number, yaw: number) => {
    const group = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.13, 0.55), wood);
    seat.position.y = 0.58;
    group.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.62, 0.12), wood);
    back.position.set(0, 0.91, -0.22);
    group.add(back);
    for (const sx of [-0.88, 0.88]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.42), darkMetal);
      leg.position.set(sx, 0.28, 0);
      group.add(leg);
    }
    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    scene.add(group);
  };

  const addBin = (x: number, z: number) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.29, 0.86, 10), binMat);
    body.position.set(x, 0.43, z);
    body.castShadow = true;
    scene.add(body);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.09, 10), darkMetal);
    lid.position.set(x, 0.9, z);
    scene.add(lid);
  };

  // Parque Kennedy: bancas en el perímetro, dejando libre el eje peatonal central.
  addBench(39, -27, Math.PI / 2);
  addBench(91, 27, -Math.PI / 2);
  addBench(39, 27, Math.PI / 2);
  addBench(91, -27, -Math.PI / 2);
  addBin(31, -31);
  addBin(99, 31);
  addBin(31, 31);
  addBin(99, -31);

  // Parque Mayta Cápac: mobiliario alrededor de la losa deportiva, sin ocuparla.
  addBench(39, -560, Math.PI / 2);
  addBench(91, -500, -Math.PI / 2);
  addBench(39, -500, Math.PI / 2);
  addBench(91, -560, -Math.PI / 2);
  addBin(27, -550);
  addBin(103, -510);

  // Aros de básquet de escala urbana para que la losa tenga una función legible.
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 3.35, 8);
  const boardGeo = new THREE.BoxGeometry(1.7, 1.05, 0.12);
  const rimGeo = new THREE.TorusGeometry(0.34, 0.045, 8, 18);
  const boardMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.54 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.52, roughness: 0.38 });
  for (const z of [-540.2, -519.8]) {
    const pole = new THREE.Mesh(poleGeo, darkMetal);
    pole.position.set(65, 1.68, z);
    pole.castShadow = true;
    scene.add(pole);
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(65, 3.05, z + (z < -530 ? 0.78 : -0.78));
    board.castShadow = true;
    scene.add(board);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(65, 2.72, z + (z < -530 ? 0.12 : -0.12));
    rim.rotation.x = Math.PI / 2;
    scene.add(rim);
  }

  // Bolardos de protección en los accesos peatonales de ambos parques.
  const bollardGeo = new THREE.CylinderGeometry(0.12, 0.16, 0.82, 8);
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.28, roughness: 0.55 });
  const bollards: THREE.Vector3[] = [];
  for (const [cx, cz] of [[65, 0], [65, -530]] as Array<[number, number]>) {
    for (let i = -2; i <= 2; i++) {
      bollards.push(new THREE.Vector3(cx + i * 2.2, 0.41, cz - 39));
      bollards.push(new THREE.Vector3(cx + i * 2.2, 0.41, cz + 39));
    }
  }
  const bollardMesh = new THREE.InstancedMesh(bollardGeo, bollardMat, bollards.length);
  bollards.forEach((position, index) => {
    dummy.position.copy(position);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    bollardMesh.setMatrixAt(index, dummy.matrix);
  });
  bollardMesh.name = 'park-pedestrian-bollards';
  bollardMesh.instanceMatrix.needsUpdate = true;
  bollardMesh.castShadow = true;
  scene.add(bollardMesh);

  // Pequeños bordillos de hormigón como remate de los jardines del parque SMP.
  const curbGeo = new THREE.BoxGeometry(9.2, 0.22, 0.22);
  const curbs = new THREE.InstancedMesh(curbGeo, concrete, 4);
  [[65, -572], [65, -488], [23, -530], [107, -530]].forEach(([x, z], index) => {
    dummy.position.set(x, 0.11, z);
    dummy.rotation.y = index < 2 ? 0 : Math.PI / 2;
    dummy.updateMatrix();
    curbs.setMatrixAt(index, dummy.matrix);
  });
  curbs.name = 'smp-park-garden-curbs';
  curbs.instanceMatrix.needsUpdate = true;
  scene.add(curbs);
}
